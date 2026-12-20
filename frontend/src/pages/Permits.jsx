import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { reads, write } from "../lib/api.js";
import { useWallet } from "../lib/wallet.jsx";
import { useTx } from "../components/Tx.jsx";
import { Addr, Btn, Empty, ErrorNote, Field, Note, SectionHead, Stamp, useQuery, useTicker } from "../components/ui.jsx";
import { NeedWallet } from "../components/WalletUI.jsx";
import { PermitStamp, VerdictStamp } from "../components/bits.jsx";
import { Loading } from "../components/Spinner.jsx";
import { VERDICTS, ago, dateTime, duration, gen, nowSec, pad, sameAddr, until } from "../lib/format.js";
import { LIMITS } from "../config.js";

async function loadMine(address) {
  const permits = await reads.permitsOf(address, 0, 20, { fresh: true });
  const works = {};
  for (const id of [...new Set(permits.map((p) => p.work_id))]) works[id] = await reads.getWork(id);
  return { permits, works };
}

export default function Permits() {
  const w = useWallet();
  const [sp] = useSearchParams();
  const mine = useQuery(() => loadMine(w.address), [w.address], { enabled: w.connected && w.onNetwork });
  const [lookup, setLookup] = useState(sp.get("id") || "");
  const [target, setTarget] = useState(sp.get("id") || "");
  const one = useQuery(async () => {
    const p = await reads.getPermit(target);
    return { p, work: await reads.getWork(p.work_id) };
  }, [target], { enabled: target !== "" });
  useTicker(1000);
  useEffect(() => { if (sp.get("id")) { setLookup(sp.get("id")); setTarget(sp.get("id")); } }, [sp]);
  const [mineKey, setMineKey] = useState(0);
  const reloadAll = () => { setMineKey((k) => k + 1); if (target !== "") one.reload(); };

  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>Permits</h1>
      <p className="lede">A permit is the proof that a use was cleared, backed by a locked deposit. Anyone can ask validators to read the page it was issued for.</p>

      <SectionHead title="Audit any permit" aside="Permit numbers are public. A clean reading costs a stranger a small stake." />
      <div className="sheet" style={{ marginBottom: 30 }}>
        <form onSubmit={(e) => { e.preventDefault(); setTarget(lookup.trim()); }} className="row" style={{ alignItems: "flex-end" }}>
          <Field label="Permit number"><input type="number" min="0" value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="0" style={{ width: 160 }} /></Field>
          <Btn type="submit" variant="ghost" disabled={lookup === ""} style={{ marginBottom: 16 }}>Look up</Btn>
        </form>
        {target !== "" && (one.loading && !one.data ? <Loading text="Fetching the permit…" size={56} /> : one.error ? <Note tone="bad">No permit with that number.</Note> : <PermitCard p={one.data.p} work={one.data.work} reload={reloadAll} />)}
      </div>

      <SectionHead title="Your permits" aside="Permits issued to your wallet." />
      <NeedWallet why="to see your permits"><MyPermits k={mineKey} reload={reloadAll} /></NeedWallet>
    </>
  );
}

function MyPermits({ k, reload }) {
  const w = useWallet();
  const mine = useQuery(() => loadMine(w.address), [w.address, k]);
  if (mine.loading && !mine.data) return <Loading text="Pulling your permits…" />;
  if (mine.error) return <ErrorNote error={mine.error} retry={mine.reload} />;
  if (!mine.data.permits.length) return <Empty title="No permits yet" action={<Link className="btn" to="/applicant">Go to the Applicant desk</Link>}>Accept an offer on the Applicant desk to receive a permit.</Empty>;
  return mine.data.permits.map((p) => <PermitCard key={p.id} p={p} work={mine.data.works[p.work_id]} reload={reload} />);
}

function PermitCard({ p, work, reload }) {
  const w = useWallet();
  const tx = useTx();
  const isHolder = sameAddr(w.address, p.holder);
  const t = work.tiers[p.tier - 1];
  const owed = p.owed_tier ? work.tiers[p.owed_tier - 1] : null;
  const now = nowSec();
  const termOver = now >= p.ends_at;
  const cureOver = p.cure_by && now >= p.cure_by;
  const gap = p.audits > 0 && now < p.last_audit + LIMITS.auditGap;

  const run = (fn, title, intro, ai, okText) => tx.run({ title, intro, ai, okText, onClose: reload }, (onPhase) => write(w, fn, [Number(p.id)], { onPhase }));
  const canAudit = p.status === "ACTIVE" ? !termOver && !gap : p.status === "FLAGGED" ? isHolder && !cureOver && p.rechecks_left > 0 : false;
  const stranger = p.status === "ACTIVE" && !isHolder;
  const diff = owed && t ? BigInt(owed.price) - BigInt(p.paid) : 0n;

  const life = [];
  const total = 24;
  const frac = Math.min(1, Math.max(0, (now - p.issued) / Math.max(1, p.ends_at - p.issued)));
  for (let i = 0; i < total; i++) life.push(i < Math.round(frac * total) ? (p.status === "FLAGGED" ? "red" : p.status === "RELEASED" ? "green" : "on") : "");

  return (
    <div className="sheet permit" style={{ display: "block", marginBottom: 22 }}>
      <div className="spread">
        <div className="row"><PermitStamp status={p.status} pop /><VerdictStamp verdict={p.verdict} /><span className="small muted">Permit {pad(p.id)} · issued {ago(p.issued)}</span></div>
        <span className="small muted">{p.status === "ACTIVE" ? (termOver ? "Term over" : `Ends in ${until(p.ends_at)}`) : p.status === "FLAGGED" ? (cureOver ? "Cure time is over" : `Cure time left ${until(p.cure_by)}`) : ""}</span>
      </div>
      <h3 style={{ marginTop: 10 }}><Link to={`/work/${work.id}`} style={{ color: "inherit", textDecoration: "none" }}>{work.title}</Link></h3>
      <div className="facts-line">
        <span>Tier <b>{t ? `${t.n}. ${t.name}` : p.tier}</b></span>
        <span>Paid <b>{gen(p.paid)} GEN</b></span>
        <span>Deposit <b>{gen(p.deposit)} GEN</b></span>
        <span>Audits <b>{p.audits}</b></span>
        <span>Cured <b>{p.cures}</b></span>
        <span>Holder <Addr value={p.holder} /></span>
      </div>
      <p className="small" style={{ margin: 0 }}>Audited page: <a href={p.url} target="_blank" rel="noreferrer" style={{ wordBreak: "break-all" }}>{p.url}</a></p>
      <div className="lifebar" aria-hidden="true">{life.map((c, i) => <i key={i} className={c} />)}</div>
      <div className="small muted spread"><span>{dateTime(p.issued)}</span><span>{dateTime(p.ends_at)}</span></div>

      {p.verdict && (
        <>
          <p style={{ margin: "14px 0 0" }}><b>Last reading ({ago(p.last_audit)}): </b>{VERDICTS[p.verdict]?.text || p.verdict}. {p.note}</p>
          {p.quote && <div className="quote">“{p.quote}”</div>}
        </>
      )}
      {p.status === "FLAGGED" && (
        <Note tone="warn">
          <b>Flagged {p.flag.replace("_", " ")}.</b> The holder must repair the page{p.flag === "OVER_TIER" && owed ? <> or true up to <b>{owed.name}</b> (+{gen(diff)} GEN plus a 50% surcharge)</> : null} before the cure time ends, or the deposit is forfeited. Rechecks left: {p.rechecks_left}.
        </Note>
      )}
      {p.status === "FORFEITED" && <Note tone="bad">The deposit was forfeited: most went to the licensor, a bounty to whoever caught the violation.</Note>}
      {p.status === "RELEASED" && <Note tone="ok">The term ended cleanly and the deposit went back to the holder's credit.</Note>}

      <NeedWallet why="to act on this permit">
        <div className="actions">
          {(p.status === "ACTIVE" || p.status === "FLAGGED") && (
            <Btn disabled={!canAudit} onClick={() => run("audit", p.status === "FLAGGED" ? "Rechecking the repaired page" : "Auditing the page", "Validators fetch the page and compare it with what was bought.", true, "Reading recorded. The permit shows the verdict.")}>
              {p.status === "FLAGGED" ? "Recheck the page" : "Audit the page"}
            </Btn>
          )}
          {p.status === "FLAGGED" && p.flag === "OVER_TIER" && isHolder && !cureOver && <Btn variant="brass" onClick={() => run("true_up", "Trueing up the permit", "You buy the tier the page actually needs.", false, "Permit upgraded and the flag lifted.")}>True up to {owed?.name}</Btn>}
          {p.status === "FLAGGED" && cureOver && <Btn variant="danger" onClick={() => run("settle", "Settling the permit", "Plain code forfeits the deposit. No model is asked.", false, "Deposit forfeited.")}>Settle: forfeit deposit</Btn>}
          {p.status === "ACTIVE" && termOver && <Btn variant="ghost" onClick={() => run("release", "Releasing the deposit", "The term ended without a flag.", false, "Deposit returned to the holder's credit.")}>Release deposit</Btn>}
        </div>
        {stranger && !termOver && <p className="small muted" style={{ marginTop: 10 }}>You are not the holder. If the page is clean, the audit costs you a stake of {gen(work.audit_stake)} GEN, paid to the holder. A violation costs you nothing and earns a bounty if it is not cured.</p>}
        {p.status === "FLAGGED" && !isHolder && <p className="small muted" style={{ marginTop: 10 }}>Only the holder can recheck a flagged permit. Anyone can settle it after the cure time.</p>}
        {gap && p.status === "ACTIVE" && <p className="small muted" style={{ marginTop: 10 }}>Audited less than a minute ago. Wait a moment before the next audit.</p>}
      </NeedWallet>
    </div>
  );
}
