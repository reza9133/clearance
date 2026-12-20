/*
 * Demo adapter: an in-memory model of the Clearance contract used only when the site is opened with ?demo=1
 * (it is what the walkthrough video was recorded against). It follows the contract's rules and error texts,
 * but the "models" are simple keyword rules and nothing leaves the browser.
 */
const E = (n) => BigInt(Math.round(n * 1e6)) * 10n ** 12n;
const L1 = "0x7a2b4c9d1e3f5a6b8c0d2e4f6a8b0c1d2e3f4a5b";
const L2 = "0x3c5e7a9b1d2f4a6c8e0b1d3f5a7c9e1b3d5f7a9c";
const T0 = Math.floor(Date.now() / 1000);

const S = {
  works: [], requests: [], permits: [], credits: {}, totalIn: 0n, totalOut: 0n, locked: 0n,
  nAudits: 3, nFlags: 1, nCures: 1, nForfeits: 0, last: {},
};
const low = (a) => String(a).toLowerCase();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UE = (m) => Object.assign(new Error(m), { user: true });

function addWork(w) {
  S.works.push({ review: "", created: T0 - 86400 * 9, status: "OPEN", ...w });
}
addWork({
  licensor: L1, title: "Harbour Light photograph series",
  description: "Forty documentary photographs of the northern harbour, shot over one winter. Licensed per use, by the page.",
  credit_line: "Photo: Marta Ilves / Harbour Light", filing_fee: E(0.002), term_secs: 30 * 86400, cure_secs: 2 * 86400,
  tiers: [
    { name: "Private notes", scope: "Private notes, personal study and unpublished mood boards that are never shown to the public.", price: E(0.01), deposit: E(0.05) },
    { name: "Editorial and documentation", scope: "Editorial articles, documentation sites, blogs and educational pages that show the photograph with its credit line.", price: E(0.08), deposit: E(0.2) },
    { name: "Advertising", scope: "Paid advertising, promotional campaigns, sponsored posts and product marketing.", price: E(0.4), deposit: E(1) },
  ],
  bans: ["Use in political campaigns or party material.", "Training machine-learning models on the photographs."],
});
addWork({
  licensor: L2, title: "Open Atlas icon set",
  description: "A set of 600 line icons for interfaces and diagrams, drawn on a 24 pixel grid.",
  credit_line: "", filing_fee: E(0.001), term_secs: 90 * 86400, cure_secs: 86400,
  tiers: [
    { name: "Personal projects", scope: "Personal projects, hobby sites and student work with no revenue.", price: E(0), deposit: E(0.01) },
    { name: "Commercial products", scope: "Commercial software, paid apps, client websites and product interfaces.", price: E(0.05), deposit: E(0.1) },
  ],
  bans: ["Reselling the icons as a standalone icon pack."],
});
addWork({
  licensor: L1, title: "Lecture recordings, spring term",
  description: "Twelve recorded university lectures on maritime law, with transcripts.",
  credit_line: "Recording: Faculty of Law", filing_fee: E(0.003), term_secs: 14 * 86400, cure_secs: 3 * 86400, status: "RETIRED",
  tiers: [{ name: "Study use", scope: "Study groups and course pages behind a university login.", price: E(0.02), deposit: E(0.05) }],
  bans: ["Commercial course resale."],
});

const wordsOf = (t) => new Set(String(t).toLowerCase().match(/[a-z]{5,}/g) || []);
const overlap = (a, b) => { const B = wordsOf(b); let n = 0; for (const w of wordsOf(a)) if (B.has(w)) n++; return n; };
const clean = (t) => String(t).replace(/\s+/g, " ").trim();
const between = (v, [lo, hi], label) => {
  const t = clean(v);
  if (t.length < lo || t.length > hi) throw UE(`${label} must be ${lo}–${hi} characters`);
  return t;
};
const credit = (a) => S.credits[low(a)] || 0n;
const addCredit = (a, v) => { S.credits[low(a)] = credit(a) + v; };
const subCredit = (a, v) => { if (credit(a) < v) throw UE("not enough credit: call deposit_credit first"); S.credits[low(a)] = credit(a) - v; };
const pay = (from, to, v) => { subCredit(from, v); addCredit(to, v); };
const owed = () => Object.values(S.credits).reduce((a, b) => a + b, 0n);
const now = () => Math.floor(Date.now() / 1000);
const need = (arr, i, label) => { if (!Number.isInteger(Number(i)) || i < 0 || i >= arr.length) throw UE(`${label} must be between 0 and ${arr.length - 1}`); return arr[i]; };

const wRow = (w, i) => ({
  id: i, ...w, filing_fee: String(w.filing_fee), audit_stake: String(w.filing_fee > 10n ** 15n ? w.filing_fee : 10n ** 15n),
  tiers: w.tiers.map((t, n) => ({ n: n + 1, ...t, price: String(t.price), deposit: String(t.deposit) })),
});
const rRow = (r, i) => ({ id: i, ...r });
const pRow = (p, i) => ({ id: i, url: S.requests[p.request_id].url, ...p, paid: String(p.paid), deposit: String(p.deposit),
  rechecks_left: p.status === "FLAGGED" ? 3 - p.rechecks : 0 });

// a couple of seeded requests/permits so the pages are not empty
S.requests.push({ work_id: 0, applicant: L2, use: "A magazine article about the harbour restoration, showing two photographs with their credit line.", url: "https://example.org/harbour-feature", status: "ACCEPTED", outcome: "TIER", tier: 2, ban: 0, reason: "An editorial article is covered by the editorial tier.", argument: "", appealed: false, created: T0 - 86400 * 4, expires: T0 - 86400, permit_id: 0 });
S.permits.push({ request_id: 0, work_id: 0, holder: L2, tier: 2, paid: E(0.08), deposit: E(0.2), status: "ACTIVE", issued: T0 - 86400 * 4, ends_at: T0 + 26 * 86400, last_audit: T0 - 86400, audits: 3, cures: 1, cure_by: 0, flagger: "0x" + "0".repeat(40), flag: "", owed_tier: 0, rechecks: 0, verdict: "WITHIN", quote: "Photograph of the old crane at dawn. Photo: Marta Ilves / Harbour Light", note: "The page shows the photograph with its credit line inside an article.", request_ok: true });
S.locked = E(0.2);
S.totalIn = E(0.5) + E(0.2); S.credits[low(L1)] = E(0.1) + E(0.08); S.credits[low(L2)] = E(0.32);

export const reads = {
  stats: async () => ({ version: "1.1.0", works: S.works.length, requests: S.requests.length, permits: S.permits.length, audits: S.nAudits, flags: S.nFlags, cures: S.nCures, forfeits: S.nForfeits }),
  solvency: async () => {
    const held = S.permits.reduce((a, p) => a + p.deposit, 0n);
    return { total_in: String(S.totalIn), total_out: String(S.totalOut), owed: String(owed()), locked: String(S.locked), permit_deposits: String(held), balanced: S.totalIn === S.totalOut + owed() + S.locked && held === S.locked };
  },
  listWorks: async (offset = 0, limit = 20) => S.works.map(wRow).reverse().slice(offset, offset + Math.min(limit, 20)),
  getWork: async (id) => wRow(need(S.works, Number(id), "work id"), Number(id)),
  getRequest: async (id) => rRow(need(S.requests, Number(id), "request id"), Number(id)),
  getPermit: async (id) => pRow(need(S.permits, Number(id), "permit id"), Number(id)),
  worksOf: async (who, o = 0, l = 20) => S.works.map(wRow).filter((w) => low(w.licensor) === low(who)).reverse().slice(o, o + Math.min(l, 20)),
  requestsOf: async (who, o = 0, l = 20) => S.requests.map(rRow).filter((r) => low(r.applicant) === low(who)).reverse().slice(o, o + Math.min(l, 20)),
  permitsOf: async (who, o = 0, l = 20) => S.permits.map(pRow).filter((p) => low(p.holder) === low(who)).reverse().slice(o, o + Math.min(l, 20)),
  creditOf: async (who) => credit(who),
  walletBalance: async () => E(12.5) - S.spent,
};
S.spent = 0n;

function rule(work, use) {
  for (let i = 0; i < work.bans.length; i++) if (overlap(use, work.bans[i]) >= 2) return { outcome: "FORBIDDEN", tier: 0, ban: i + 1, reason: `This use matches a banned use: “${work.bans[i]}”` };
  const covering = work.tiers.map((t, i) => ({ i, t, o: overlap(use, t.scope) })).filter((x) => x.o >= 1);
  if (!covering.length) return { outcome: "NONE", tier: 0, ban: 0, reason: "No tier of this licence covers the described use." };
  covering.sort((a, b) => (a.t.price < b.t.price ? -1 : 1));
  return { outcome: "TIER", tier: covering[0].i + 1, ban: 0, reason: `The use falls under “${covering[0].t.name}”; it is the cheapest tier that covers all of it.` };
}

const AI = new Set(["open_work", "request_clearance", "appeal", "audit"]);

export async function write(wallet, fn, args = [], { value = 0n, onPhase = () => {} } = {}) {
  const me = wallet.address;
  onPhase("wallet");
  await sleep(700);
  const hash = "0x" + [...Array(64)].map(() => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
  onPhase("sent", hash);
  await sleep(AI.has(fn) ? 3600 : 1300);
  try {
    handlers[fn](me, args, value);
    onPhase("decided", hash);
    return { status: "ok", detail: "", hash };
  } catch (e) {
    onPhase("decided", hash);
    if (e.user) return { status: "refused", detail: e.message, hash };
    return { status: "error", detail: String(e.message || e), hash };
  }
}

const handlers = {
  deposit_credit(me, _a, value) { if (value > 0n) { S.totalIn += value; addCredit(me, value); S.spent += value; } },
  withdraw_credit(me) { const v = credit(me); if (v <= 0n) throw UE("nothing to withdraw"); S.credits[low(me)] = 0n; S.totalOut += v; S.spent -= v; },
  create_work(me, [title, description, creditLine, fee, term, cure]) {
    title = between(title, [3, 80], "title"); description = between(description, [20, 400], "description");
    creditLine = clean(creditLine) ? between(creditLine, [3, 80], "credit line") : "";
    if (term < 120 || term > 366 * 86400) throw UE("term must be 120–31622400");
    if (cure < 180 || cure > 30 * 86400) throw UE("cure time must be 180–2592000");
    S.works.push({ licensor: me, title, description, credit_line: creditLine, filing_fee: BigInt(fee), term_secs: Number(term), cure_secs: Number(cure), status: "DRAFT", review: "", created: now(), tiers: [], bans: [] });
  },
  add_tier(me, [id, name, scope, price, deposit]) {
    const w = need(S.works, Number(id), "work id");
    if (low(w.licensor) !== low(me)) throw UE("only the licensor can do that");
    if (w.status !== "DRAFT") throw UE("the terms are fixed once the licence is open");
    if (w.tiers.length >= 4) throw UE("a licence holds at most 4 tiers");
    name = between(name, [3, 40], "tier name"); scope = between(scope, [12, 300], "tier scope");
    if (BigInt(deposit) < 10n ** 15n) throw UE("deposit must be at least 0.001 GEN");
    if (w.tiers.some((t) => t.name.toLowerCase() === name.toLowerCase() || t.scope.toLowerCase() === scope.toLowerCase())) throw UE("that tier is already in the licence");
    w.tiers.push({ name, scope, price: BigInt(price), deposit: BigInt(deposit) });
  },
  add_ban(me, [id, ruleText]) {
    const w = need(S.works, Number(id), "work id");
    if (low(w.licensor) !== low(me)) throw UE("only the licensor can do that");
    if (w.status !== "DRAFT") throw UE("the terms are fixed once the licence is open");
    if (w.bans.length >= 5) throw UE("a licence holds at most 5 banned uses");
    ruleText = between(ruleText, [8, 200], "banned use");
    if (w.bans.some((b) => b.toLowerCase() === ruleText.toLowerCase())) throw UE("that banned use is already in the licence");
    w.bans.push(ruleText);
  },
  open_work(me, [id]) {
    const w = need(S.works, Number(id), "work id");
    if (low(w.licensor) !== low(me)) throw UE("only the licensor can do that");
    if (w.status !== "DRAFT") throw UE("the terms are fixed once the licence is open");
    if (!w.tiers.length) throw UE("add at least one tier first");
    for (const t of w.tiers) for (const b of w.bans) if (overlap(t.scope, b) >= 3) { w.review = `Tier “${t.name}” sells a use that the ban “${b.slice(0, 60)}” forbids.`; return; }
    w.status = "OPEN"; w.review = "";
  },
  retire_work(me, [id]) {
    const w = need(S.works, Number(id), "work id");
    if (low(w.licensor) !== low(me)) throw UE("only the licensor can do that");
    if (w.status !== "OPEN") throw UE("only an open licence can be retired");
    w.status = "RETIRED";
  },
  request_clearance(me, [id, use, url]) {
    const w = need(S.works, Number(id), "work id");
    if (w.status !== "OPEN") throw UE("this licence is not open");
    if (low(w.licensor) === low(me)) throw UE("the licensor cannot clear their own work");
    use = between(use, [20, 500], "use");
    if (!/^https?:\/\/[^/\s]+\.[a-z]{2,}(\/\S*)?$/i.test(String(url).trim())) throw UE("the use page must be a public http(s) link");
    subCredit(me, w.filing_fee); addCredit(me, w.filing_fee); // checked first, then paid below
    const res = rule(w, use);
    pay(me, w.licensor, w.filing_fee);
    S.requests.push({ work_id: Number(id), applicant: me, use, url: String(url).trim(), status: res.outcome === "TIER" ? "OFFERED" : "REFUSED", outcome: res.outcome, tier: res.tier, ban: res.ban, reason: res.reason, argument: "", appealed: false, created: now(), expires: now() + 3 * 86400, permit_id: null });
  },
  appeal(me, [id, argument]) {
    const r = need(S.requests, Number(id), "request id");
    if (low(r.applicant) !== low(me)) throw UE("only the applicant can appeal");
    if (!["OFFERED", "REFUSED"].includes(r.status)) throw UE("this ruling can no longer be appealed");
    if (r.appealed) throw UE("a ruling can be appealed once");
    if (now() >= r.expires) throw UE("the ruling has expired");
    const w = S.works[r.work_id];
    argument = between(argument, [10, 400], "argument");
    subCredit(me, w.filing_fee); addCredit(me, w.filing_fee);
    const res = rule(w, `${r.use} ${argument}`);
    const improved = res.outcome === "TIER" && (r.outcome !== "TIER" || w.tiers[res.tier - 1].price < w.tiers[r.tier - 1].price);
    if (!improved) pay(me, w.licensor, w.filing_fee);
    Object.assign(r, { appealed: true, argument, outcome: res.outcome, status: res.outcome === "TIER" ? "OFFERED" : "REFUSED", tier: res.tier, ban: res.ban, reason: res.reason, expires: now() + 3 * 86400 });
  },
  accept(me, [id]) {
    const r = need(S.requests, Number(id), "request id");
    if (low(r.applicant) !== low(me)) throw UE("only the applicant can accept");
    if (r.status !== "OFFERED") throw UE("there is no offer to accept");
    if (now() >= r.expires) throw UE("the offer has expired");
    const w = S.works[r.work_id];
    if (w.status !== "OPEN") throw UE("this licence is not open");
    const t = w.tiers[r.tier - 1];
    if (credit(me) < t.price + t.deposit) throw UE("not enough credit: call deposit_credit first");
    pay(me, w.licensor, t.price); subCredit(me, t.deposit); S.locked += t.deposit;
    S.permits.push({ request_id: Number(id), work_id: r.work_id, holder: me, tier: r.tier, paid: t.price, deposit: t.deposit, status: "ACTIVE", issued: now(), ends_at: now() + w.term_secs, last_audit: 0, audits: 0, cures: 0, cure_by: 0, flagger: "0x" + "0".repeat(40), flag: "", owed_tier: 0, rechecks: 0, verdict: "", quote: "", note: "" });
    r.status = "ACCEPTED"; r.permit_id = S.permits.length - 1;
  },
  audit(me, [id]) {
    const p = need(S.permits, Number(id), "permit id");
    if (!["ACTIVE", "FLAGGED"].includes(p.status)) throw UE("this permit is closed");
    const w = S.works[p.work_id]; const r = S.requests[p.request_id];
    let stake = 0n;
    if (p.status === "ACTIVE") {
      if (now() >= p.ends_at) throw UE("the term is over: call release");
      if (p.audits > 0 && now() < p.last_audit + 60) throw UE("audited too recently: wait a minute");
      if (low(me) !== low(p.holder)) { stake = w.filing_fee > 10n ** 15n ? w.filing_fee : 10n ** 15n; if (credit(me) < stake) throw UE("not enough credit: call deposit_credit first"); }
    } else {
      if (now() >= p.cure_by) throw UE("the cure time is over: call settle");
      if (low(me) !== low(p.holder)) throw UE("only the permit holder can recheck a flagged permit");
      if (p.rechecks >= 3) throw UE("no rechecks left for this flag");
    }
    const u = r.url.toLowerCase();
    let verdict = "WITHIN", tier = 0, quote = "", note = "The page uses the work inside what was bought.";
    if (/promo|advert|\/ad/.test(u)) { verdict = "OVER_TIER"; tier = w.tiers.findIndex((t) => /advert/i.test(t.name + t.scope)) + 1 || w.tiers.length; quote = "Shop the harbour collection — prints now 20% off for our spring sale."; note = "The page uses the work in a promotion, which needs a dearer tier."; }
    else if (/nocredit/.test(u)) { verdict = "NO_CREDIT"; note = "The licence's credit line is not on the page."; }
    else if (/gone|404/.test(u)) { verdict = "ABSENT"; note = "The page is gone."; }
    else if (w.credit_line) quote = `Harbour at dawn. ${w.credit_line}`;
    if (p.status !== "ACTIVE" && /repaired/.test(u)) { verdict = "WITHIN"; }
    p.last_audit = now(); p.audits += 1; p.verdict = verdict; p.quote = quote; p.note = note; S.nAudits += 1;
    const violation = ["OVER_TIER", "OUTSIDE", "NO_CREDIT", "TAMPERED"].includes(verdict);
    if (p.status === "ACTIVE") {
      if (violation) { S.nFlags += 1; p.flagger = me; p.flag = verdict; p.owed_tier = tier; p.rechecks = 0; p.status = "FLAGGED"; p.cure_by = now() + w.cure_secs; }
      else if (verdict === "WITHIN" || verdict === "ABSENT") pay(me, p.holder, stake);
    } else {
      p.rechecks += 1;
      if (verdict === "WITHIN" || verdict === "ABSENT") lift(p);
    }
  },
  true_up(me, [id]) {
    const p = need(S.permits, Number(id), "permit id");
    if (low(p.holder) !== low(me)) throw UE("only the permit holder can do that");
    if (p.status !== "FLAGGED" || p.flag !== "OVER_TIER") throw UE("there is no over-tier flag to true up");
    if (now() >= p.cure_by) throw UE("the cure time is over: call settle");
    const w = S.works[p.work_id]; const t = w.tiers[p.owed_tier - 1];
    const diff = t.price - p.paid; const sur = (diff * 5000n) / 10000n; const extra = t.deposit > p.deposit ? t.deposit - p.deposit : 0n;
    if (credit(me) < diff + sur + extra) throw UE("not enough credit: call deposit_credit first");
    pay(me, w.licensor, diff); pay(me, low(p.flagger) !== low(me) ? p.flagger : w.licensor, sur);
    if (extra) { subCredit(me, extra); S.locked += extra; p.deposit += extra; }
    p.paid = t.price; p.tier = p.owed_tier; lift(p);
  },
  settle(me, [id]) {
    const p = need(S.permits, Number(id), "permit id");
    if (p.status !== "FLAGGED") throw UE("this permit is not flagged");
    if (now() < p.cure_by) throw UE("the cure time is still running");
    const w = S.works[p.work_id]; const d = p.deposit; const bounty = (d * 2000n) / 10000n;
    S.locked -= d; addCredit(low(p.flagger) !== low(p.holder) ? p.flagger : w.licensor, bounty); addCredit(w.licensor, d - bounty);
    p.deposit = 0n; p.status = "FORFEITED"; p.cure_by = 0; S.nForfeits += 1;
  },
  release(me, [id]) {
    const p = need(S.permits, Number(id), "permit id");
    if (p.status !== "ACTIVE") throw UE("only an active permit can be released");
    if (now() < p.ends_at) throw UE("the term has not ended");
    S.locked -= p.deposit; addCredit(p.holder, p.deposit); p.deposit = 0n; p.status = "RELEASED";
  },
};
function lift(p) { p.status = "ACTIVE"; p.cures += 1; p.cure_by = 0; p.flagger = "0x" + "0".repeat(40); p.flag = ""; p.owed_tier = 0; p.rechecks = 0; S.nCures += 1; }
export function invalidate() {}
export const mode = "demo";
