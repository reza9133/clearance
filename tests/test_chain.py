"""The Studionet adapter, without a network: a fake JSON-RPC node, synthetic receipts, and the real genlayer-py
signatures (so a renamed argument in a library update breaks here and not in the middle of a live run)."""

import base64
import inspect
import sys
import types
from pathlib import Path
from unittest.mock import create_autospec

import pytest
import requests

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import chain  # noqa: E402
from genlayer_py.client.genlayer_client import GenLayerClient  # noqa: E402
from genlayer_py.exceptions import GenLayerError  # noqa: E402


class Reply:
    def __init__(self, body, status=200):
        self.body, self.status_code = body, status
        self.text = body if isinstance(body, str) else str(body)

    def json(self):
        if isinstance(self.body, str):
            raise ValueError("not json")
        return self.body


class Node:
    """Answers JSON-RPC requests from a script; anything not scripted gets a harmless default."""

    DEFAULT = {
        "eth_chainId": {"result": hex(61999)},
        "sim_getConsensusContract": {"error": {"code": -32601, "message": "Method not found"}},
        "sim_getFeeConfig": {"result": {"enabled": True}},
        "sim_fundAccount": {"result": "0x01"},
        "eth_getBalance": {"result": hex(7 * 10**18)},
    }

    def __init__(self):
        self.script, self.calls = {}, []

    def post(self, url, json=None, timeout=None, headers=None):
        method = json["method"]
        self.calls.append(method)
        queue = self.script.get(method)
        item = queue.pop(0) if queue else self.DEFAULT.get(method, {"result": None})
        if isinstance(item, Exception):
            raise item
        return item if isinstance(item, Reply) else Reply(item)


@pytest.fixture
def node(monkeypatch):
    fake = Node()
    pauses = []
    monkeypatch.setattr(chain.requests, "post", fake.post)
    monkeypatch.setattr(chain.time, "sleep", pauses.append)
    fake.pauses = pauses
    return fake


@pytest.fixture
def net(node):
    return chain.Studionet()


def receipt(state="decided", outcome="accepted", execution="SUCCESS", result=None, name=None, as_list=True, extra=None):
    leader = {"execution_result": execution}
    if result is not None:
        leader["result"] = result
    leader.update(extra or {})
    body = {"lifecycle": {"state": state}, "consensus_data": {"leader_receipt": [leader] if as_list else leader}}
    if outcome:
        body["lifecycle"]["outcome"] = outcome
    if name:
        body["tx_execution_result_name"] = name
    return body


# ---- receipts


def test_an_accepted_execution_that_returned_is_ok():
    assert chain.read_outcome(receipt()) == ("ok", "")
    assert chain.read_outcome(receipt(as_list=False)) == ("ok", "")
    assert chain.read_outcome(receipt(state="finalized", outcome=None)) == ("ok", "")
    assert chain.read_outcome(receipt(state="finalized", outcome="accepted")) == ("ok", "")


def test_the_result_name_is_used_when_the_leader_receipt_is_missing():
    body = {"lifecycle": {"state": "decided", "outcome": "accepted"}, "tx_execution_result_name": "FINISHED_WITH_RETURN"}
    assert chain.read_outcome(body) == ("ok", "")


@pytest.mark.parametrize("state, outcome", [("decided", "undetermined"), ("decided", "leader_timeout"),
                                             ("decided", "validators_timeout"), ("finalized", "undetermined"),
                                             ("processing", None), ("canceled", None)])
def test_without_agreement_nothing_counts(state, outcome):
    status, detail = chain.read_outcome(receipt(state=state, outcome=outcome))
    assert status == "no_consensus" and detail


def test_agreement_on_an_error_is_a_refusal_with_its_reason():
    text = chain.read_outcome(receipt(execution="ERROR", result={"status": "rollback", "payload": "not enough credit"}))
    assert text == ("refused", "not enough credit")


def test_an_undecodable_payload_is_read_from_the_raw_bytes():
    raw = base64.b64encode(bytes([1]) + b"the cure time is over: call settle").decode()
    status, detail = chain.read_outcome(receipt(execution="ERROR", result={"status": "x", "payload": None, "raw": raw}))
    assert status == "refused" and "call settle" in detail
    status, detail = chain.read_outcome(receipt(execution="ERROR", result=raw))
    assert "call settle" in detail


def test_stderr_and_error_fields_are_searched_too():
    status, detail = chain.read_outcome(
        receipt(execution="ERROR", extra={"genvm_result": {"stderr": "UserError: only the licensor", "stdout": ""},
                                          "error": "boom"}))
    assert status == "refused" and "only the licensor" in detail and "boom" in detail


def test_a_refusal_without_any_text_is_still_a_refusal():
    assert chain.read_outcome(receipt(execution="ERROR")) == ("refused", "")


def test_contract_address_is_found_wherever_the_node_puts_it():
    zero = "0x" + "0" * 40
    one = "0x" + "ab" * 20
    assert chain.contract_address({"tx_data_decoded": {"contract_address": one}}) == one
    assert chain.contract_address({"data": {"contract_address": one}}) == one
    assert chain.contract_address({"recipient": one}) == one
    assert chain.contract_address({"to_address": one, "recipient": zero}) == one
    assert chain.contract_address({"recipient": zero}) is None and chain.contract_address({}) is None


# ---- transport


def test_an_unreachable_node_fails_fast_and_clearly(monkeypatch):
    def refuse(*a, **k):
        raise requests.ConnectionError("no route to host")

    monkeypatch.setattr(chain.requests, "post", refuse)
    with pytest.raises(SystemExit, match="(?s)cannot reach.*allow studio.genlayer.com"):
        chain.Studionet()


def test_the_wrong_chain_is_refused(node):
    node.script["eth_chainId"] = [{"result": hex(61997)}]
    with pytest.raises(SystemExit, match="61997"):
        chain.Studionet()


def test_preflight_needs_the_v06_fee_path(net, node):
    assert net.preflight() == "v0.6"
    node.script["sim_getFeeConfig"] = [{"error": {"code": -32601, "message": "Method not found"}}]
    with pytest.raises(SystemExit, match="v0.6"):
        net.preflight()
    node.script["sim_getFeeConfig"] = [{"error": {"code": -32000, "message": "boom"}}] * 12
    with pytest.raises(GenLayerError, match="boom"):
        net.preflight()  # an outage is not "legacy": it is reported as itself


def test_a_busy_node_is_retried(net, node):
    node.script["eth_getBalance"] = [Reply("<html>429 Too Many Requests</html>", 429), Reply("502 Bad Gateway", 502),
                                     {"result": hex(5)}]
    assert net.balance("0x" + "11" * 20) == 5
    assert node.calls.count("eth_getBalance") == 3 and node.pauses


def test_a_signed_transaction_is_only_resent_when_the_node_was_rate_limited(net, node):
    request = net.client.provider.make_request
    node.script["eth_sendRawTransaction"] = [requests.ConnectionError("connection reset")]
    with pytest.raises(GenLayerError):
        request("eth_sendRawTransaction", ["0x00"])
    assert node.calls.count("eth_sendRawTransaction") == 1  # it may have been accepted: never send it twice

    node.calls.clear()
    node.script["eth_sendRawTransaction"] = [Reply("429", 429), {"result": "0xabc"}]
    assert request("eth_sendRawTransaction", ["0x00"])["result"] == "0xabc"
    assert node.calls.count("eth_sendRawTransaction") == 2


def test_a_node_that_stays_down_ends_in_an_error(net, node):
    node.script["eth_getBalance"] = [Reply("503", 503)] * 20
    with pytest.raises(GenLayerError):
        net.balance("0x" + "11" * 20)
    assert node.calls.count("eth_getBalance") == chain.ATTEMPTS


def test_requests_are_spaced_out(net, node, monkeypatch):
    now = [100.0]
    slept = []
    monkeypatch.setattr(chain.time, "monotonic", lambda: now[0])
    monkeypatch.setattr(chain.time, "sleep", lambda s: (slept.append(s), now.__setitem__(0, now[0] + s)))
    chain._last_request[0] = 0.0
    for _ in range(4):
        net.balance("0x" + "11" * 20)
    assert len(slept) >= 3 and all(abs(s - chain.MIN_GAP) < 1e-6 for s in slept[-3:])


def test_funding_and_balance_use_the_node(net, node):
    net.fund("0x" + "11" * 20, 5 * 10**18)
    assert "sim_fundAccount" in node.calls and net.balance("0x" + "11" * 20) == 7 * 10**18


def test_accounts_come_from_the_environment_or_are_new(net, monkeypatch):
    key = "0x" + "11" * 32
    monkeypatch.setenv("E2E_TEST_KEY", key)
    assert net.account("E2E_TEST_KEY").key.hex().endswith("11" * 32)
    assert net.account("NOT_SET").address != net.account("NOT_SET").address


# ---- the calls into genlayer-py match its real signatures (create_autospec enforces them)


def like(method):
    """A mock whose calls are checked against the real signature (minus `self`) of a genlayer-py client method."""
    signature = inspect.signature(method)
    stand_in = lambda *args, **kwargs: None  # noqa: E731
    stand_in.__signature__ = signature.replace(parameters=list(signature.parameters.values())[1:])
    return create_autospec(stand_in)


@pytest.fixture
def wired(net):
    used = ("estimate_transaction_fees", "estimate_transaction_fees_for_write", "write_contract", "deploy_contract",
            "wait_for_transaction_receipt", "read_contract")
    net.client = types.SimpleNamespace(**{name: like(getattr(GenLayerClient, name)) for name in used})
    net.client.estimate_transaction_fees.return_value = {"feeValue": 1, "distribution": {}}
    net.client.estimate_transaction_fees_for_write.return_value = {"feeValue": 2, "distribution": {}}
    net.client.write_contract.return_value = bytes([1]) * 32
    net.client.deploy_contract.return_value = bytes([2]) * 32
    net.client.wait_for_transaction_receipt.return_value = receipt()
    return net


def test_the_mock_really_checks_signatures(wired):
    with pytest.raises(TypeError):
        wired.client.write_contract(address="0x", function="audit")  # a wrong argument name is an error here


def test_a_write_uses_the_simulated_fee_estimate(wired):
    sent = wired.send(object(), "0x" + "cd" * 20, "audit", [3], value=0)
    assert sent.status == "ok" and sent.tx == "0x" + "01" * 32
    assert wired.client.write_contract.call_args.kwargs["fees"] == {"feeValue": 2, "distribution": {}}
    assert wired.client.wait_for_transaction_receipt.call_args.kwargs["full_transaction"] is True


def test_the_plain_estimate_is_the_fallback(wired):
    wired.client.estimate_transaction_fees_for_write.side_effect = Exception("simulation reverted")
    wired.send(object(), "0x" + "cd" * 20, "audit", [3])
    assert wired.client.write_contract.call_args.kwargs["fees"]["feeValue"] == 1


def test_a_call_that_must_revert_is_not_simulated(wired):
    wired.send(object(), "0x" + "cd" * 20, "audit", [3], refusal_expected=True)
    wired.client.estimate_transaction_fees_for_write.assert_not_called()
    assert wired.client.write_contract.call_args.kwargs["fees"]["feeValue"] == 1


def test_a_refusal_and_a_failed_agreement_are_told_apart(wired):
    wired.client.wait_for_transaction_receipt.return_value = receipt(
        execution="ERROR", result={"status": "rollback", "payload": "only the licensor"})
    assert wired.send(object(), "0x" + "cd" * 20, "add_ban", [0, "x"]).status == "refused"
    wired.client.wait_for_transaction_receipt.return_value = receipt(outcome="undetermined")
    assert wired.send(object(), "0x" + "cd" * 20, "audit", [0]).status == "no_consensus"


def test_waiting_survives_a_node_that_has_not_indexed_the_transaction_yet(wired):
    wired.client.wait_for_transaction_receipt.side_effect = [Exception("not found yet"), receipt()]
    assert wired.send(object(), "0x" + "cd" * 20, "audit", [0]).status == "ok"
    assert wired.client.write_contract.call_count == 1  # waiting again never submits again


def test_waiting_gives_up_in_the_end(wired):
    wired.client.wait_for_transaction_receipt.side_effect = Exception("pending")
    with pytest.raises(RuntimeError, match="did not reach"):
        wired.send(object(), "0x" + "cd" * 20, "audit", [0])


def test_deploy(wired):
    address = "0x" + "ab" * 20
    wired.client.wait_for_transaction_receipt.return_value = {**receipt(), "tx_data_decoded": {"contract_address": address}}
    assert wired.deploy(object(), "code") == (address, "0x" + "02" * 32)
    assert wired.client.deploy_contract.call_args.kwargs["args"] == []
    assert wired.client.deploy_contract.call_args.kwargs["fees"]["feeValue"] == 1
    wired.client.wait_for_transaction_receipt.return_value = receipt(execution="ERROR")
    with pytest.raises(RuntimeError, match="deployment failed"):
        wired.deploy(object(), "code")


def test_read_and_finalize(wired):
    wired.client.read_contract.return_value = '{"x": 1}'
    assert wired.read("0x" + "cd" * 20, "stats") == '{"x": 1}'
    wired.finalize("0x" + "01" * 32)
    assert wired.client.wait_for_transaction_receipt.call_args.kwargs["wait_until"] == "finalized"
