#!/usr/bin/env python3
"""Mutation testing: plant one bug at a time in the contract and require the test suite to notice.

    python3 scripts/mutate.py            # all mutants
    python3 scripts/mutate.py 0 20       # mutants 0..19

A surviving mutant means a rule of the contract that no test is really holding.
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTRACT = "contracts/clearance.py"

# (what the bug does, code as written, code with the bug)
#
# Left out on purpose, because no input can tell them apart from the original code:
#   * the explicit '"@" / ":" in host' test in _public_url: the domain-label pattern already rejects both characters.
MUTANTS = [
    ("licensor text may address the AI", 'if _steers(text):\n        raise gl.vm.UserError(f"{label}',
     'if False:\n        raise gl.vm.UserError(f"{label}'),
    ("private top-level domains are allowed", "or tld in _PRIVATE_TLDS:", ":"),
    ("script blocks count as page text", "if tag in _SKIPPED_BLOCKS:", "if False:"),
    ("hidden elements count as page text", "elif tag not in _VOID and _is_hidden(low[j:end]):", "elif False:"),
    ("a nested element ends a hidden one early", "depth += -1 if found.group(1) else 1", "depth -= 1"),
    ("the ends of blocks are not marked", 'out.append(_BREAK if tag in _BLOCKS else " ")', 'out.append(" ")'),
    ("server errors are read as pages", "if status >= 400:", "if status >= 600:"),
    ("a deleted page is only dark", "if status in (404, 410):", "if status in (410,):"),
    ("rule number 0 is accepted", "and 1 <= item <= count:", "and 0 <= item <= count:"),
    ("the dearest tier wins", "return min(numbers, key=", "return max(numbers, key="),
    ("a ban no longer beats a tier", "    if bans:\n        result.update(outcome=FORBIDDEN",
     "    if bans and not covers:\n        result.update(outcome=FORBIDDEN"),
    ("any quote is believed", "if not _on_page(quote, page):", "if False:"),
    ("a fragment of a sentence is a quote",
     "if _starts_sentence(page, pos) and _ends_sentence(page, pos + len(text), text[-1]):", "if True:"),
    ("a quote may start in the middle of a sentence", "if _starts_sentence(page, pos) and _ends_sentence(", "if _ends_sentence("),
    ("a quote may stop in the middle of a sentence", "and _ends_sentence(page, pos + len(text), text[-1]):", ":"),
    ("the credit line is not checked", "if credit and not _has_credit(page, credit):", "if False:"),
    ("the credit line may sit inside a longer word",
     "if (pos == 0 or not flat[pos - 1].isalnum()) and (end >= len(flat) or not flat[end].isalnum()):", "if True:"),
    ("the bought tier counts as over tier", "if prices[best - 1] <= bought:", "if prices[best - 1] < bought:"),
    ("over tier needs no quote", "    if not quote:\n        return _reading(UNCLEAR, reason), page\n",
     "    pass\n"),
    ("text aimed at the model goes unnoticed", "    if _steers(text):\n        return _reading(TAMPERED",
     "    if False:\n        return _reading(TAMPERED"),
    ("validators ignore the tier of a ruling",
     'if type(theirs.get("tier")) is not int or theirs["tier"] != mine["tier"]:\n        return False\n    if type(theirs.get("ban"))',
     'if type(theirs.get("tier")) is not int:\n        return False\n    if type(theirs.get("ban"))'),
    ("validators accept any recorded ban", 'if theirs["ban"] != mine["ban"]:', "if False:"),
    ("validators trust the leader's quote", "return _on_page(quote, page)\n    return mine", "return True\n    return mine"),
    ("validators ignore the tier of a reading",
     'if type(theirs.get("tier")) is not int or theirs["tier"] != mine["tier"]:\n        return False\n    quote',
     'if type(theirs.get("tier")) is not int:\n        return False\n    quote'),
    ("validators ignore the verdict", 'theirs.get("verdict") != mine["verdict"]:', "False:"),
    ("validators accept a failed leader",
     "return False\n        return _accept_review(", "return True\n        return _accept_review("),
    ("withdrawing keeps the credit", "        self._debit(who, amount)\n        self.total_out",
     "        self.total_out"),
    ("a licence opens whatever the review says", 'if res["sound"] is True:', "if True:"),
    ("the licensor may clear their own work", "if applicant == work.licensor:", "if False:"),
    ("rulings are free", "        self._pay(applicant, work.licensor, fee)\n        now = _now()",
     "        now = _now()"),
    ("a successful appeal is charged too", "        if not improved:\n", "        if True:\n"),
    ("appeals are unlimited", "if req.appealed:", "if False:"),
    ("expired offers can be bought", "if now >= int(req.expires):", "if False:"),
    ("the deposit is not booked as locked", "        self.locked = gl.u256(int(self.locked) + deposit)\n", ""),
    ("no pause between audits", "now < int(permit.last_audit) + AUDIT_GAP:", "False:"),
    ("strangers recheck flagged permits",
     '            self._only(permit.holder, "only the permit holder can recheck a flagged permit")\n', ""),
    ("rechecks are unlimited", "if int(permit.rechecks) >= MAX_RECHECKS:", "if False:"),
    ("strangers audit for free", "self._require_credit(sender, stake)\n", "stake = 0\n"),
    ("a repair does not lift the flag", "            if verdict in CLEARING:\n                self._lift_flag(permit)",
     "            if verdict == 'NEVER':\n                self._lift_flag(permit)"),
    ("violations never forfeit at once", "if int(permit.cures) >= MAX_CURES:", "if False:"),
    ("a dark page uses up a recheck", "if verdict != DARK:", "if True:"),
    ("truing up has no surcharge", "surcharge = difference * SURCHARGE_BPS // BPS", "surcharge = 0"),
    ("any flag can be trued up", "if permit.status != FLAGGED or permit.flag != OVER_TIER:",
     "if permit.status != FLAGGED:"),
    ("truing up after the deadline",
     'if _now() >= int(permit.cure_by):\n            raise gl.vm.UserError("the cure time is over: call settle")\n        work',
     "work"),
    ("settling before the deadline", "if _now() < int(permit.cure_by):", "if False:"),
    ("the holder earns a bounty on their own breach",
     "self._credit(finder if finder != permit.holder else work.licensor, bounty)",
     "self._credit(finder, bounty)"),
    ("release before the term", "if _now() < int(permit.ends_at):", "if False:"),
    ("a flagged permit can be released", "if permit.status != ACTIVE:\n            raise gl.vm.UserError(\"only an active",
     "if permit.status == FORFEITED:\n            raise gl.vm.UserError(\"only an active"),
    ("open terms can be edited", "        if work.status != DRAFT:\n", "        if False:\n"),
    ("credit can go negative", "        self._require_credit(who, amount)\n        key", "        key"),
    ("cures are not counted", "permit.cures = gl.u8(int(permit.cures) + 1)", "permit.cures = permit.cures"),
    ("long pages are cut to their start", "spans = [(0, HEAD_CHARS), (len(text) - TAIL_CHARS, len(text))]\n    for needle in needles:",
     "return text[:HEAD_CHARS]\n    for needle in needles:"),
    ("anyone can retire a licence",
     'self._only(work.licensor, "only the licensor can do that")\n        if work.status != OPEN:',
     "if work.status != OPEN:"),
    ("a retired licence still sells",
     'raise gl.vm.UserError("this licence is not open")\n        tier = work.tiers', "pass\n        tier = work.tiers"),
    ("the offer of a refused ruling can be bought", 'if req.status != OFFERED:\n            raise gl.vm.UserError("there is no offer',
     'if req.status == ACCEPTED:\n            raise gl.vm.UserError("there is no offer'),
]


def run_suite(source: str) -> bool:
    """True when the whole suite passes on this version of the contract."""
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for folder in ("contracts", "tests"):
            shutil.copytree(ROOT / folder, work / folder, ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copy(ROOT / "pytest.ini", work / "pytest.ini")
        (work / "scripts").mkdir()
        for script in (ROOT / "scripts").glob("*.py"):
            shutil.copy(script, work / "scripts" / script.name)
        (work / CONTRACT).write_text(source)
        result = subprocess.run(
            [sys.executable, "-m", "pytest", "-x", "-q"], cwd=work, capture_output=True, text=True,
            env=dict(os.environ, FUZZ_FIRST="0", FUZZ_LAST="3"),
        )
    return result.returncode == 0


def run_mutant(index: int) -> str:
    title, old, new = MUTANTS[index]
    source = (ROOT / CONTRACT).read_text()
    if source.count(old) != 1:
        return "STALE"
    return "SURVIVED" if run_suite(source.replace(old, new)) else "caught"


def main() -> None:
    # A mutant only counts as caught if the unmodified contract passes under the very same settings.
    if not run_suite((ROOT / CONTRACT).read_text()):
        sys.exit("the suite does not pass on the unmodified contract: fix that before measuring anything")
    print("baseline: the suite passes on the unmodified contract", flush=True)
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    last = int(sys.argv[2]) if len(sys.argv) > 2 else len(MUTANTS)
    bad = []
    for index in range(first, min(last, len(MUTANTS))):
        outcome = run_mutant(index)
        print(f"{index:3d} {outcome:8s} {MUTANTS[index][0]}", flush=True)
        if outcome != "caught":
            bad.append(index)
    print(f"\n{min(last, len(MUTANTS)) - first - len(bad)} caught, {len(bad)} not caught {bad}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
