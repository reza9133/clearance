import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { reads, write } from "../lib/api.js";
import { useWallet } from "../lib/wallet.jsx";
import { useTx } from "../components/Tx.jsx";
import { Btn, Count, Empty, ErrorNote, Field, Note, SectionHead, Stamp, useQuery } from "../components/ui.jsx";
import { NeedWallet } from "../components/WalletUI.jsx";
import { WorkStamp } from "../components/bits.jsx";
import { Loading } from "../components/Spinner.jsx";
import { LIMITS } from "../config.js";
import { duration, gen, pad, toWei } from "../lib/format.js";

const UNITS = [["minutes", 60], ["hours", 3600], ["days", 86400]];

function DurationInput({ label, hint, value, onChange, range, help }) {
  const [n, setN] = useState(value.n);
  const [u, setU] = useState(value.u);
  const secs = Number(n) * u;
  useEffect(() => { onChange({ n, u, secs }); }, [n, u]);
  const bad = !(secs >= range[0] && secs <= range[1]) || !Number.isFinite(secs);
  return (
    <Field label={label} hint={hint} help={help} error={bad ? `Must be between ${duration(range[0])} and ${duration(range[1])}.` : ""}>
      <div className="inline" style={{ gridTemplateColumns: "1fr 130px" }}>
        <input type="number" min="1" step="1" value={n} onChange={(e) => setN(e.target.value)} className={bad ? "bad" : ""} />
        <select value={u} onChange={(e) => setU(Number(e.target.value))}>{UNITS.map(([l, s]) => <option key={l} value={s}>{l}</option>)}</select>
      </div>
    </Field>
  );
}

export default function Licensor() {
  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>Licensor desk</h1>
      <p className="lede">Write the terms once, in plain language. A model reviews them, and if they hold together the licence opens, permanently.</p>
      <NeedWallet why="to manage your licences"><LicensorBody /></NeedWallet>
    </>
  );
}

function LicensorBody() {
  const w = useWallet();
  const mine = useQuery(() => reads.worksOf(w.address, 0, 20, { fresh: true }), [w.address]);
  const [sel, setSel] = useState(null);
  const works = mine.data || [];
  const current = works.find((x) => x.id === sel) || null;
  const step = !current ? 1 : current.status === "DRAFT" ? (current.tiers.length ? 3 : 2) : 4;
  if (mine.loading && !mine.data) return <Loading text="Opening your files…" />;
  if (mine.error) return <ErrorNote error={mine.error} retry={mine.reload} />;
  return (
    <>
      <div className="progress-steps" aria-label="Steps">
        {[["1", "Draft the licence"], ["2", "Add tiers and bans"], ["3", "Open for review"], ["4", "Live in the registry"]].map(([n, t], i) => (
          <div key={n} className={step === i + 1 ? "on" : step > i + 1 ? "done" : ""}><b>{n}</b>{t}</div>
        ))}
      </div>
          <div className="split">
            <div className="stack">
              {current ? <Editor key={current.id} work={current} reload={async () => { await mine.reload(); }} back={() => setSel(null)} /> : <NewWork onCreated={async () => { const rows = await reads.worksOf(w.address, 0, 20, { fresh: true }); mine.reload(); if (rows[0]) setSel(rows[0].id); }} />}
            </div>
            <div>
              <h4>Your licences</h4>
              {!works.length && <p className="muted small">You have not filed a licence yet.</p>}
              <div className="stack">
                {works.map((x) => (
                  <button key={x.id} onClick={() => setSel(x.id)} className="sheet plain" style={{ width: "100%", textAlign: "left", cursor: "pointer", padding: "14px 16px", borderColor: sel === x.id ? "var(--cobalt)" : undefined }}>
                    <div className="spread"><b>No. {pad(x.id)}</b><WorkStamp status={x.status} /></div>
                    <div style={{ fontFamily: "var(--display)", fontSize: 19, margin: "4px 0" }}>{x.title}</div>
                    <span className="small muted">{x.tiers.length} tier{x.tiers.length === 1 ? "" : "s"} · {x.bans.length} ban{x.bans.length === 1 ? "" : "s"}</span>
                  </button>
                ))}
              </div>
              {current && <div style={{ marginTop: 14 }}><Btn size="sm" variant="ghost" onClick={() => setSel(null)}>+ New licence</Btn></div>}
            </div>
          </div>
    </>
  );
}

function NewWork({ onCreated }) {
  const w = useWallet();
  const tx = useTx();
  const [f, setF] = useState({ title: "", description: "", credit: "", fee: "0.002" });
  const [term, setTerm] = useState({ n: 30, u: 86400, secs: 30 * 86400 });
  const [cure, setCure] = useState({ n: 2, u: 86400, secs: 2 * 86400 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const inr = (v, r) => v.trim().length >= r[0] && v.trim().length <= r[1];
  let feeWei = null;
  try { feeWei = toWei(f.fee); } catch { /* shown below */ }
  const creditOk = !f.credit.trim() || inr(f.credit, LIMITS.credit);
  const ok = inr(f.title, LIMITS.title) && inr(f.description, LIMITS.description) && creditOk && feeWei != null && term.secs >= LIMITS.minTerm && term.secs <= LIMITS.maxTerm && cure.secs >= LIMITS.minCure && cure.secs <= LIMITS.maxCure;
  const go = () =>
    tx.run(
      { title: "Filing your licence", intro: "A draft is recorded. You add tiers next.", okText: "Draft filed. Add tiers and banned uses next.", onClose: (r) => r?.status === "ok" && onCreated() },
      (onPhase) => write(w, "create_work", [f.title.trim(), f.description.trim(), f.credit.trim(), feeWei, Math.round(term.secs), Math.round(cure.secs)], { onPhase }),
    );
  return (
    <div className="sheet">
      <h3>1 · Draft the licence</h3>
      <Field label="Title" hint={<Count value={f.title} range={LIMITS.title} />}><input type="text" value={f.title} maxLength={LIMITS.title[1]} onChange={set("title")} placeholder="Harbour Light photograph series" /></Field>
      <Field label="Description" hint={<Count value={f.description} range={LIMITS.description} />} help="What the work is. Validators read this together with the tiers.">
        <textarea value={f.description} maxLength={LIMITS.description[1]} onChange={set("description")} placeholder="Forty documentary photographs of the northern harbour, shot over one winter." />
      </Field>
      <Field label="Credit line" hint="optional" help="If set, it must appear on every page that uses the work. A page without it is flagged NO_CREDIT." error={!creditOk ? "A credit line is 3–80 characters, or leave it empty." : ""}>
        <input type="text" value={f.credit} maxLength={LIMITS.credit[1]} onChange={set("credit")} placeholder="Photo: Your Name / Harbour Light" />
      </Field>
      <div className="two">
        <Field label="Filing fee per ruling" help="Paid to you each time someone asks for a ruling." error={feeWei == null ? "Enter a decimal amount such as 0.002" : ""}>
          <div className="unit-in"><input type="text" inputMode="decimal" value={f.fee} onChange={set("fee")} /><span className="u">GEN</span></div>
        </Field>
        <div />
      </div>
      <div className="two">
        <DurationInput label="Permit term" value={term} onChange={setTerm} range={[LIMITS.minTerm, LIMITS.maxTerm]} help="How long a permit lasts." />
        <DurationInput label="Cure window" value={cure} onChange={setCure} range={[LIMITS.minCure, LIMITS.maxCure]} help="Time a holder has to repair a flagged page." />
      </div>
      <div className="actions"><Btn disabled={!ok} onClick={go}>File the draft</Btn></div>
    </div>
  );
}

function Editor({ work, reload, back }) {
  const w = useWallet();
  const tx = useTx();
  const draft = work.status === "DRAFT";
  const [t, setT] = useState({ name: "", scope: "", price: "0.05", deposit: "0.1" });
  const [ban, setBan] = useState("");
  let price = null, dep = null;
  try { price = toWei(t.price); } catch { /* */ }
  try { dep = toWei(t.deposit); } catch { /* */ }
  const tierOk = t.name.trim().length >= LIMITS.tierName[0] && t.name.trim().length <= LIMITS.tierName[1] && t.scope.trim().length >= LIMITS.scope[0] && t.scope.trim().length <= LIMITS.scope[1] && price != null && dep != null && dep >= LIMITS.minDepositWei;
  const banOk = ban.trim().length >= LIMITS.ban[0] && ban.trim().length <= LIMITS.ban[1];
  const done = (msg) => ({ onClose: () => reload(), okText: msg });

  const addTier = () => tx.run({ title: "Adding a tier", intro: "Plain code stores the tier. No model is involved yet.", ...done("Tier added.") }, (onPhase) => write(w, "add_tier", [Number(work.id), t.name.trim(), t.scope.trim(), price, dep], { onPhase })).then((r) => r.status === "ok" && setT({ ...t, name: "", scope: "" }));
  const addBan = () => tx.run({ title: "Adding a banned use", intro: "Plain code stores the rule.", ...done("Banned use added.") }, (onPhase) => write(w, "add_ban", [Number(work.id), ban.trim()], { onPhase })).then((r) => r.status === "ok" && setBan(""));
  const open = () => tx.run({ title: "Reviewing the licence", intro: "Validators check that the terms hold together and cannot sell what they ban.", ai: true, ...done("Review finished. If the licence is still a draft, the problem is shown below.") }, (onPhase) => write(w, "open_work", [Number(work.id)], { onPhase }));
  const retire = () => tx.run({ title: "Retiring the licence", intro: "No new rulings or permits.", ...done("Licence retired.") }, (onPhase) => write(w, "retire_work", [Number(work.id)], { onPhase }));

  return (
    <div className="stack">
      <div className="sheet">
        <div className="spread"><h3 style={{ margin: 0 }}>No. {pad(work.id)} · {work.title}</h3><WorkStamp status={work.status} /></div>
        <p className="muted" style={{ marginTop: 8 }}>{work.description}</p>
        {work.review && draft && <Note tone="warn"><b>Review problem.</b> {work.review} Adjust the terms — a tier that sells a banned use — and open again. Terms in a draft can still be added to.</Note>}
        {!draft && <Note tone="ok">This licence is {work.status === "OPEN" ? "live" : "retired"}. Its terms are final. <Link to={`/work/${work.id}`}>View the public page.</Link></Note>}
      </div>

      <div className="sheet">
        <h3>2 · Tiers <span className="muted small">({work.tiers.length}/{LIMITS.maxTiers})</span></h3>
        {work.tiers.length > 0 && (
          <div className="tbl-scroll" style={{ marginBottom: 14 }}>
            <table className="tbl"><thead><tr><th>Tier</th><th>Covers</th><th className="num">Price</th><th className="num">Deposit</th></tr></thead>
              <tbody>{work.tiers.map((x) => <tr key={x.n}><td className="k">{x.n}. {x.name}</td><td>{x.scope}</td><td className="num">{gen(x.price)} GEN</td><td className="num">{gen(x.deposit)} GEN</td></tr>)}</tbody></table>
          </div>
        )}
        {draft && work.tiers.length < LIMITS.maxTiers && (
          <>
            <Field label="Tier name" hint={<Count value={t.name} range={LIMITS.tierName} />}><input type="text" value={t.name} maxLength={LIMITS.tierName[1]} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="Editorial and documentation" /></Field>
            <Field label="What it covers" hint={<Count value={t.scope} range={LIMITS.scope} />} help="State what is allowed under this tier. Rulings pick the cheapest tier that covers the whole use.">
              <textarea style={{ minHeight: 80 }} value={t.scope} maxLength={LIMITS.scope[1]} onChange={(e) => setT({ ...t, scope: e.target.value })} placeholder="Articles, blogs and documentation that show the work with its credit line." />
            </Field>
            <div className="two">
              <Field label="Price" error={price == null ? "Decimal amount" : ""}><div className="unit-in"><input type="text" inputMode="decimal" value={t.price} onChange={(e) => setT({ ...t, price: e.target.value })} /><span className="u">GEN</span></div></Field>
              <Field label="Deposit locked" help="At least 0.001 GEN. Forfeited if a violation is not cured." error={dep != null && dep < LIMITS.minDepositWei ? "Minimum deposit is 0.001 GEN" : dep == null ? "Decimal amount" : ""}><div className="unit-in"><input type="text" inputMode="decimal" value={t.deposit} onChange={(e) => setT({ ...t, deposit: e.target.value })} /><span className="u">GEN</span></div></Field>
            </div>
            <Btn variant="ghost" disabled={!tierOk} onClick={addTier}>Add tier</Btn>
          </>
        )}
      </div>

      <div className="sheet">
        <h3>Banned uses <span className="muted small">({work.bans.length}/{LIMITS.maxBans})</span></h3>
        {work.bans.length > 0 && <ul className="ban-list" style={{ marginBottom: 14 }}>{work.bans.map((b, i) => <li key={i}>{b}</li>)}</ul>}
        {draft && work.bans.length < LIMITS.maxBans && (
          <>
            <Field label="Rule" hint={<Count value={ban} range={LIMITS.ban} />}><input type="text" value={ban} maxLength={LIMITS.ban[1]} onChange={(e) => setBan(e.target.value)} placeholder="Training machine-learning models on the work." /></Field>
            <Btn variant="ghost" disabled={!banOk} onClick={addBan}>Add banned use</Btn>
          </>
        )}
        {!draft && !work.bans.length && <p className="muted small">No banned uses.</p>}
      </div>

      {draft && (
        <div className="sheet">
          <h3>3 · Open for review</h3>
          <p className="muted">Validators read the licence once. It opens if every tier can be applied and none sells what a ban forbids. After that the terms are fixed forever.</p>
          <Btn disabled={!work.tiers.length} onClick={open}>Open the licence</Btn>
          {!work.tiers.length && <span className="small muted"> Add at least one tier first.</span>}
        </div>
      )}
      <div className="actions"><Btn variant="ghost" size="sm" onClick={back}>← All licences</Btn>{work.status === "OPEN" && <Btn variant="ghost" size="sm" onClick={retire}>Retire licence</Btn>}</div>
    </div>
  );
}
