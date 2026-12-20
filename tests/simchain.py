"""An in-process stand-in for Studionet, used to rehearse and test scripts/e2e.py without a network.

It runs the real contract in the real GenVM SDK (direct mode). What it fakes:
  * the models: a keyword-based reader (`ToyModel`), optionally with a share of random answers (`chaos`);
  * the web: every page is a copy of the IANA example-domains page;
  * the network: a clock that moves with every transaction and with every sleep, a flat network fee, validators that
    sometimes fail to agree (`flaky`), and external transfers that only arrive once a transaction is finalized.
"""

import json
import random
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path

from eth_account import Account

ROOT = Path(__file__).resolve().parent.parent

NET_FEE = 150_000_000_000_000  # 0.00015 GEN per transaction
AI_METHODS = ("open_work", "request_clearance", "appeal", "audit")
START = datetime(2026, 12, 14, 9, 0, tzinfo=timezone.utc).timestamp()

IANA_PAGE = """<!doctype html><html><head><title>Example Domains</title><style>body{margin:0}</style></head><body>
<nav>Domains Protocols Numbers About</nav><h1>Example Domains</h1>
<p>As described in RFC 2606 and RFC 6761, a number of domains such as example.com and example.org are maintained
for documentation purposes. These domains may be used as illustrative examples in documents without prior
coordination with us. They are not available for registration or transfer.</p>
<p>We provide a web service on the example domain hosts to provide basic information on the purpose of the domain.</p>
<footer>Internet Assigned Numbers Authority</footer></body></html>"""
QUOTE = "We provide a web service on the example domain hosts to provide basic information on the purpose of the domain."


class Sent:
    def __init__(self, status, detail, tx):
        self.status, self.detail, self.tx = status, detail, tx


class ToyModel:
    """Reads licences the way a sensible person would, by keywords. With `chaos` it answers at random instead."""

    def __init__(self, chaos: float = 0.0, seed: int = 0):
        self.chaos, self.rng = chaos, random.Random(seed)
        self.calls = []

    @staticmethod
    def _json(prompt: str, marker: str):
        start = prompt.index(marker) + len(marker)
        return json.JSONDecoder().raw_decode(prompt[start:])[0]

    def answer(self, prompt: str):
        if "charter reviewer" in prompt:
            kind, case = "review", self._json(prompt, "LICENCE = ")
        elif "clearance officer" in prompt:
            kind, case = "ruling", self._json(prompt, "CASE = ")
        else:
            kind, case = "audit", self._json(prompt, "CASE = ")
        self.calls.append(kind)
        if self.chaos and self.rng.random() < self.chaos:
            return self._random(kind, case)
        return getattr(self, "_" + kind)(case)

    def _review(self, case):
        advert_tier = any("advertis" in (t["name"] + t["scope"]).lower() for t in case["tiers"])
        advert_ban = any("advertis" in b["rule"].lower() for b in case["banned"])
        sound = not (advert_tier and advert_ban)
        return {"sound": sound, "problem": "" if sound else "A tier sells what a rule bans."}

    def _use_matches(self, text: str, case):
        text = text.lower()
        bans = [b["n"] for b in case["banned"]
                if ("advert" in text and "advertis" in b["rule"].lower()) or ("train" in text and "train" in b["rule"].lower())]
        covers = [t["n"] for t in case["tiers"]
                  if ("private" in text and "private" in t["scope"].lower()) or ("public" in text and "public" in t["scope"].lower())]
        return bans, covers

    def _ruling(self, case):
        bans, covers = self._use_matches(case["use"] + " " + case.get("argument", ""), case)
        return {"bans": bans, "covers": covers, "reason": "keyword reading"}

    def _audit(self, case):
        page = case["page"].lower()
        if "documentation purposes" not in page:
            return {"shown": False, "bans": [], "covers": [], "beyond": False, "quote": "", "reason": "not on the page"}
        _, covers = self._use_matches("public page", case)  # what is on the page is open to anyone
        return {"shown": True, "bans": [], "covers": covers, "beyond": False, "quote": QUOTE, "reason": "public page"}

    def _random(self, kind, case):
        pick = lambda n: [i for i in range(0, n + 2) if self.rng.random() < 0.4]
        tiers, bans = len(case["tiers"]), len(case["banned"])
        if self.rng.random() < 0.25:
            return self.rng.choice([["not", "an", "object"], "words", {"unrelated": 1}])
        if kind == "review":
            return {"sound": self.rng.random() < 0.6, "problem": "chance"}
        if kind == "ruling":
            return {"bans": pick(bans) if self.rng.random() < 0.3 else [], "covers": pick(tiers), "reason": "chance"}
        return {"shown": self.rng.random() < 0.8, "bans": pick(bans) if self.rng.random() < 0.2 else [],
                "covers": pick(tiers), "beyond": self.rng.random() < 0.3,
                "quote": self.rng.choice([QUOTE, "invented words nobody wrote", ""]), "reason": "chance"}


class SimChain:
    name = "simchain"
    rpc = "in-process"
    withdraw_wait = 0

    def __init__(self, model=None, flaky: float = 0.0, seed: int = 0, latency: int = 35, contract: Path = None):
        from gltest.direct.vm import VMContext

        self.source = Path(contract) if contract else ROOT / "contracts" / "clearance.py"
        self.model, self.flaky, self.latency = model or ToyModel(), flaky, latency
        self.rng = random.Random(seed)
        self.clock = START
        self.vm = VMContext()
        self._stack = ExitStack()
        self._stack.enter_context(self.vm.activate())
        self.vm._live_llm_handler = self._llm
        self.vm._live_web_handler = self._web
        self.vm._gl_call_hook = self._hook
        self.balances = {}
        self.queued = {}
        self.refused_transactions = 0
        self.contract = None
        self.address = None
        self.count = 0
        self._warp()

    def close(self) -> None:
        self._stack.close()

    # ---- what the contract can reach -------------------------------------------

    def _llm(self, data):
        return {"ok": json.dumps(self.model.answer(data["prompt"]))}

    def _web(self, data):
        return {"ok": {"response": {"status": 200, "headers": {}, "body": IANA_PAGE.encode()}}}

    def _hook(self, vm, request):
        if "EmitExternalMessage" in request:
            message = request["EmitExternalMessage"]
            self.queued.setdefault(self._current, []).append(("0x" + bytes(message["address"].as_bytes).hex(), int(message["value"])))
            return {"ok": None}
        return None

    # ---- the adapter interface used by scripts/e2e.py ---------------------------

    def account(self, env: str = ""):
        return Account.create()

    def preflight(self) -> str:
        return "v0.6"

    def now(self) -> float:
        return self.clock

    def _warp(self) -> None:
        self.vm.warp(datetime.fromtimestamp(self.clock, timezone.utc).isoformat())

    def sleep(self, seconds: float) -> None:
        self.clock += max(0.0, seconds)
        self._warp()

    def fund(self, address: str, amount: int) -> None:
        self.balances[address.lower()] = self.balances.get(address.lower(), 0) + amount

    def balance(self, address: str) -> int:
        return self.balances.get(address.lower(), 0)

    def deploy(self, account, code: str):
        from gltest.direct.loader import deploy_contract

        assert "class Clearance" in code
        self.vm.sender = bytes.fromhex(account.address[2:])
        self.contract = deploy_contract(self.source, self.vm, sdk_version="v0.6.0-rc16")
        self.address = "0x" + "c1" * 20
        return self.address, self._next_tx()

    def _next_tx(self) -> str:
        self.count += 1
        return "0x" + format(self.count, "064x")

    def send(self, account, address, function, args, value=0, refusal_expected=False):
        from genlayer.vm import UserError

        assert address == self.address
        tx = self._next_tx()
        self._current = tx
        self.sleep(self.latency * (3 if function in AI_METHODS else 1))
        key = account.address.lower()
        if self.balances.get(key, 0) < value + NET_FEE:
            raise RuntimeError("insufficient funds for fees and value")
        self.vm.sender = bytes.fromhex(account.address[2:])
        self.vm.value = value
        snapshot = self.vm.snapshot()  # a transaction that does not succeed changes nothing, as on a real chain
        asked_models = len(self.model.calls)
        try:
            getattr(self.contract, function)(*args)
            status, detail = "ok", ""
        except UserError as error:
            status, detail = ("no_consensus", "undetermined") if "[LLM_ERROR]" in str(error) else ("refused", str(error))
        except Exception as error:  # a broken model answer: the leader fails and the validators disagree
            if function not in AI_METHODS:
                raise
            status, detail = "no_consensus", f"{type(error).__name__}: {error}"
        finally:
            self.vm.value = 0
        # Validators can only fail to agree on a call that actually asked the models something.
        if status == "ok" and len(self.model.calls) > asked_models and self.rng.random() < self.flaky:
            status, detail = "no_consensus", "undetermined"
        if status == "ok":
            self.balances[key] -= value
        else:
            self.vm.revert(snapshot)
            self.queued.pop(tx, None)
        self.vm._snapshots.pop(snapshot, None)
        self.balances[key] -= NET_FEE
        return Sent(status, detail, tx)

    def finalize(self, tx: str) -> None:
        for address, amount in self.queued.pop(tx, []):
            self.balances[address.lower()] = self.balances.get(address.lower(), 0) + amount
        self.sleep(5)

    def read(self, address, function, args=()):
        assert address == self.address
        self.vm.sender = bytes([1]) * 20
        self.vm.value = 0
        return getattr(self.contract, function)(*args)
