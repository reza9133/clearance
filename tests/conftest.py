"""Direct-mode harness: the real GenVM SDK with mocked web pages and mocked models."""

import json
from datetime import datetime, timedelta

import pytest

CONTRACT = "contracts/clearance.py"
GENVM = "v0.6.0-rc16"
GEN = 10**18
START = "2026-12-14T09:00:00+00:00"

LICENSOR = bytes([0x11]) * 20
ALICE = bytes([0x22]) * 20
BOB = bytes([0x33]) * 20
CAROL = bytes([0x44]) * 20

PAGE_URL = "https://alice-magazine.com/damavand"
FEE = GEN // 100
PRICE_EDITORIAL, DEPOSIT_EDITORIAL = 1 * GEN, 2 * GEN
PRICE_COMMERCIAL, DEPOSIT_COMMERCIAL = 4 * GEN, 3 * GEN
TERM, CURE = 30 * 86400, 3600
CREDIT = "Photo by Nima Rad"

CAPTION = "Our cover image shows Damavand at dawn, seen from the Lar valley."
ADVERT = "Book the Summit Tour today and pay only half price this week."


def page(*sentences) -> str:
    body = "".join(f"<p>{s}</p>" for s in sentences)
    return f"<html><head><title>t</title><style>p{{}}</style></head><body><h1>Mountain weekly</h1>{body}</body></html>"


GOOD_PAGE = page("Damavand at dawn accompanies our long read on the mountain.", CAPTION, CREDIT)


def _cache_checksums() -> None:
    """Test speed only: the SDK computes address checksums with a pure-Python Keccak on every call."""
    from genlayer.types import Address

    if getattr(Address, "_checksums_cached", False):
        return
    original, seen = Address.as_hex.fget, {}

    def as_hex(self):
        key = self.as_bytes
        if key not in seen:
            seen[key] = original(self)
        return seen[key]

    Address.as_hex = property(as_hex)
    Address._checksums_cached = True


class World:
    def __init__(self, vm, deploy):
        self.vm = vm
        vm.check_pickling = True
        vm.warp(START)
        self.time = datetime.fromisoformat(START)
        vm.sender = LICENSOR
        self.c = deploy(CONTRACT, sdk_version=GENVM)
        _cache_checksums()
        self.transfers = []
        vm._gl_call_hook = self._hook

    def _hook(self, vm, request):
        if "EmitExternalMessage" in request:
            message = request["EmitExternalMessage"]
            self.transfers.append((bytes(message["address"].as_bytes), int(message["value"])))
            return {"ok": None}
        return None

    # ---- plumbing
    def by(self, who):
        self.vm.sender = who
        self.vm.value = 0
        return self.c

    def hex(self, who) -> str:
        from genlayer.types import Address

        return Address(who).as_hex

    def later(self, seconds: int) -> None:
        self.time += timedelta(seconds=seconds)
        self.vm.warp(self.time.isoformat())

    def now(self) -> int:
        return int(self.time.timestamp())

    def fund(self, who, amount: int) -> None:
        self.vm.sender = who
        self.vm.value = amount
        try:
            self.c.deposit_credit()
        finally:
            self.vm.value = 0

    # ---- models and pages
    def mocks(self, review=None, ruling=None, audit=None, body=None, status=200):
        """Replaces every mock. Replies are dicts; the SDK expects the model's answer as JSON text."""
        self.vm.clear_mocks()
        for role, reply in (("charter reviewer", review), ("clearance officer", ruling), ("compliance auditor", audit)):
            if reply is not None:
                self.vm.mock_llm(role, json.dumps(json.dumps(reply)))
        if body is not None or status != 200:
            self.vm.mock_web(r".*", {"status": status, "body": body or ""})

    # ---- reads
    def work(self, i):
        return json.loads(self.c.get_work(i))

    def request(self, i):
        return json.loads(self.c.get_request(i))

    def permit(self, i):
        return json.loads(self.c.get_permit(i))

    def credit(self, who) -> int:
        return int(self.c.credit_of(self.hex(who)))

    def stats(self):
        return json.loads(self.c.stats())

    def books(self):
        books = json.loads(self.c.solvency())
        assert books["balanced"], books
        return books

    def fingerprint(self) -> str:
        counts = self.stats()
        parts = [counts, self.books()]
        parts += [self.work(i) for i in range(counts["works"])]
        parts += [self.request(i) for i in range(counts["requests"])]
        parts += [self.permit(i) for i in range(counts["permits"])]
        parts += [self.credit(w) for w in (LICENSOR, ALICE, BOB, CAROL)]
        return json.dumps(parts)

    def refused(self, who, message: str, call):
        """The call must revert with `message` and leave nothing changed (checks come before writes)."""
        before = self.fingerprint()
        sent = len(self.transfers)
        with self.vm.expect_revert(message):
            call(self.by(who))
        assert self.fingerprint() == before
        assert len(self.transfers) == sent

    # ---- ready-made situations
    def draft(self, filing_fee=FEE, term=TERM, cure=CURE, credit_line=CREDIT, bans=True) -> int:
        c = self.by(LICENSOR)
        work_id = c.create_work(
            "Damavand at dawn", "A photograph of Mount Damavand at first light, taken from the Lar valley.",
            credit_line, filing_fee, term, cure,
        )
        c.add_tier(work_id, "Editorial", "Illustrating journalism, blogs or education, with no advertising.",
                   PRICE_EDITORIAL, DEPOSIT_EDITORIAL)
        c.add_tier(work_id, "Commercial", "Advertising, promotion or selling a product or service.",
                   PRICE_COMMERCIAL, DEPOSIT_COMMERCIAL)
        if bans:
            c.add_ban(work_id, "Training or fine-tuning machine learning models.")
        return work_id

    def open(self, **kwargs) -> int:
        work_id = self.draft(**kwargs)
        self.mocks(review={"sound": True, "problem": ""})
        assert self.by(LICENSOR).open_work(work_id) == "OPEN"
        return work_id

    def ask(self, work_id, who=ALICE, covers=(1,), bans=(), use="Cover picture for an article about the mountain."):
        self.mocks(ruling={"bans": list(bans), "covers": list(covers), "reason": "ruled"})
        return self.by(who).request_clearance(work_id, use, PAGE_URL)

    def permit_for(self, work_id=None, who=ALICE, covers=(1,), watcher=True) -> int:
        """A bought permit. With `watcher`, Carol holds the credit a stranger needs to audit an unflagged page."""
        work_id = self.open() if work_id is None else work_id
        self.fund(who, 20 * GEN)
        if watcher:
            self.fund(CAROL, GEN)
        request_id = self.ask(work_id, who, covers)
        return self.by(who).accept(request_id)

    def audit(self, permit_id, who=CAROL, body=GOOD_PAGE, status=200, shown=True, bans=(), covers=(1,),
              beyond=False, quote=CAPTION):
        self.mocks(
            audit={"shown": shown, "bans": list(bans), "covers": list(covers), "beyond": beyond, "quote": quote,
                   "reason": "read"},
            body=body, status=status,
        )
        return self.by(who).audit(permit_id)


@pytest.fixture
def world(direct_vm, direct_deploy):
    return World(direct_vm, direct_deploy)
