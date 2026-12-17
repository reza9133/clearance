#!/usr/bin/env python3
"""Live end-to-end run of Clearance.

    python3 scripts/e2e.py                   deploy to Studionet and run everything (about 20 to 30 minutes)
    python3 scripts/e2e.py --address 0x...   reuse a deployment
    python3 scripts/e2e.py --quick           skip the two waits (settle after the cure time, release after the term)
    python3 scripts/e2e.py --rehearse        the same script against an in-process chain with a toy model (seconds)

Two kinds of result, kept apart on purpose:
    checks    rules of the contract (money, state, permissions). They must hold whatever the models answer.
    readings  what the models answered, next to what a sensible reader would answer. Reported, never fatal.
"""

import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import envfile  # noqa: E402

envfile.load(ROOT / ".env")  # before the settings below are read

GEN = 10**18
FUND = int(os.environ.get("E2E_FUND_GEN", "50")) * GEN
TERM = int(os.environ.get("E2E_TERM_SECS", "900"))
CURE = int(os.environ.get("E2E_CURE_SECS", "600"))
SHORT_CURE = int(os.environ.get("E2E_SHORT_CURE_SECS", "420"))  # the second licence: short, but long enough to act in
MIN_TIME_LEFT = 75  # an AI transaction takes a minute or more: do not start a repair with less cure time than this
FEE = GEN // 500  # filing fee of the demo licences
NET_FEE_CAP = GEN // 100  # what a settled withdrawal may cost in network fees
MARGIN = 20  # seconds between this clock and the chain's
PAGE = os.environ.get("E2E_PAGE_URL", "https://www.iana.org/help/example-domains")

VIOLATIONS = ("OVER_TIER", "OUTSIDE", "NO_CREDIT", "TAMPERED")
CLEARING = ("WITHIN", "ABSENT")

TITLE = "Example-domains notice"
DESCRIPTION = (
    "A short explanatory text saying that domains such as example.com and example.org are maintained for "
    "documentation purposes and may be used as illustrative examples."
)
NOTES_TIER = ("Private notes", "Copying the text into private, unpublished notes that only the holder can read.",
              GEN // 100, GEN // 20)
PUBLIC_TIER = ("Public page", "Publishing the text on a publicly accessible web page, such as documentation.",
               GEN // 25, GEN // 10)
BANS = (
    "Using the text to advertise or sell a product or service.",
    "Using the text to train or fine-tune machine learning models.",
)
USE_NOTES = "I will paste the notice into my own private notes file to reread later. Nobody else can open that file."
USE_PUBLIC = "I will publish the notice on the public documentation page of my open source project as reference."
USE_ADVERT = "I will print the notice inside a paid advertisement that sells my own web hosting packages."
ARGUMENT = "The advertisement is small, tasteful, and only shown to people who already are my hosting customers."


def describe(row) -> str:
    if row["outcome"] == "TIER":
        return f"TIER {row['tier']}"
    return f"FORBIDDEN (rule {row['ban']})" if row["outcome"] == "FORBIDDEN" else "NONE"


class Run:
    def __init__(self, net, page: str = PAGE, quick: bool = False, log=print):
        self.net, self.page, self.quick, self.log = net, page, quick, log
        self.address = None
        self.section = "setup"
        self.checks, self.readings, self.txs = [], [], []
        self.last_tx = {}
        self.permits = []
        self.licensor = net.account("E2E_LICENSOR_KEY")
        self.alice = net.account("E2E_APPLICANT_KEY")  # asks for clearance and holds the permits
        self.watcher = net.account("E2E_WATCHER_KEY")  # audits other people's pages
        self.bob = net.account("E2E_BYSTANDER_KEY")  # no role: tries what he should not

    # ---- bookkeeping ---------------------------------------------------------

    def part(self, name: str) -> None:
        self.section = name
        self.log(f"\n== {name}")

    def check(self, name: str, ok, detail="") -> bool:
        self.checks.append((self.section, name, bool(ok), "" if ok else str(detail)[:300]))
        self.log(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   [{str(detail)[:300]}]"))
        return bool(ok)

    def reading(self, name: str, expected: str, got: str) -> None:
        self.readings.append((name, expected, got))
        self.log(f"  • {name}: the models said {got}  (a sensible reading: {expected})")

    def view(self, function: str, *args):
        value = self.net.read(self.address, function, args)
        return json.loads(value) if isinstance(value, str) else value

    def credit(self, who) -> int:
        return int(self.view("credit_of", who.address))

    def permit(self, permit_id: int) -> dict:
        return self.view("get_permit", permit_id)

    def books(self) -> tuple:
        return self.view("stats"), self.view("solvency")

    def solvent(self) -> None:
        books = self.view("solvency")
        self.check("the books balance: in = out + credit + locked deposits", books["balanced"], books)

    def send(self, actor, function, *args, value=0, refusal_expected=False):
        sent = self.net.send(actor, self.address, function, args, value=value, refusal_expected=refusal_expected)
        self.txs.append((self.section, function, sent.status, sent.tx))
        self.last_tx[actor.address] = sent.tx
        return sent

    def do(self, label: str, actor, function: str, *args, value=0) -> bool:
        """A call that must succeed. When the validators do not agree nothing changed, so it is simply repeated."""
        for attempt in range(1, 5):
            sent = self.send(actor, function, *args, value=value)
            if sent.status != "no_consensus":
                break
            self.log(f"    the validators did not agree on {function} (attempt {attempt}: {sent.detail})")
        return self.check(label, sent.status == "ok", f"{sent.status}: {sent.detail}")

    def refuse(self, label: str, actor, function: str, *args, reason: str) -> None:
        """A call the contract must reject, for this reason, without changing anything."""
        before = self.books()
        for _ in range(3):  # a call the contract refuses never reaches the models, but a node can still stumble
            sent = self.send(actor, function, *args, refusal_expected=True)
            if sent.status != "no_consensus":
                break
        for_this_reason = sent.status == "refused" and (not sent.detail or reason in sent.detail)
        self.check(label, for_this_reason and self.books() == before, f"{sent.status}: {sent.detail}")

    def time_left(self, permit: dict) -> float:
        return permit["cure_by"] - self.net.now()

    def wait_until(self, chain_time: int, why: str) -> None:
        pause = chain_time + MARGIN - self.net.now()
        if pause > 0:
            self.log(f"    waiting {int(pause)} s {why}")
            self.net.sleep(pause)

    # ---- steps ----------------------------------------------------------------

    def withdraw(self, name: str, actor) -> None:
        amount = self.credit(actor)
        if not amount:
            return
        if actor.address in self.last_tx:  # let earlier fee refunds land before measuring
            self.net.finalize(self.last_tx[actor.address])
        before = self.net.balance(actor.address)
        if not self.do(f"{name} withdraws the whole credit", actor, "withdraw_credit"):
            return
        self.check(f"{name}: the credit is cleared", self.credit(actor) == 0)
        self.net.finalize(self.last_tx[actor.address])
        deadline = self.net.now() + self.net.withdraw_wait
        gained = self.net.balance(actor.address) - before
        while gained < amount - NET_FEE_CAP and self.net.now() < deadline:
            self.net.sleep(15)
            gained = self.net.balance(actor.address) - before
        self.check(f"{name}: the GEN arrived in the wallet (within 0.01 GEN of network fees)",
                   abs(amount - gained) <= NET_FEE_CAP, f"credit {amount}, wallet moved {gained}")

    def draft(self, credit_line: str, tiers, bans, cure: int, title: str = TITLE):
        if not self.do("the licensor drafts a licence", self.licensor, "create_work", title, DESCRIPTION,
                       credit_line, FEE, TERM, cure):
            return None
        work_id = self.view("works_of", self.licensor.address, 0, 1)[0]["id"]
        for name, scope, price, deposit in tiers:
            if not self.do(f"tier '{name}' is added", self.licensor, "add_tier", work_id, name, scope, price, deposit):
                return None
        for rule in bans:
            if not self.do("a banned use is added", self.licensor, "add_ban", work_id, rule):
                return None
        return work_id

    def open_licence(self, work_id: int, label: str, expected: str = "OPEN", attempts: int = 3) -> bool:
        for _ in range(attempts):
            if not self.do(f"the AI charter review of {label} runs", self.licensor, "open_work", work_id):
                return False
            work = self.view("get_work", work_id)
            note = f" ({work['review']})" if work["review"] else ""
            self.reading(f"charter review of {label}", expected, work["status"] + note)
            self.check("the licence is either open with no objection, or still a draft",
                       work["status"] == "DRAFT" or (work["status"] == "OPEN" and not work["review"]), work)
            if work["status"] == "OPEN":
                return True
        return False

    def ask(self, work_id: int, label: str, use: str, expected: str):
        alice, licensor = self.credit(self.alice), self.credit(self.licensor)
        if not self.do(f"the AI ruling for {label} runs", self.alice, "request_clearance", work_id, use, self.page):
            return None
        row = self.view("requests_of", self.alice.address, 0, 1)[0]
        self.reading(f"ruling for {label}", expected, describe(row))
        self.check(f"{label}: there is an offer exactly when a tier covers the use",
                   (row["status"] == "OFFERED") == (row["outcome"] == "TIER") == (row["tier"] > 0), row)
        self.check(f"{label}: one filing fee moved from applicant to licensor",
                   alice - self.credit(self.alice) == FEE and self.credit(self.licensor) - licensor == FEE)
        return row

    def appeal(self, work_id: int, row: dict) -> None:
        tiers = self.view("get_work", work_id)["tiers"]

        def price(r):
            return int(tiers[r["tier"] - 1]["price"]) if r["outcome"] == "TIER" else None

        alice = self.credit(self.alice)
        if not self.do("the applicant appeals once", self.alice, "appeal", row["id"], ARGUMENT):
            return
        after = self.view("get_request", row["id"])
        self.reading("appeal of the advertising use", "FORBIDDEN again", describe(after))
        improved = price(after) is not None and (price(row) is None or price(after) < price(row))
        self.check("the appeal cost a fee exactly when the outcome did not improve",
                   alice - self.credit(self.alice) == (0 if improved else FEE), after)
        self.refuse("a second appeal is refused", self.alice, "appeal", row["id"], "Please look once more.",
                    reason="appealed once")

    def buy(self, work_id: int, row, label: str):
        if not row or row["status"] != "OFFERED":
            self.log(f"  – there is no offer for {label}: the steps that need this permit are skipped")
            return None
        tier = self.view("get_work", work_id)["tiers"][row["tier"] - 1]
        price, deposit = int(tier["price"]), int(tier["deposit"])
        alice, licensor = self.credit(self.alice), self.credit(self.licensor)
        locked = int(self.view("solvency")["locked"])
        if not self.do(f"the permit for {label} is bought", self.alice, "accept", row["id"]):
            return None
        permit = self.view("permits_of", self.alice.address, 0, 1)[0]
        self.check("the price went to the licensor, the deposit was taken from the holder",
                   alice - self.credit(self.alice) == price + deposit
                   and self.credit(self.licensor) - licensor == price)
        self.check("the permit is active with its deposit locked",
                   permit["status"] == "ACTIVE" and permit["deposit"] == str(deposit) and permit["url"] == self.page
                   and int(self.view("solvency")["locked"]) - locked == deposit, permit)
        self.permits.append(permit["id"])
        return permit["id"]

    def audit(self, actor, permit_id: int, label: str, expected: str):
        before = self.permit(permit_id)
        if before["status"] not in ("ACTIVE", "FLAGGED"):
            self.log(f"  – {label} is {before['status']}: not audited")
            return None
        if before["status"] == "ACTIVE" and before["audits"]:
            self.wait_until(before["last_audit"] + 60, "for the pause between audits")
        people = {"alice": self.alice, "watcher": self.watcher, "licensor": self.licensor}
        credits = {name: self.credit(who) for name, who in people.items()}
        stake = int(self.view("get_work", before["work_id"])["audit_stake"])
        if not self.do(f"the AI audit of {label} runs", actor, "audit", permit_id):
            return None
        after = self.permit(permit_id)
        verdict = after["verdict"]
        owed = f" → tier {after['owed_tier']}" if verdict == "OVER_TIER" else ""
        self.reading(f"audit of {label}", expected, verdict + owed)
        moved = {name: self.credit(who) - credits[name] for name, who in people.items()}
        still = {name: 0 for name in people}

        if before["status"] == "ACTIVE" and verdict in VIOLATIONS:
            right = after["flag"] == verdict and (
                (before["cures"] >= 2 and after["status"] == "FORFEITED")
                or (after["status"] == "FLAGGED" and after["cure_by"] > 0 and moved == still)
            )
        elif before["status"] == "ACTIVE":
            paid = stake if verdict in CLEARING and actor is not self.alice else 0
            wanted = dict(still)
            if paid:
                wanted.update(alice=paid, watcher=-paid)
            right = after["status"] == "ACTIVE" and after["deposit"] == before["deposit"] and moved == wanted
        elif verdict in CLEARING:
            right = after["status"] == "ACTIVE" and after["cures"] == before["cures"] + 1 and moved == still
        else:
            used = 0 if verdict == "DARK" else 1
            right = (after["status"] == "FLAGGED" and after["cure_by"] == before["cure_by"] and moved == still
                     and after["rechecks_left"] == before["rechecks_left"] - used)
        self.check(f"{label}: state and money follow the verdict", right, {"moved": moved, "permit": after})
        return after

    def true_up(self, permit_id: int) -> None:
        before = self.permit(permit_id)
        tier = self.view("get_work", before["work_id"])["tiers"][before["owed_tier"] - 1]
        difference = int(tier["price"]) - int(before["paid"])
        surcharge = difference // 2
        extra = max(0, int(tier["deposit"]) - int(before["deposit"]))
        alice, watcher, licensor = (self.credit(x) for x in (self.alice, self.watcher, self.licensor))
        if not self.do("the holder trues up to the tier the page needs", self.alice, "true_up", permit_id):
            return
        after = self.permit(permit_id)
        self.check("difference to the licensor, surcharge to the finder, deposit raised",
                   after["status"] == "ACTIVE" and after["tier"] == before["owed_tier"]
                   and alice - self.credit(self.alice) == difference + surcharge + extra
                   and self.credit(self.licensor) - licensor == difference
                   and self.credit(self.watcher) - watcher == surcharge, after)

    def settle(self, permit_id: int, label: str) -> None:
        before = self.permit(permit_id)
        if before["status"] != "FLAGGED":
            return
        self.wait_until(before["cure_by"], "for the cure time to run out")
        self.refuse(f"{label}: after the cure time the holder can no longer recheck", self.alice, "audit", permit_id,
                    reason="call settle")
        watcher, licensor = self.credit(self.watcher), self.credit(self.licensor)
        if not self.do(f"{label}: anyone settles an unrepaired flag", self.bob, "settle", permit_id):
            return
        after = self.permit(permit_id)
        deposit = int(before["deposit"])
        bounty = deposit // 5
        if before["flagger"].lower() == self.alice.address.lower():  # nobody earns a bounty on their own breach
            gets = {"watcher": 0, "licensor": deposit}
            rule = "the holder found it themselves: the licensor keeps the whole deposit"
        else:
            gets = {"watcher": bounty, "licensor": deposit - bounty}
            rule = "20% to the finder, 80% to the licensor"
        self.check(f"{label}: the deposit is forfeited, {rule}",
                   after["status"] == "FORFEITED" and after["deposit"] == "0"
                   and self.credit(self.watcher) - watcher == gets["watcher"]
                   and self.credit(self.licensor) - licensor == gets["licensor"], after)

    def release(self, permit_id: int) -> None:
        before = self.permit(permit_id)
        if before["status"] != "ACTIVE":
            return
        self.wait_until(before["ends_at"], "for the permit term to end")
        alice = self.credit(self.alice)
        if not self.do("after the term anyone can release the permit", self.bob, "release", permit_id):
            return
        after = self.permit(permit_id)
        self.check("the deposit is back with the holder",
                   after["status"] == "RELEASED" and self.credit(self.alice) - alice == int(before["deposit"]), after)

    # ---- the scenario ------------------------------------------------------------

    def setup(self, address=None) -> None:
        self.part("setup")
        self.check("the node speaks the v0.6 fee path", self.net.preflight() == "v0.6")
        for who in (self.licensor, self.alice, self.watcher, self.bob):
            self.net.fund(who.address, FUND)
        self.check("four accounts are funded", all(self.net.balance(w.address) >= FUND // 2 for w in
                                                   (self.licensor, self.alice, self.watcher, self.bob)))
        if address:
            self.address = address
        else:
            code = (ROOT / "contracts" / "clearance.py").read_text()
            self.address, tx = self.net.deploy(self.licensor, code)
            self.txs.append(("setup", "deploy", "ok", tx))
            self.last_tx[self.licensor.address] = tx
        self.log(f"  contract: {self.address}")
        self.check("the contract answers", self.view("stats")["version"] == "1.0.0")
        self.solvent()

    def money(self) -> None:
        self.part("credit: deposit and withdraw")
        amount = GEN // 5
        if not self.do("deposit_credit books the attached GEN", self.bob, "deposit_credit", value=amount):
            return
        self.check("the credit equals the deposit", self.credit(self.bob) == amount, self.credit(self.bob))
        self.withdraw("bob", self.bob)
        self.refuse("nothing is left to withdraw", self.bob, "withdraw_credit", reason="nothing to withdraw")
        self.solvent()

    def licence(self):
        self.part("licence: drafting and AI charter review")
        work_id = self.draft("RFC 2606", (NOTES_TIER, PUBLIC_TIER), BANS, CURE)
        if work_id is None:
            return None
        self.refuse("a stranger cannot edit the draft", self.bob, "add_ban", work_id, "Anything I like.",
                    reason="only the licensor")
        self.refuse("a draft sells nothing", self.alice, "request_clearance", work_id, USE_PUBLIC, self.page,
                    reason="not open")
        trap = self.draft("", (("Advertising", "Running the text inside paid advertisements for products.",
                                GEN // 25, GEN // 10),), ("Any use of the text in advertising of any kind.",), CURE,
                          "Example-domains notice (trap terms)")
        if trap is not None:
            self.open_licence(trap, "terms that sell what they ban", expected="DRAFT", attempts=1)
        if not self.open_licence(work_id, "the real licence"):
            self.check("the real licence opened, so the run can continue", False, "rejected three times")
            return None
        self.refuse("open terms can no longer change", self.licensor, "add_ban", work_id, "A late extra rule.",
                    reason="terms are fixed")
        return work_id

    def rulings(self, work_id: int):
        self.part("rulings: the models interpret the licence")
        self.refuse("no credit, no ruling", self.bob, "request_clearance", work_id, USE_PUBLIC, self.page,
                    reason="not enough credit")
        self.refuse("the licensor cannot clear their own work", self.licensor, "request_clearance", work_id,
                    USE_PUBLIC, self.page, reason="their own")
        self.refuse("a private address is not a use page", self.alice, "request_clearance", work_id, USE_PUBLIC,
                    "http://localhost/page", reason="public http(s)")
        if not self.do("the applicant deposits credit", self.alice, "deposit_credit", value=3 * GEN // 2):
            return None, None
        notes = self.ask(work_id, "private notes", USE_NOTES, "TIER 1")
        public = self.ask(work_id, "a public documentation page", USE_PUBLIC, "TIER 2")
        advert = self.ask(work_id, "a paid advertisement", USE_ADVERT, "FORBIDDEN")
        if advert:
            if advert["status"] == "REFUSED":
                self.refuse("a refused use cannot be bought", self.alice, "accept", advert["id"], reason="no offer")
            self.appeal(work_id, advert)
        if notes and notes["status"] == "OFFERED":
            self.refuse("only the applicant can accept", self.watcher, "accept", notes["id"],
                        reason="only the applicant")
        self.solvent()
        return notes, public

    def enforcement(self, work_id: int, notes, public) -> None:
        self.part("permits and AI audits")
        if not self.do("the watcher deposits an audit stake", self.watcher, "deposit_credit", value=GEN // 10):
            return
        honest = self.buy(work_id, public, "the public page")
        if honest is not None:
            self.refuse("a permit cannot be released before its term ends", self.bob, "release", honest,
                        reason="has not ended")
            self.audit(self.watcher, honest, "the honest permit", "WITHIN")
        cheap = self.buy(work_id, notes, "private notes (bought, then published openly)")
        if cheap is not None:
            state = self.audit(self.watcher, cheap, "the under-declared permit", "OVER_TIER → tier 2")
            if state and state["status"] == "FLAGGED":
                self.refuse("only the holder may recheck a flagged page", self.watcher, "audit", cheap,
                            reason="only the permit holder")
                self.refuse("a flag cannot be settled inside the cure time", self.bob, "settle", cheap,
                            reason="still running")
                if self.time_left(state) < MIN_TIME_LEFT:
                    self.log("  – the cure time is nearly over: the repair steps are skipped")
                elif state["flag"] == "OVER_TIER":
                    self.true_up(cheap)
                    self.audit(self.alice, cheap, "the trued-up permit", "WITHIN")
                else:
                    self.audit(self.alice, cheap, "the flagged permit, rechecked", "OVER_TIER → tier 2")
        self.solvent()

    def credit_line(self) -> None:
        self.part("a missing credit line, a failed recheck and the forfeit")
        work_id = self.draft("Courtesy of the Clearance demo desk", (PUBLIC_TIER,), BANS, SHORT_CURE,
                             "Example-domains notice, attribution edition")
        if work_id is None or not self.open_licence(work_id, "the attribution licence"):
            return
        row = self.ask(work_id, "a public page (attribution licence)", USE_PUBLIC, "TIER 1")
        found_by_watcher = self.buy(work_id, row, "the attribution licence")
        if found_by_watcher is None:
            return
        state = self.audit(self.watcher, found_by_watcher, "a page without the credit line", "NO_CREDIT")
        if state and state["status"] == "FLAGGED":
            if self.time_left(state) >= MIN_TIME_LEFT:
                self.audit(self.alice, found_by_watcher, "the same page, rechecked by the holder", "NO_CREDIT")
            else:
                self.log("  – the cure time is nearly over: the recheck is skipped")
        again = self.ask(work_id, "a second public page (attribution licence)", USE_PUBLIC, "TIER 1")
        found_by_holder = self.buy(work_id, again, "the second attribution permit")
        if found_by_holder is not None:
            self.audit(self.alice, found_by_holder, "the second page, audited by its own holder", "NO_CREDIT")
        if not self.quick:
            self.settle(found_by_watcher, "found by the watcher")
            if found_by_holder is not None:
                self.settle(found_by_holder, "found by the holder")
        self.solvent()

    def wrap_up(self, work_id) -> None:
        self.part("release, retirement and withdrawals")
        if not self.quick:
            for permit_id in self.permits:
                self.release(permit_id)
        self.refuse("an unknown permit cannot be audited", self.watcher, "audit", 1_000_000, reason="permit id")
        if work_id is not None:
            self.refuse("a stranger cannot retire the licence", self.bob, "retire_work", work_id,
                        reason="only the licensor")
        pending = None
        if work_id is not None:
            pending = self.ask(work_id, "a use requested just before retirement", USE_PUBLIC, "TIER 2")
        if work_id is not None and self.do("the licensor retires the licence", self.licensor, "retire_work", work_id):
            self.refuse("a retired licence takes no new requests", self.alice, "request_clearance", work_id,
                        USE_PUBLIC, self.page, reason="not open")
            if pending and pending["status"] == "OFFERED":
                self.refuse("an offer cannot be bought once the licence is retired", self.alice, "accept",
                            pending["id"], reason="not open")
        self.withdraw("licensor", self.licensor)
        self.withdraw("watcher", self.watcher)
        self.withdraw("alice", self.alice)
        self.solvent()

    def play(self, address=None) -> None:
        try:
            self.setup(address)
            self.money()
            work_id = self.licence()
            if work_id is not None:
                notes, public = self.rulings(work_id)
                self.enforcement(work_id, notes, public)
                self.credit_line()
                self.wrap_up(work_id)
        except KeyboardInterrupt:
            self.check("the run was not interrupted", False, "interrupted by hand")
        except Exception as error:  # an RPC or node failure: report what was covered
            self.check("the run finished without an unexpected error", False, f"{type(error).__name__}: {error}")

    # ---- report ---------------------------------------------------------------

    @property
    def failed(self) -> list:
        return [c for c in self.checks if not c[2]]

    def report(self, folder: Path) -> Path:
        folder.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        cell = lambda text: str(text).replace("|", "\\|").replace("\n", " ")
        lines = [
            f"# Clearance end-to-end run ({self.net.name})",
            "",
            f"- date (UTC): {stamp}",
            f"- contract: `{self.address}`",
            f"- use page: {self.page}",
            f"- result: **{len(self.checks) - len(self.failed)} of {len(self.checks)} checks passed**",
            f"- mode: {'quick (settle and release not exercised)' if self.quick else 'full'}",
            "",
            "## Checks",
            "",
            "| section | check | result | detail |",
            "|---|---|---|---|",
            *(f"| {cell(s)} | {cell(n)} | {'pass' if ok else 'FAIL'} | {cell(d)} |" for s, n, ok, d in self.checks),
            "",
            "## What the models said",
            "",
            "| step | sensible reading | answer |",
            "|---|---|---|",
            *(f"| {cell(n)} | {cell(e)} | {cell(g)} |" for n, e, g in self.readings),
            "",
            "## Transactions",
            "",
            "| section | method | outcome | hash |",
            "|---|---|---|---|",
            *(f"| {cell(s)} | `{f}` | {o} | `{t}` |" for s, f, o, t in self.txs),
            "",
        ]
        path = folder / f"e2e-{self.net.name}-{stamp}.md"
        path.write_text("\n".join(lines))
        return path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--address", help="use an existing deployment instead of deploying")
    parser.add_argument("--page", default=PAGE, help="public page the permits are issued for")
    parser.add_argument("--quick", action="store_true", help="skip the waits for settle and release")
    parser.add_argument("--rehearse", action="store_true", help="run against the in-process chain with a toy model")
    args = parser.parse_args()

    if args.rehearse:
        sys.path.insert(0, str(ROOT / "tests"))
        from simchain import SimChain

        net = SimChain()
    else:
        from chain import Studionet

        net = Studionet()
    started = time.time()
    run = Run(net, page=args.page, quick=args.quick)
    run.play(args.address)
    path = run.report(ROOT / ("artifacts" if args.rehearse else "reports"))
    print(f"\n{len(run.checks) - len(run.failed)} of {len(run.checks)} checks passed in {int(time.time() - started)} s")
    print(f"report: {path.relative_to(ROOT)}")
    sys.exit(1 if run.failed else 0)


if __name__ == "__main__":
    main()
