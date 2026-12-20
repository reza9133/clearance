"""What an independent validator accepts. Money follows the outcome, the tier and the verdict, so a leader that differs
in any of them, or quotes text the validator cannot see, must be voted down."""

import pytest

from conftest import ADVERT, ALICE, CAPTION, CAROL, CREDIT, GEN, GOOD_PAGE, LICENSOR, page

USE = "Cover picture for an article about the mountain."
AD_PAGE = page(ADVERT, CAPTION, CREDIT)


def agrees(world, **kwargs) -> bool:
    return world.vm.run_validator(**kwargs)


def reply(shown=True, bans=(), covers=(1,), beyond=False, quote=CAPTION):
    return {"shown": shown, "bans": list(bans), "covers": list(covers), "beyond": beyond, "quote": quote,
            "reason": "another reader"}


# ---- charter review


def test_review_validator(world):
    work_id = world.draft()
    world.mocks(review={"sound": True, "problem": ""})
    world.by(LICENSOR).open_work(work_id)
    assert agrees(world)
    world.mocks(review={"sound": False, "problem": "no"})
    assert not agrees(world)
    world.mocks(review={"sound": True})
    for forged in ({"sound": 1, "problem": ""}, {"sound": "true", "problem": ""}, {"sound": True},
                   {"sound": True, "problem": "x" * 201}, "sound", None):
        assert not agrees(world, leader_result=forged)


def test_review_validator_compares_only_the_verdict(world):
    work_id = world.draft()
    world.mocks(review={"sound": False, "problem": "Tier one is vague."})
    world.by(LICENSOR).open_work(work_id)
    world.mocks(review={"sound": False, "problem": "A different wording."})
    assert agrees(world)


def test_leader_error_is_never_accepted(world):
    work_id = world.draft()
    world.mocks(review={"sound": True})
    world.by(LICENSOR).open_work(work_id)
    assert not agrees(world, leader_error=Exception("[LLM_ERROR] the reply is not a JSON object"))


# ---- ruling


def ruled(world, covers=(1,), bans=()):
    work_id = world.open()
    world.fund(ALICE, GEN)
    world.ask(work_id, covers=covers, bans=bans)


def model(world, covers=(1,), bans=(), reason="other words"):
    world.mocks(ruling={"bans": list(bans), "covers": list(covers), "reason": reason})


def test_ruling_validator_agrees_on_substance(world):
    ruled(world, covers=[1])
    model(world, covers=[1, 2])  # same cheapest tier, other wording
    assert agrees(world)


@pytest.mark.parametrize("covers, bans", [([2], []), ([], []), ([1], [1])])
def test_ruling_validator_rejects_another_outcome(world, covers, bans):
    ruled(world, covers=[1])
    model(world, covers=covers, bans=bans)
    assert not agrees(world)


def test_ruling_validator_rejects_forged_results(world):
    ruled(world, covers=[1])
    model(world, covers=[1])
    honest = {"outcome": "TIER", "tier": 1, "ban": 0, "reason": "ok", "bans": []}
    assert agrees(world, leader_result=honest)
    for change in ({"tier": 2}, {"tier": True}, {"tier": "1"}, {"outcome": "NONE"}, {"ban": 1}, {"ban": False},
                   {"reason": None}, {"reason": "x" * 201}):
        assert not agrees(world, leader_result={**honest, **change}), change
    for forged in (None, "TIER", [1], {}):
        assert not agrees(world, leader_result=forged)


def test_the_recorded_ban_must_be_the_one_every_validator_records(world):
    work_id = world.draft(bans=False)
    world.by(LICENSOR).add_ban(work_id, "Training or fine-tuning machine learning models.")
    world.by(LICENSOR).add_ban(work_id, "Political campaigning of any kind.")
    world.mocks(review={"sound": True})
    world.by(LICENSOR).open_work(work_id)
    world.fund(ALICE, GEN)
    world.ask(work_id, covers=[], bans=[2, 1])  # the leader records the lowest rule it found broken: 1
    model(world, bans=[1], covers=[])
    assert agrees(world)
    model(world, bans=[2], covers=[])
    assert not agrees(world)  # this validator would record rule 2
    model(world, bans=[1, 2], covers=[])
    assert agrees(world)  # same lowest rule, so the same record
    model(world, bans=[], covers=[])
    assert not agrees(world)


def test_validator_with_a_broken_model_does_not_agree(world):
    ruled(world)
    world.mocks(ruling={"covers": "all"})
    with pytest.raises(Exception, match="LLM_ERROR"):  # in GenVM a failing validator counts as Disagree
        agrees(world)


# ---- audit


def audited(world, **kwargs):
    permit_id = world.permit_for()
    world.audit(permit_id, **kwargs)
    return permit_id


def see(world, body=GOOD_PAGE, status=200, **kwargs):
    world.mocks(audit=reply(**kwargs), body=body, status=status)


def test_audit_validator_agrees_on_substance(world):
    audited(world)
    see(world, quote="")
    assert agrees(world)


@pytest.mark.parametrize(
    "seen",
    [
        dict(shown=False),
        dict(body=AD_PAGE, covers=[2], quote=ADVERT),
        dict(body=page("Nothing but the caption.", CAPTION)),  # the credit line vanished
        dict(status=500),
        dict(status=404),
    ],
)
def test_audit_validator_rejects_another_reading(world, seen):
    audited(world)
    see(world, **seen)
    assert not agrees(world)


def test_over_tier_needs_the_same_tier_and_a_visible_quote(world):
    audited(world, body=AD_PAGE, covers=[2], quote=ADVERT)
    see(world, body=AD_PAGE, covers=[2], quote=CAPTION)
    assert agrees(world)  # another sentence of its own is fine: the leader's sentence is on this page too
    see(world, body=page("A rewritten page.", CAPTION, CREDIT), covers=[2], quote=CAPTION)
    assert not agrees(world)  # the sentence the leader relied on is not on this copy


def test_forged_readings_are_rejected(world):
    audited(world, body=AD_PAGE, covers=[2], quote=ADVERT)
    see(world, body=AD_PAGE, covers=[2], quote=ADVERT)
    honest = {"verdict": "OVER_TIER", "tier": 2, "quote": ADVERT, "reason": "advert"}
    assert agrees(world, leader_result=honest)
    for change in ({"quote": ""}, {"quote": "an invented advertising line"}, {"quote": "Book"}, {"quote": None},
                   {"tier": 1}, {"tier": "2"}, {"verdict": "OUTSIDE"}, {"verdict": "WITHIN"}, {"reason": 3}):
        assert not agrees(world, leader_result={**honest, **change}), change


def test_forged_quote_on_a_clean_verdict_is_rejected(world):
    audited(world)
    see(world)
    honest = {"verdict": "WITHIN", "tier": 0, "quote": CAPTION, "reason": "fine"}
    assert agrees(world, leader_result=honest)
    assert not agrees(world, leader_result={**honest, "quote": "A sentence the leader made up."})
    assert not agrees(world, leader_result={**honest, "quote": "x" * 201})


def test_leader_cannot_cure_or_flag_alone(world):
    permit_id = world.permit_for()
    over = {"body": AD_PAGE, "covers": [2], "quote": ADVERT}
    world.audit(permit_id, **over)
    world.audit(permit_id, who=ALICE)  # the leader says WITHIN
    see(world, **over)  # but the validator still sees the advert
    assert not agrees(world)


def test_deterministic_verdicts_agree_without_a_model(world):
    audited(world, status=404)
    world.mocks(status=410)
    assert agrees(world)
    world.mocks(body=GOOD_PAGE)
    world.vm.mock_llm("compliance auditor", '"{\\"shown\\": false}"')
    assert agrees(world)  # gone for the leader, taken down for the validator: both ABSENT


def test_leader_results_survive_calldata_encoding(world):
    """What run_nondet returns travels between nodes as calldata: no floats, no exotic types."""
    permit_id = world.permit_for()
    world.audit(permit_id)
    from genlayer import calldata

    for stored, _leader, _validator in world.vm._captured_validators:
        assert calldata.decode(calldata.encode(stored)) == stored
    assert len(world.vm._captured_validators) == 3  # review, ruling, audit
