"""The live script, rehearsed against an in-process chain that runs the real contract.

Three things are proven here: the script passes against a sensible model; it still passes (every rule holds) when the
models answer at random and the validators keep failing to agree; and it FAILS when the contract is broken.
"""

import sys
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "tests"))

from e2e import Run  # noqa: E402
from simchain import SimChain, ToyModel  # noqa: E402


def rehearse(quick=False, contract=None, **chain):
    net = SimChain(contract=contract, **chain)
    try:
        run = Run(net, quick=quick, log=lambda *_: None)
        run.play()
        return run, net
    finally:
        net.close()


def broken(failed):
    """Failures that are the network's or the models' doing (no agreement however often it is tried, a licence that
    never opens), not a broken rule."""
    return [c for c in failed
            if not c[1].startswith("the real licence opened") and not c[3].startswith("no_consensus")]


def test_a_sensible_model_passes_everything():
    run, net = rehearse()
    assert not run.failed, run.failed
    assert len(run.checks) > 90
    for name, expected, got in run.readings:
        assert got.startswith(expected.split(" ")[0]) or expected.startswith(got.split(" ")[0]), (name, expected, got)
    sections = {c[0] for c in run.checks}
    assert len(sections) == 7  # setup, credit, licence, rulings, permits, credit line, release
    assert {t[1] for t in run.txs} >= {"deploy", "deposit_credit", "withdraw_credit", "create_work", "add_tier", "add_ban",
                                        "open_work", "retire_work", "request_clearance", "appeal", "accept", "audit",
                                        "true_up", "settle", "release"}


def test_quick_mode_skips_the_waits_only():
    run, _ = rehearse(quick=True)
    assert not run.failed, run.failed
    done = {t[1] for t in run.txs if t[2] == "ok"}
    assert "settle" not in done and "release" not in done and "true_up" in done


@pytest.mark.parametrize("seed", range(10))
def test_random_models_and_failing_validators_never_break_a_rule(seed):
    run, net = rehearse(model=ToyModel(chaos=0.5, seed=seed), flaky=0.25, seed=seed)
    assert not broken(run.failed), broken(run.failed)
    assert run.checks


def test_every_kind_of_reading_shows_up_under_chaos():
    seen = set()
    for seed in range(25):
        run, _ = rehearse(model=ToyModel(chaos=0.6, seed=seed), flaky=0.1, seed=seed)
        assert not broken(run.failed), (seed, broken(run.failed))
        seen |= {got.split(" ")[0].strip("()") for name, _, got in run.readings if name.startswith("audit")}
    assert {"WITHIN", "ABSENT", "OVER_TIER", "OUTSIDE", "NO_CREDIT"} <= seen, seen


def test_report_is_written(tmp_path):
    run, net = rehearse(quick=True)
    path = run.report(tmp_path)
    text = path.read_text()
    assert "checks passed" in text and "## What the models said" in text and "## Transactions" in text
    assert "FAIL" not in text


# Bugs planted in a copy of the contract. A script that cannot see them proves nothing.
PLANTED = [
    ("rulings are free", "        self._pay(applicant, work.licensor, fee)\n        now = _now()", "        now = _now()"),
    ("the deposit is not booked as locked", "        self.locked = gl.u256(int(self.locked) + deposit)\n", ""),
    ("withdrawing keeps the credit", "        self._debit(who, amount)\n        self.total_out", "        self.total_out"),
    ("release before the term", "if _now() < int(permit.ends_at):", "if False:"),
    ("settling before the deadline", "if _now() < int(permit.cure_by):", "if False:"),
    ("truing up has no surcharge", "surcharge = difference * SURCHARGE_BPS // BPS", "surcharge = 0"),
    ("strangers audit for free", "self._require_credit(sender, stake)\n", "stake = 0\n"),
    ("anyone can retire a licence",
     'self._only(work.licensor, "only the licensor can do that")\n        if work.status != OPEN:',
     "if work.status != OPEN:"),
    ("open terms can be edited", "        if work.status != DRAFT:\n", "        if False:\n"),
    ("strangers recheck flagged permits",
     '            self._only(permit.holder, "only the permit holder can recheck a flagged permit")\n', ""),
    ("appeals are unlimited", "if req.appealed:", "if False:"),
    ("the licensor may clear their own work", "if applicant == work.licensor:", "if False:"),
    ("a retired licence still sells",
     'raise gl.vm.UserError("this licence is not open")\n        tier = work.tiers', "pass\n        tier = work.tiers"),
    ("the offer of a refused ruling can be bought",
     'if req.status != OFFERED:\n            raise gl.vm.UserError("there is no offer',
     'if req.status == ACCEPTED:\n            raise gl.vm.UserError("there is no offer'),
    ("a flag can be settled early", "if _now() < int(permit.cure_by):", "if False:"),
    ("the holder earns a bounty on their own breach",
     "self._credit(finder if finder != permit.holder else work.licensor, bounty)", "self._credit(finder, bounty)"),
]


@pytest.mark.parametrize("name, old, new", PLANTED, ids=[p[0] for p in PLANTED])
def test_the_script_catches_a_broken_contract(name, old, new):
    source = (ROOT / "contracts" / "clearance.py").read_text()
    assert source.count(old) == 1
    with tempfile.TemporaryDirectory() as tmp:
        mutant = Path(tmp) / "clearance.py"
        mutant.write_text(source.replace(old, new))
        run, _ = rehearse(contract=mutant)
    assert run.failed, f"the e2e script did not notice: {name}"
