# Clearance

**A rights-clearance desk run by GenLayer's validator consensus.**

A licensor writes licence terms in plain language: priced tiers and banned uses. Anyone can describe what they want to
do with the work and the network's models rule which tier covers it. The applicant buys a permit and locks a deposit
behind it. Later, anyone can ask the network to read the web page the permit was issued for and check that the work is
used the way it was paid for. A breach is flagged, can be repaired or trued up, and otherwise costs the deposit.

It is a licence office that never closes, reads the actual page, and cannot be talked into anything.

Runs on **Studionet** (Studio v0.123, Consensus v0.6, GenVM v0.4, runner `v0.6.0-rc16`).

---

## Why this needs GenLayer

A deterministic contract can hold money and count to ten. It cannot answer *"does publishing this on a documentation
site fall under the editorial tier?"* or *"does this page, today, use the photograph in an advertisement?"*. Those
questions need language understanding and live web access, and the answer must still be one that independent
validators can agree on and that moves money.

Clearance uses the models for exactly that and nothing else:

| AI job | Method | Input | The models say | Plain code decides |
|---|---|---|---|---|
| **Charter review** | `open_work` | the licence | `sound` true or false: can it be applied, can it trap a buyer? | whether the licence opens |
| **Ruling** | `request_clearance`, `appeal` | licence + the applicant's description of the use | which banned rules the use breaks, which tiers cover all of it | `FORBIDDEN`, the **cheapest** covering tier, or `NONE`; price and deposit |
| **Audit** | `audit` | licence + the text of the declared page | is the work shown, which rules/tiers, one **quoted** sentence from the page | the verdict, the flag, the cure deadline, forfeit, true-up amount |

The house rule: **a model only answers "which rules, which tiers, which sentence". Every price, deadline and transfer is
computed by code from answers the validators agreed on.** Prices are not even shown to the models.

## How it works

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: accept (price paid, deposit locked)
    ACTIVE --> FLAGGED: audit finds a violation
    FLAGGED --> ACTIVE: clean recheck by the holder, or true_up
    FLAGGED --> FORFEITED: settle after the cure time
    ACTIVE --> FORFEITED: third violation (two cures already used)
    ACTIVE --> RELEASED: release after the term
```

1. **Licensor** `create_work`, `add_tier` (up to 4), `add_ban` (up to 5), then `open_work`. The charter review runs; a
   licence that sells what it bans, or cannot be applied, stays a draft. Open terms never change.
2. **Applicant** `deposit_credit`, then `request_clearance(work, use, use_url)`. The models rule. The result is an offer
   (`TIER n`), `FORBIDDEN` (a ban applies) or `NONE` (no tier covers it, or it is too vague). One `appeal` per request:
   a fresh ruling that replaces the first, better or worse.
3. **Applicant** `accept` the offer: the price goes to the licensor, the deposit is locked, a **permit** is issued for
   exactly one public page, `use_url`.
4. **Anyone** `audit(permit)`: validators fetch the page and report. Verdicts:

   | Verdict | Meaning | Effect |
   |---|---|---|
   | `WITHIN` | the page uses the work inside what was bought | none |
   | `ABSENT` | the page does not use the work (or is gone: 404/410) | none; lifts a flag |
   | `UNCLEAR` | the reading proves nothing (e.g. the quoted sentence is not on the page) | none |
   | `DARK` | the page could not be read | none; never lifts a flag |
   | `OVER_TIER` | the use needs a dearer tier (a quoted sentence proves it) | **flag** |
   | `OUTSIDE` | a banned use, or no tier sells it (quoted) | **flag** |
   | `NO_CREDIT` | the licence's credit line is not on the page (checked by code) | **flag** |
   | `TAMPERED` | the page talks to the auditing model | **flag** |

5. **A flag** starts a cure window (`cure_secs`, set by the licensor). Only the **holder** may recheck, at most three
   times per flag. A clean reading lifts it (one *cure*; two are allowed per permit, the third violation forfeits at
   once). For `OVER_TIER` the holder can `true_up`: pay the price difference plus a 50% surcharge and raise the deposit
   to the new tier's. Otherwise, after the window, anyone calls `settle` and the deposit is forfeited.
6. After the term, `release` returns the deposit.

### Money

| Event | Flow |
|---|---|
| ruling | one **filing fee**, applicant → licensor |
| appeal | the same fee, charged **only if the outcome does not improve** |
| `accept` | price → licensor; deposit locked in the permit |
| clean audit by a stranger | a **stake** (the filing fee, at least 0.001 GEN) → the holder: audits are not free lottery tickets |
| `true_up` | difference → licensor; 50% surcharge → whoever found the breach (licensor if the holder found it) |
| forfeit | 20% → whoever found it (licensor if the holder did), 80% → licensor |
| `release` | deposit → holder |

**Credit ledger.** Only `deposit_credit` is payable, and it **never reverts**; every other method is non-payable and moves
internal credit. On Studionet a reverted payable call can strand the attached GEN outside the books, so the design keeps
the one payable door incapable of failing. `withdraw_credit` pays out everything via an external message (delivered when
the transaction is finalized). `solvency()` proves `total_in == total_out + credits + locked deposits`.

## Consensus design (what validators compare)

Everything that moves money must be identical across validators; everything else is informational.

- **Ruling**: outcome, tier *and the recorded rule* must match exactly. The recorded rule is the lowest-numbered banned
  rule the use breaks and every validator works it out for itself, so no validator-compatible result can store a
  different one. The free-text reason is never compared and never used by later logic.
- **Audit**: verdict *and* tier must match exactly. A quote stored by the leader must be a **whole sentence or line of
  the validator's own copy of the page**: it starts where a sentence starts, ends where it ends, and stays inside one
  block (paragraph, heading, list item, table cell). A fragment is refused even when it is on the page, because cut in the
  wrong place it can say the opposite ("use the photograph in advertising" out of "We do not use the photograph in
  advertising"). A violation without such a quote degrades to `UNCLEAR`.
- **Charter review**: only the `sound` boolean is compared.
- **A failing leader is never accepted.** A model reply that is not the expected JSON raises, the validators disagree and
  another leader is tried; if nobody agrees the transaction is `UNDETERMINED` and **nothing changes**.
- Replies are parsed strictly (`covers` must be a list, flags must be booleans); numbers outside `1..n` are dropped.

### Built-in resistance to gaming

| Attack | Defence |
|---|---|
| Buy the cheap tier, use the dear one | the audit classifies the *actual page* with the same rubric; `true_up` costs more than buying right |
| Draw audits/rechecks until a model errs in your favour | only the holder rechecks a flagged permit, 3 times; strangers pay a stake for every clean audit; 60 s between audits |
| Prompt injection in a use description, argument, licence text or page | text is JSON-encoded as data; a narrow tripwire refuses obvious injection at input and marks a page `TAMPERED`; and the two model-judged violations (`OVER_TIER`, `OUTSIDE`) **cannot exist without a quote verified on the page** (`NO_CREDIT` and `TAMPERED` are plain-code checks of the page text) |
| Bury the use below the fold of a long page | pages up to 24,000 characters are read whole; longer ones at both ends and around every mention of the title and credit line |
| Hide it in scripts, styles, comments or hidden elements | only visible text counts: scripts, styles, comments and elements hidden on the element itself (`hidden`, inline `display:none` / `visibility:hidden`, nested elements included) are dropped. A linear-time extractor: a hostile page cannot make it quadratic. Style sheets are not evaluated |
| Typographic mismatch of a quote | quotes are compared after normalizing curly quotes, dashes, joiners and whitespace |
| A quote that drops the negation of its sentence | a quote must be a whole sentence or line (see above); validators check it against their own copy |
| Put the credit line inside a longer word or in a hidden element | the credit line is matched as a whole (`Photo by Ali` is not found in `Photo by Alice`) in text a visitor can see |
| A trap licence (a tier that sells what a ban forbids) | the AI charter review refuses to open it; the same ban also makes that use `FORBIDDEN` at ruling time |
| Take the page down to dodge | a deleted page (404/410) lifts a flag but counts as a cure; a permit has two cures, then the next violation forfeits at once |
| Make the page unreadable | `DARK` never lifts a flag and never flags; `settle` needs no model |
| Fake your use page onto someone else | a permit can only be audited on the page its holder declared |

## Interface

**Write methods**

| Method | Who | Notes |
|---|---|---|
| `deposit_credit()` *payable* | anyone | never reverts |
| `withdraw_credit()` | anyone | pays the whole credit |
| `create_work(title, description, credit_line, filing_fee, term_secs, cure_secs)` | licensor | `credit_line` `""` for none |
| `add_tier(work_id, name, scope, price, deposit)` | licensor | draft only, max 4, deposit ≥ 0.001 GEN |
| `add_ban(work_id, rule)` | licensor | draft only, max 5 |
| `open_work(work_id)` | licensor | **AI charter review**; returns `OPEN` or `DRAFT` |
| `retire_work(work_id)` | licensor | no new rulings/permits; sold permits keep being enforced |
| `request_clearance(work_id, use, use_url)` | applicant | **AI ruling**; public http(s) page |
| `appeal(request_id, argument)` | applicant | **AI ruling**, once |
| `accept(request_id)` | applicant | buys the offer, issues the permit |
| `audit(permit_id)` | anyone / holder if flagged | **AI audit** |
| `true_up(permit_id)` | holder | `OVER_TIER` flag, inside the cure time |
| `settle(permit_id)` | anyone | after the cure time; no model |
| `release(permit_id)` | anyone | after the term; no model |

**Views** (JSON strings): `get_work`, `get_request`, `get_permit`, `list_works(offset, limit)`,
`works_of(addr, offset, limit)`, `requests_of`, `permits_of` (newest first, 20 per page), `credit_of(addr)`, `stats()`,
`solvency()`.

Bounds: title 3–80, description 20–400, tier scope 12–300, ban 8–200, use 20–500, argument 10–400 characters; term 2 min –
366 days; cure 3 min – 30 days; offers live 3 days. Full ABI: [`abi/clearance.abi.json`](abi/clearance.abi.json).

## Quick start

```bash
./run.sh setup      # once: virtualenv, pinned toolchain, downloads the exact SDK Studionet runs
./run.sh all        # release gate + every offline test + a full rehearsal of the live script
./run.sh keys       # throw-away test accounts -> .env (never committed)
./run.sh deploy     # Studionet -> deployment.json
./run.sh e2e        # the live end-to-end run -> reports/e2e-studionet-<time>.md
```

In a GitHub Codespace `.devcontainer` runs `setup` for you. The contract header is the v0.4 one:

```python
# v0.4.0
# { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }
```

## Live end-to-end run on Studionet

`./run.sh e2e` (options: `--address 0x…` reuse a deployment, `--quick` skip the two long waits, `--page URL`). It funds
four fresh accounts from the faucet, deploys, and walks the whole product against a real public page
(`https://www.iana.org/help/example-domains`, a stable text that *is* the licensed work):

1. credit: deposit, withdraw, and the wallet really receives the GEN after finalization;
2. licence: draft, a deliberately self-contradictory "trap" licence, the real licence through the AI charter review;
3. rulings: private notes, public documentation page, a paid advertisement; an appeal;
4. permits: an honest one (`WITHIN`), one bought for "private notes" but pointed at a public page (`OVER_TIER` →
   `true_up`), a failed recheck;
5. a licence whose credit line is not on the page (`NO_CREDIT`), found once by a watcher and once by the holder, then
   `settle` and the two different payouts;
6. `release` after the term, retirement with an offer still open, final withdrawals, final solvency.

The report keeps two things apart on purpose:

- **checks**: rules of the contract (money, state, permissions, exact refusal reasons). They must hold **whatever the
  models answer**. Any failed check exits non-zero.
- **readings**: what the models answered next to what a sensible reader would answer. Reported, never fatal, because
  models may legitimately differ.

The runner follows the Studio v0.123 rules: every deploy/write carries estimated fees (`estimate_transaction_fees`, or
`…_for_write` for calls that emit messages, with the plain estimate as fallback); a call counts only when the validators
**accepted it and the execution returned**; a reverted call is distinguished from a failed agreement (which changes
nothing and is retried); RPC calls are spaced (`MIN_RPC_GAP_SECONDS`, default 1.6 s), retried on 429/502/503/504, and a
signed transaction is never re-sent after an ambiguous failure. Expect roughly 30 minutes with `--quick` and about an hour
for the full run, dominated by the AI transactions and the two waits (these are estimates, not measurements).

Commit the report afterwards: `git add reports && git commit -m "e2e report"`.

## Verification status

Everything below was run against the **real GenVM v0.4 SDK (runner `v0.6.0-rc16`)** in direct mode, and the live script's
transport against the real `genlayer-py 0.19.0` signatures.

| Layer | What it does | Result |
|---|---|---|
| Release gate (`check.py`) | `genvm-lint` + load in the exact SDK + ABI generation | passes |
| Unit/behaviour tests | 262 tests: every method, refusal reason, money flow, and "a refused call changes nothing"; 44 are new in 1.1.0 (`tests/test_fidelity.py`: whole-sentence quotes, credit line, hidden elements, the recorded rule, normalization) | pass |
| Consensus tests | validators vs. forged leaders: wrong tier, wrong verdict, invented or fragmentary quote, another recorded rule, failed leader, calldata round-trip | pass |
| Fuzz (`./run.sh fuzz`) | random walks (any actor, call, time, model answer incl. broken ones); after every step the books balance, no illegal state move, refused calls change nothing | 1.1.0: 25 walks of 260 calls, no violation (the 150-walk run, ~39,000 calls, was on 1.0.0) |
| Mutation testing (`./run.sh mutate`) | 55 deliberately planted bugs, one at a time; each must make the suite fail | 1.1.0: the 13 mutants around the changed code (page extraction, quotes, credit line, recorded rule, verdict) are 13 of 13 caught; the other 42 were last run on 1.0.0 (48 of 48 then). Run `./run.sh mutate` for all |
| Live run on Studionet | `./run.sh e2e` against the deployed 1.1.0 contract with the real models and the public page https://www.iana.org/help/example-domains (report: `reports/e2e-studionet-20261219-192457.md`) | 117 of 117 checks |
| Live script rehearsal | the same `e2e.py` against an in-process chain running the real contract: sensible model, random models with failing validators (10 + 25 seeds), 16 planted contract bugs the script must notice | 117 of 117 checks; every planted bug detected |
| Adapter tests | fake JSON-RPC node, synthetic receipts, real client signatures | pass |

**Not yet done: the run on the real Studionet.** The environment this was built in cannot reach `studio.genlayer.com`.
Run `./run.sh e2e` and commit the report; if a *reading* differs from the sensible one that is model behaviour to look
at, a failed *check* is a bug worth a report.

## Review against known rejection patterns (version 1.1.0)

Reviews of other Intelligent Contracts were rejected for validator-compatible results that differ in what is stored or
paid. This table is my own reading of this contract against each pattern, not a steward's verdict.

| Pattern | Here |
|---|---|
| A stored fragment omits a negation and a later step trusts it (*hearsay*) | The only stored model text is display evidence: the quote, the note and the ruling reason. No later call reads them: `true_up`, `settle`, `release` and every recheck use the flag, the tier and a fresh reading of the page. Since 1.1.0 a quote must also be a whole sentence or line, so the evidence cannot drop a negation either |
| Normalization changes meaning, equal-looking forms are merged (*unison*) | The compared form only maps typographic quotes and dashes, drops zero-width joiners and lowercases; it keeps `-`, `<`, `>`, digits and every letter. It is used to detect duplicate tiers and bans and to match quotes and the credit line; it is never stored. No model answer is a number that moves money |
| A tolerance in validation, a raw value in the payout (*touchstone*) | No tolerance anywhere: outcome, tier, verdict and the recorded rule are compared exactly, and every transfer is computed from them |
| A declared value instead of the real one; content that goes offline (*gadfly*) | Lengths are measured on the cleaned text that is stored. The page is not pinned on purpose (a permit is a promise about a live page); a page that disappears is `ABSENT` (counts as a cure, two at most) or `DARK` (never flags, never cures), and the deposit then only follows a flag that a reading with a quote produced |
| A stored label that validation does not bind (*redline*) | The recorded ban was only checked to be one the validator also found broken. Since 1.1.0 it is the lowest broken rule and must match exactly |
| Validators approve conflicting results (*backstop*) | A failing leader is never accepted, and everything that decides a state or a transfer is compared exactly |

What this does not cover: a page that serves different text to different fetches can keep validators from agreeing, in
which case nothing changes and the audit can be retried; and a licensor who audits a permit again and again pays the
stake each time but wins most of a forfeited deposit if a flag ever sticks. A stake that grows with the deposit would
close that; it is not part of 1.1.0.

## Studio v0.123 / GenVM v0.4 notes

- Header `# v0.4.0` and the `py-genlayer:kzybg95x…` runner; `gl.vm.run_nondet(leader_fn, validator_fn)`; no `__receive__`,
  no decorators on dunders; the contract is a `gl.contract.Contract`.
- `genvm-lint validate/schema` cannot unpack the v0.4 `.zip` runners. `scripts/check.py` runs `lint`, then loads the
  contract in the exact SDK and generates the ABI with the SDK's own schema generator.
- Time is `datetime.now(timezone.utc)` (deterministic in a transaction); the nondeterministic blocks never read storage or
  the clock: everything they need is copied into plain values first.
- Direct-mode quirks handled in the tests: `mock_llm` replies must be **JSON text** (double-encoded) because the v0.4 SDK
  parses `response_format="json"` itself; storage is not rolled back on a revert (so contract methods check everything
  *before* writing, and tests assert it); external transfers are captured through the gl-call hook; `gltest` empties
  `artifacts/`, so the ABI lives in `abi/`.

## Limitations (read before relying on it)

- **Text only.** The auditor reads the page's text. A use that is only visible in an image, with no caption, credit or
  quoted text, is not seen. Works whose use shows up in text (articles, captions, code, data, quoted passages) fit best.
- **One declared page per permit.** A permit covers use on that page only; use elsewhere is simply not licensed. Declare a
  page you control: third-party comments on it can trigger a flag (the holder can remove them and recheck).
- **Dynamic pages and blocked validators.** A page that changes between two fetches can make validators disagree (then
  nothing happens); a page that blocks validators reads as `DARK` and cannot be audited.
- **Model variance.** Borderline wording can flip a ruling. Write precise tiers; the charter review and the appeal exist for
  this. When validators cannot agree the transaction is undetermined and can simply be retried.
- **The injection tripwire is narrow on purpose** (ordinary licence wording must not trip it). It is not the defence; the
  whole-sentence-on-the-page requirement is.
- **Hidden text is judged on the element only.** `hidden` and inline `display:none` / `visibility:hidden` are caught;
  hiding through a style sheet or a script is not, because the auditor does not render the page's CSS.
- **Long sentences cannot be quoted.** A quote is at most 300 characters; a sentence longer than that proves nothing, and
  a violation that only that sentence shows reads as `UNCLEAR`.
- **Terms are immutable.** To change a licence, retire it and open a new one.
- **Not legal enforcement.** The permit is an on-chain record and the deposit is the only enforcement.
- Testnet code: unaudited, no real value.

## Deployment and frontend

The multi-page site in [`frontend/`](frontend/) (registry, licensor and applicant desks, permits, credit, solvency
ledger, documentation, EIP-6963 wallet connect with a switch-to-Studionet prompt, video walkthrough) talks to the
contract at the address in `frontend/src/config.js`: `cd frontend && npm install && npm run dev`.

**Deployment.** Version 1.1.0 is deployed on Studionet at
[`0x399cbe15e18365927fd1E49C5A1d6dBcA89506F1`](https://explorer-studio.genlayer.com/address/0x399cbe15e18365927fd1E49C5A1d6dBcA89506F1)
(chain id 61999) and the live end-to-end run in `reports/` was made against it. To deploy another copy run `./run.sh deploy`,
which records the address in `deployment.json`, and put it in `frontend/src/config.js` (`CONTRACT_ADDRESS`).

## Layout

```
contracts/clearance.py      the intelligent contract
abi/clearance.abi.json      generated by scripts/check.py
scripts/check.py            release gate        scripts/mutate.py   mutation testing
scripts/chain.py            Studionet adapter   scripts/e2e.py      live end-to-end run
scripts/deploy.py           deployment          scripts/keys.py     test accounts
tests/                      offline suite; tests/simchain.py is the in-process chain used to rehearse e2e.py
frontend/                   the multi-page site (React, EIP-6963 wallet), docs and walkthrough video
reports/                    committed live-run reports
run.sh                      one entry point for all of the above
```
