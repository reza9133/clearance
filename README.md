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

- **Ruling**: outcome *and* tier must match exactly; the rule the leader cites must be one the validator also found
  broken. The free-text reason is never compared and never used by later logic.
- **Audit**: verdict *and* tier must match exactly. A quote stored by the leader must appear in the **validator's own copy
  of the page**, so a leader cannot invent evidence. A violation without a verifiable quote degrades to `UNCLEAR`.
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
| Hide it in scripts, styles or comments | only visible text counts (a linear-time extractor: a hostile page cannot make it quadratic) |
| Typographic mismatch of a quote | quotes are compared after normalizing curly quotes, dashes, joiners and whitespace |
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
| Unit/behaviour tests | 218 tests: every method, refusal reason, money flow, and "a refused call changes nothing" | pass |
| Consensus tests | validators vs. forged leaders: wrong tier, wrong verdict, invented quote, failed leader, calldata round-trip | pass |
| Fuzz (`./run.sh fuzz`) | random walks (any actor, call, time, model answer incl. broken ones); after every step the books balance, no illegal state move, refused calls change nothing | 150 walks, ~39,000 calls, no violation |
| Mutation testing (`./run.sh mutate`) | 48 deliberately planted bugs, one at a time; each must make the suite fail | 48 of 48 caught |
| Live script rehearsal | the same `e2e.py` against an in-process chain running the real contract: sensible model, random models with failing validators (10 + 25 seeds), 16 planted contract bugs the script must notice | 117 of 117 checks; every planted bug detected |
| Adapter tests | fake JSON-RPC node, synthetic receipts, real client signatures | pass |

**Not yet done: the run on the real Studionet.** The environment this was built in cannot reach `studio.genlayer.com`.
Run `./run.sh e2e` and commit the report; if a *reading* differs from the sensible one that is model behaviour to look
at, a failed *check* is a bug worth a report.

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
  quote-on-the-page requirement is.
- **Terms are immutable.** To change a licence, retire it and open a new one.
- **Not legal enforcement.** The permit is an on-chain record and the deposit is the only enforcement.
- Testnet code: unaudited, no real value.

## Layout

```
contracts/clearance.py      the intelligent contract
abi/clearance.abi.json      generated by scripts/check.py
scripts/check.py            release gate        scripts/mutate.py   mutation testing
scripts/chain.py            Studionet adapter   scripts/e2e.py      live end-to-end run
scripts/deploy.py           deployment          scripts/keys.py     test accounts
tests/                      offline suite; tests/simchain.py is the in-process chain used to rehearse e2e.py
reports/                    committed live-run reports
run.sh                      one entry point for all of the above
```
