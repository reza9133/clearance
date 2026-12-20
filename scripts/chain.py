"""Studionet adapter: paced RPC, v0.6 transaction fees and honest transaction outcomes.

Three rules the rest of the scripts rely on:
  * every RPC request is spaced out (Studionet allows about 60 a minute per IP) and retried when the node is busy;
    a signed transaction is only re-sent when the node said it was rate limited, never after an ambiguous failure;
  * every deploy and write carries an estimated fee;
  * "decided" is not "succeeded": a call counts only when the validators accepted it AND the execution returned.
"""

import base64
import os
import time
from dataclasses import dataclass

import requests
from eth_account import Account
from genlayer_py import create_client
from genlayer_py.chains import studionet
from genlayer_py.exceptions import GenLayerError
from genlayer_py.provider.provider import GenLayerProvider

RPC = os.environ.get("GENLAYER_RPC", studionet.rpc_urls["default"]["http"][0])
MIN_GAP = float(os.environ.get("MIN_RPC_GAP_SECONDS", "1.6"))
TIMEOUT = 120
ATTEMPTS = 8
BUSY = ("429", "rate limit", "too many requests")
FLAKY = BUSY + ("502", "503", "504", "bad gateway", "service unavailable", "gateway time", "timed out", "timeout",
                "connection")
WAIT_INTERVAL_MS = 4000
WAIT_POLLS = 150  # ten minutes per round of waiting


@dataclass
class Sent:
    status: str  # "ok", "refused" (the contract said no) or "no_consensus" (the validators did not agree)
    detail: str
    tx: str


# ---- transport ------------------------------------------------------------------------------------------------------

_last_request = [0.0]


def _paced_request(self, method, params):
    """Replaces GenLayerProvider.make_request: same payload and errors, plus spacing, a time limit and retries."""
    payload = {"jsonrpc": "2.0", "id": int(time.time() * 1000), "method": method, "params": params}
    for attempt in range(ATTEMPTS):
        pause = _last_request[0] + MIN_GAP - time.monotonic()
        if pause > 0:
            time.sleep(pause)
        _last_request[0] = time.monotonic()
        try:
            response = requests.post(
                self.url, json=payload, timeout=TIMEOUT,
                headers={"Content-Type": "application/json", "User-Agent": "clearance-e2e"},
            )
            if response.status_code == 429:
                raise GenLayerError(f"{method}: 429 rate limit")
            try:
                body = response.json()
            except ValueError:
                raise GenLayerError(f"{method} returned HTTP {response.status_code}: {response.text[:200]}")
            self._raise_on_error(body, method)
            return body
        except (GenLayerError, requests.RequestException) as error:
            text = str(error).lower()
            markers = BUSY if method == "eth_sendRawTransaction" else FLAKY
            if attempt == ATTEMPTS - 1 or not any(marker in text for marker in markers):
                raise error if isinstance(error, GenLayerError) else GenLayerError(f"{method} failed: {error}")
            time.sleep(min(60, 5 * (attempt + 1)))


GenLayerProvider.make_request = _paced_request


# ---- reading receipts -------------------------------------------------------------------------------------------------


def _leader(receipt) -> dict:
    leader = (receipt.get("consensus_data") or {}).get("leader_receipt")
    if isinstance(leader, list):
        leader = leader[0] if leader else None
    return leader if isinstance(leader, dict) else {}


def _decoded(value) -> str:
    try:
        return base64.b64decode(value, validate=True)[1:].decode("utf-8", errors="replace")
    except Exception:
        return value


def refusal_text(receipt) -> str:
    """Everything the leader receipt says about a failed execution, as one searchable string."""
    leader = _leader(receipt)
    parts = []
    result = leader.get("result")
    if isinstance(result, dict):
        parts.append(str(result.get("payload") or ""))
        if result.get("raw"):
            parts.append(_decoded(result["raw"]))
    elif isinstance(result, str):
        parts.append(_decoded(result))
    vm = leader.get("genvm_result")
    if isinstance(vm, dict):
        parts += [str(vm.get("stderr") or ""), str(vm.get("stdout") or "")]
    parts.append(str(leader.get("error") or ""))
    return " | ".join(part for part in parts if part)[:600]


def read_outcome(receipt) -> tuple:
    """(status, detail) of a decided transaction."""
    lifecycle = receipt.get("lifecycle") or {}
    state, decision = lifecycle.get("state"), lifecycle.get("outcome")
    agreed = (state == "decided" and decision == "accepted") or (state == "finalized" and decision in (None, "accepted"))
    if not agreed:
        return "no_consensus", str(decision or state or "unknown")
    execution = _leader(receipt).get("execution_result")
    if execution == "SUCCESS" or (execution is None and receipt.get("tx_execution_result_name") == "FINISHED_WITH_RETURN"):
        return "ok", ""
    return "refused", refusal_text(receipt)


def contract_address(receipt):
    for key in ("tx_data_decoded", "data"):
        source = receipt.get(key)
        if isinstance(source, dict) and source.get("contract_address"):
            return source["contract_address"]
    for key in ("recipient", "to_address"):
        value = receipt.get(key)
        if isinstance(value, str) and value.startswith("0x") and int(value, 16):
            return value
    return None


# ---- the network ------------------------------------------------------------------------------------------------------


class Studionet:
    name = "studionet"
    withdraw_wait = 600  # an external transfer only happens once the transaction is final

    def __init__(self, rpc: str = RPC):
        self.rpc = rpc
        self._probe()
        self.client = create_client(chain=studionet, endpoint=rpc, account=Account.create())

    def _probe(self) -> None:
        """One quick request before anything else, so an unreachable or wrong node fails fast and clearly."""
        try:
            reply = requests.post(self.rpc, json={"jsonrpc": "2.0", "id": 1, "method": "eth_chainId", "params": []},
                                  timeout=20).json()
            chain_id = int(reply["result"], 16)
        except Exception as error:
            raise SystemExit(
                f"cannot reach {self.rpc}: {error}\n"
                "Check the network. In a sandbox or a locked-down Codespace, allow studio.genlayer.com."
            )
        if chain_id != studionet.id:
            raise SystemExit(f"{self.rpc} is chain {chain_id}, but Studionet is chain {studionet.id}")

    def preflight(self) -> str:
        """Which fee path the node speaks. Clearance targets the v0.6 one (Studio 0.123+, GenVM v0.4)."""
        try:
            result = self.client.provider.make_request("sim_getFeeConfig", []).get("result")
        except GenLayerError as error:
            if "-32601" in str(error) or "method not found" in str(error).lower():
                result = None
            else:
                raise
        if not result:
            raise SystemExit(f"{self.rpc} has no v0.6 fee path: this build needs Studio 0.123 or newer")
        return "v0.6"

    def account(self, env: str = ""):
        key = os.environ.get(env, "").strip() if env else ""
        return Account.from_key(key) if key else Account.create()

    def now(self) -> float:
        return time.time()

    def sleep(self, seconds: float) -> None:
        time.sleep(max(0.0, seconds))

    def fund(self, address: str, amount: int) -> None:
        self.client.provider.make_request("sim_fundAccount", [address, amount])

    def balance(self, address: str) -> int:
        result = self.client.provider.make_request("eth_getBalance", [address, "latest"])["result"]
        return int(result, 16) if isinstance(result, str) else int(result)

    def _wait(self, tx, until: str = "decided") -> dict:
        problem = None
        for _ in range(4):
            try:
                return self.client.wait_for_transaction_receipt(
                    tx, wait_until=until, interval=WAIT_INTERVAL_MS, retries=WAIT_POLLS, full_transaction=True
                )
            except Exception as error:  # still pending, or the node has not indexed it yet: keep waiting, never resend
                problem = error
                time.sleep(5)
        raise RuntimeError(f"transaction {tx} did not reach '{until}': {problem}")

    def deploy(self, account, code: str) -> tuple:
        """(contract address, transaction hash)."""
        fees = self.client.estimate_transaction_fees()
        tx = self.client.deploy_contract(code=code, account=account, args=[], fees=fees)
        receipt = self._wait(tx)
        status, detail = read_outcome(receipt)
        address = contract_address(receipt)
        if status != "ok" or not address:
            raise RuntimeError(f"deployment failed ({status}): {detail}")
        return address, _hex(tx)

    def send(self, account, address: str, function: str, args, value: int = 0, refusal_expected: bool = False) -> Sent:
        fees = None
        if not refusal_expected:  # a call that will revert cannot be simulated
            try:
                fees = self.client.estimate_transaction_fees_for_write(
                    address=address, function_name=function, account=account, args=list(args), value=value
                )
            except Exception as error:
                print(f"    (no simulated estimate for {function}: {str(error)[:120]})")
        if fees is None:
            fees = self.client.estimate_transaction_fees()
        tx = self.client.write_contract(
            address=address, function_name=function, account=account, args=list(args), value=value, fees=fees
        )
        receipt = self._wait(tx)
        status, detail = read_outcome(receipt)
        return Sent(status, detail, _hex(tx))

    def finalize(self, tx: str) -> None:
        self._wait(tx, until="finalized")

    def read(self, address: str, function: str, args=()):
        return self.client.read_contract(address=address, function_name=function, args=list(args))


def _hex(tx) -> str:
    text = tx if isinstance(tx, str) else bytes(tx).hex()
    return text if text.startswith("0x") else "0x" + text
