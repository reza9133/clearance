"""What a stored quote, a credit line and a recorded rule must be, so that no validator-compatible result can say
something the page or the licence does not.

These come from reviews of other contracts that were rejected for the same class of flaw: a fragment kept from a longer
passage that leaves out its negation (hearsay), a label that is stored but not bound (redline), and a check that
matches more than it should."""

import time

import pytest

from conftest import ADVERT, ALICE, CAPTION, CAROL, CREDIT, GEN, LICENSOR, page

NEGATED = "We do not use the photograph in advertising or in the promotion of any product."
TAIL = "use the photograph in advertising or in the promotion of any product."  # the sentence without its "We do not"
HEAD = "We do not use the photograph in advertising"  # the sentence cut before its end


def agrees(world, **kwargs) -> bool:
    return world.vm.run_validator(**kwargs)


def flagged_page(world, body, quote, covers=(2,)):
    permit_id = world.permit_for()
    return permit_id, world.audit(permit_id, body=body, covers=list(covers), quote=quote)


# ---- a quote is a whole sentence or line (hearsay) -------------------------------------------------------------------


def test_a_whole_sentence_is_evidence(world):
    _, verdict = flagged_page(world, page(NEGATED, CREDIT), NEGATED)
    assert verdict == "OVER_TIER"


@pytest.mark.parametrize("fragment", [TAIL, HEAD, "not use the photograph in advertising or in the promotion"])
def test_a_fragment_of_a_sentence_proves_nothing(world, fragment):
    permit_id, verdict = flagged_page(world, page(NEGATED, CREDIT), fragment)
    assert verdict == "UNCLEAR"  # not OVER_TIER: the quote that would drop the negation is refused
    assert world.permit(permit_id)["status"] == "ACTIVE" and world.permit(permit_id)["quote"] == ""


def test_validators_refuse_a_leader_that_stored_a_fragment(world):
    permit_id, _ = flagged_page(world, page(NEGATED, CREDIT), NEGATED)
    world.mocks(audit={"shown": True, "bans": [], "covers": [2], "beyond": False, "quote": NEGATED, "reason": "x"},
                body=page(NEGATED, CREDIT))
    honest = {"verdict": "OVER_TIER", "tier": 2, "quote": NEGATED, "reason": "advert"}
    assert agrees(world, leader_result=honest)
    for fragment in (TAIL, HEAD, NEGATED[3:], NEGATED[:-1]):
        assert not agrees(world, leader_result={**honest, "quote": fragment}), fragment


def test_a_quote_may_not_run_across_two_blocks(world):
    body = page("Our summit tour is booked out", "Book the summit tour today and pay half price.", CREDIT)
    _, verdict = flagged_page(world, body, "Our summit tour is booked out Book the summit tour today and pay half price.")
    assert verdict == "UNCLEAR"


def test_a_heading_without_a_full_stop_is_a_whole_line(world):
    body = page("Spring sale: prints now half price", CREDIT)
    _, verdict = flagged_page(world, body, "Spring sale: prints now half price")
    assert verdict == "OVER_TIER"


def test_quotation_marks_around_the_sentence_are_not_part_of_it(world):
    body = page("\u201c" + ADVERT + "\u201d", CREDIT)
    _, verdict = flagged_page(world, body, ADVERT)
    assert verdict == "OVER_TIER"


def test_a_sentence_after_another_in_the_same_block_is_whole(world):
    body = page(f"{CAPTION} {ADVERT} More text follows here.", CREDIT)
    _, verdict = flagged_page(world, body, ADVERT)
    assert verdict == "OVER_TIER"


def test_a_sentence_cut_before_the_next_full_stop_is_not(world):
    body = page(f"{CAPTION} {ADVERT} More text follows here.", CREDIT)
    _, verdict = flagged_page(world, body, ADVERT[:-1])  # no full stop: ends in the middle of the sentence
    assert verdict == "UNCLEAR"


def test_a_quote_of_a_long_sentence_is_kept_whole_or_not_at_all(world):
    long_sentence = "Book the summit tour today " + "and pay only half price " * 8 + "this week."
    assert 200 < len(long_sentence) <= 300
    _, verdict = flagged_page(world, page(long_sentence, CREDIT), long_sentence)
    assert verdict == "OVER_TIER"
    _, verdict = flagged_page(world, page(long_sentence, CREDIT), long_sentence[:200])  # cut by the length limit
    assert verdict == "UNCLEAR"


# ---- the credit line is matched as a whole, where a visitor can see it -----------------------------------------------


@pytest.mark.parametrize("text", ["Photo by Nima Radka", "Photo by Nima Rads", "xPhoto by Nima Rad", "Photos by Nima Rad"])
def test_a_longer_text_does_not_contain_the_credit_line(world, text):
    permit_id = world.permit_for()
    assert world.audit(permit_id, body=page(CAPTION, text)) == "NO_CREDIT"


@pytest.mark.parametrize("text", ["Photo by Nima Rad.", "(Photo by Nima Rad)", "Credit - Photo by Nima Rad, 2026", CREDIT.upper()])
def test_the_credit_line_with_punctuation_around_it_counts(world, text):
    permit_id = world.permit_for()
    assert world.audit(permit_id, body=page(CAPTION, text)) == "WITHIN"


def test_a_credit_line_split_over_inline_tags_still_counts(world):
    permit_id = world.permit_for()
    assert world.audit(permit_id, body=page(CAPTION, "<b>Photo</b> by <a href='/n'>Nima Rad</a>")) == "WITHIN"


@pytest.mark.parametrize(
    "hidden",
    [
        f"<span style='display:none'>{CREDIT}</span>",
        f'<span style="visibility: hidden">{CREDIT}</span>',
        f"<div hidden>{CREDIT}</div>",
        f"<div style='color:red;DISPLAY : NONE !important'><div>x</div>{CREDIT}</div>",  # after a nested div closed
        f"<p hidden=hidden>{CREDIT}</p>",
        f"<ul style='display:none'><li>a</li><li>{CREDIT}</li></ul>",
    ],
)
def test_a_credit_line_hidden_on_its_own_element_does_not_count(world, hidden):
    permit_id = world.permit_for()
    assert world.audit(permit_id, body=page(CAPTION) + hidden) == "NO_CREDIT"


@pytest.mark.parametrize(
    "visible",
    [
        f"<p title='a hidden thing'>{CREDIT}</p>",
        f"<p class='hidden'>{CREDIT}</p>",
        f"<p data-hidden='1'>{CREDIT}</p>",
        f"<p aria-hidden='true'>{CREDIT}</p>",
        f"<div style='display:none'></div><p>{CREDIT}</p>",
        f"<img hidden src='x.png'><p>{CREDIT}</p>",
    ],
)
def test_other_attributes_do_not_hide_text(world, visible):
    permit_id = world.permit_for()
    assert world.audit(permit_id, body=page(CAPTION) + visible) == "WITHIN"


def test_hidden_text_cannot_carry_the_evidence_either(world):
    body = page(CREDIT) + f"<div hidden><p>{ADVERT}</p></div>"
    _, verdict = flagged_page(world, body, ADVERT)
    assert verdict == "UNCLEAR"  # the sentence is not on the page a visitor sees


def test_an_unclosed_hidden_element_hides_the_rest_like_a_browser(world):
    permit_id = world.permit_for()
    body = page(CAPTION) + f"<div hidden>never closed {CREDIT}"
    assert world.audit(permit_id, body=body) == "NO_CREDIT"


def test_a_hostile_page_of_hidden_elements_is_read_in_linear_time(world):
    permit_id = world.permit_for()
    bodies = ["<div hidden>" * 30_000, "<div hidden>x</div>" * 15_000, "<p style='display:none'>" * 15_000 + "</p>" * 15_000]
    for body in bodies:
        started = time.time()
        world.audit(permit_id, body=page(CAPTION, CREDIT) + body)
        world.later(61)
        assert time.time() - started < 20


def test_character_references_cannot_forge_a_block_boundary(world):
    sentence = f"We do not {TAIL}"
    forged = f"We do not &#8233; {TAIL}"  # U+2029 as a character reference
    _, verdict = flagged_page(world, page(forged, CREDIT), TAIL)
    assert verdict == "UNCLEAR"
    assert sentence  # the honest sentence is unchanged


# ---- the recorded rule is exactly bound (redline) ---------------------------------------------------------------------


def two_bans(world):
    work_id = world.draft(bans=False)
    world.by(LICENSOR).add_ban(work_id, "Training or fine-tuning machine learning models.")
    world.by(LICENSOR).add_ban(work_id, "Political campaigning of any kind.")
    world.mocks(review={"sound": True})
    world.by(LICENSOR).open_work(work_id)
    world.fund(ALICE, GEN)
    return work_id


def test_the_recorded_ban_is_the_lowest_one_broken(world):
    work_id = two_bans(world)
    request_id = world.ask(work_id, covers=[], bans=[2, 1])
    assert world.request(request_id)["ban"] == 1 and world.request(request_id)["outcome"] == "FORBIDDEN"


def test_validators_find_the_same_recorded_ban(world):
    work_id = two_bans(world)
    world.ask(work_id, covers=[], bans=[1, 2])
    leader = {"outcome": "FORBIDDEN", "tier": 0, "ban": 1, "reason": "x"}
    world.mocks(ruling={"bans": [1, 2], "covers": [], "reason": "y"})
    assert agrees(world, leader_result=leader)
    assert not agrees(world, leader_result={**leader, "ban": 2})  # also broken, but not the one every validator records
    world.mocks(ruling={"bans": [2], "covers": [], "reason": "y"})
    assert not agrees(world, leader_result=leader)  # this validator would record rule 2
    assert agrees(world, leader_result={**leader, "ban": 2})
    world.mocks(ruling={"bans": [], "covers": [], "reason": "y"})
    assert not agrees(world, leader_result=leader)  # nothing broken here: another outcome altogether


def test_no_ban_is_recorded_for_a_tier_or_none(world):
    work_id = two_bans(world)
    world.ask(work_id, covers=[1])
    world.mocks(ruling={"bans": [], "covers": [1], "reason": "y"})
    honest = {"outcome": "TIER", "tier": 1, "ban": 0, "reason": "ok"}
    assert agrees(world, leader_result=honest)
    assert not agrees(world, leader_result={**honest, "ban": 1})


# ---- the compared form never merges texts that mean different things (unison) ------------------------------------------


def bare(world):
    c = world.by(LICENSOR)
    work_id = c.create_work("Signs", "A work used to check how texts are compared.", "", 0, 86400, 3600)
    return c, work_id


@pytest.mark.parametrize(
    "first, second",
    [
        ("Use with a delay of -10 days or less.", "Use with a delay of 10 days or less."),
        ("Use with a delay of \u221210 days or less.", "Use with a delay of 10 days or less."),
        ("Use when the delay is >5 days after release.", "Use when the delay is <5 days after release."),
        ("Use by 3 people at most in the studio.", "Use by 30 people at most in the studio."),
    ],
)
def test_signs_comparisons_and_numbers_keep_two_tiers_apart(world, first, second):
    c, work_id = bare(world)
    c.add_tier(work_id, "First tier", first, 1, 10**15)
    c.add_tier(work_id, "Second tier", second, 2, 10**15)
    assert [t["scope"] for t in world.work(work_id)["tiers"]] == [first, second]


def test_only_typography_and_case_make_two_texts_the_same(world):
    c, work_id = bare(world)
    c.add_tier(work_id, "First tier", "Use in a \u201cdocumentary\u201d \u2014 with credit.", 1, 10**15)
    world.refused(LICENSOR, "already in the licence", lambda c: c.add_tier(work_id, "Other name", 'USE IN A "DOCUMENTARY" - WITH CREDIT.', 1, 10**15))
    c.add_ban(work_id, "No use in the delay >5 days window.")
    c.add_ban(work_id, "No use in the delay <5 days window.")
    assert len(world.work(work_id)["bans"]) == 2
