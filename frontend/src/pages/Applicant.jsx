import { useState } from "react";
import { Link } from "react-router-dom";
import { reads, write } from "../lib/api.js";
import { useWallet } from "../lib/wallet.jsx";
import { useTx } from "../components/Tx.jsx";
import { Btn, Count, Empty, ErrorNote, Field, Note, Stamp, useQuery, useTicker } from "../components/ui.jsx";
import { NeedWallet } from "../components/WalletUI.jsx";
import { ReqStamp } from "../components/bits.jsx";
import { Loading } from "../components/Spinner.jsx";
import { LIMITS } from "../config.js";
import { ago, dateTime, gen, nowSec, pad, until } from "../lib/format.js";

async function loadAll(address) {
  const reqs = await reads.requestsOf(address, 0, 20, { fresh: true });
  const ids = [...new Set(reqs.map((r) => r.work_id))];
  const works = {};
  for (const id of ids) works[id] = await reads.getWork(id);
  const credit = await reads.creditOf(address, { fresh: true });
  return { reqs, works, credit };
}

export default function Applicant() {
  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>Applicant desk</h1>
      <p className="lede">Your rulings, offers and appeals. An offer lives for three days: accept it to buy the permit, or appeal once with an argument.</p>
      <NeedWallet why="to see your requests"><ApplicantBody /></NeedWallet>
    </>
  );
}

function ApplicantBody() {
  const w = useWallet();
  const q = useQuery(() => loadAll(w.address), [w.address]);
  useTicker(1000);
  if (q.loading && !q.data) return <Loading text="Pulling your files…" />;
  if (q.error) return <ErrorNote error={q.error} retry={q.reload} />;
  return (
    <>
          <>
            <div className="note" style={{ marginBottom: 24 }}>
              <div className="spread" style={{ width: "100%" }}><span>Your Clearance credit: <b>{gen(q.data.credit)} GEN</b>. Requests, appeals and permits are paid from it.</span><Link className="btn sm" to="/account">Manage credit</Link></div>
            </div>
            {!q.data.reqs.length ? (
              <Empty title="No requests yet" action={<Link className="btn" to="/registry">Browse the registry</Link>}>Pick a licence in the registry and describe what you want to do with the work.</Empty>
            ) : q.data.reqs.map((r) => <Request key={r.id} r={r} work={q.data.works[r.work_id]} credit={q.data.credit} reload={q.reload} />)}
          </>
    </>
  );
}

function Request({ r, work, credit, reload }) {
  const w = useWallet();
  const tx = useTx();
  const [arg, setArg] = useState("");
  const [open, setOpen] = useState(false);
  const live = nowSec() < r.expires;
  const tier = r.tier ? work.tiers[r.tier - 1] : null;
  const need = tier ? BigInt(tier.price) + BigInt(tier.deposit) : 0n;
  const fee = BigInt(work.filing_fee);
  const argOk = arg.trim().length >= LIMITS.argument[0] && arg.trim().length <= LIMITS.argument[1];

  const accept = () => tx.run({ title: "Buying the permit", intro: "The price goes to the licensor and the deposit is locked behind your permit.", okText: "Permit issued. Find it under Permits.", onClose: reload }, (onPhase) => write(w, "accept", [Number(r.id)], { onPhase }));
  const appeal = () => tx.run({ title: "Appealing the ruling", intro: "Validators rule again with your argument. The new ruling replaces the first one, better or worse.", ai: true, okText: "Your appeal was ruled. See the outcome on this request.", onClose: reload }, (onPhase) => write(w, "appeal", [Number(r.id), arg.trim()], { onPhase }));

  return (
    <div className="sheet req">
      <div className="spread"><div><div className="row"><ReqStamp status={r.status} pop /><Stamp tone={r.outcome === "TIER" ? "blue" : r.outcome === "FORBIDDEN" ? "bad" : ""}>{r.outcome}</Stamp><span className="small muted">Request {pad(r.id)} · {ago(r.created)}</span></div>
        <h3 style={{ marginTop: 10 }}><Link to={`/work/${work.id}`} style={{ color: "inherit", textDecoration: "none" }}>{work.title}</Link></h3></div>
        {(r.status === "OFFERED" || r.status === "REFUSED") && <span className="small muted">{live ? `Ruling open for ${until(r.expires)}` : "Ruling expired"}</span>}
      </div>
      <p style={{ margin: "6px 0 4px" }}><span className="muted small">Your use: </span>{r.use}</p>
      <p className="small" style={{ margin: "0 0 8px" }}><span className="muted">Page: </span><a href={r.url} target="_blank" rel="noreferrer" style={{ wordBreak: "break-all" }}>{r.url}</a></p>
      <div className="quote">{r.reason || "No reason recorded."}</div>
      {r.appealed && <p className="small muted">Appealed once · your argument: “{r.argument}”</p>}
      {r.outcome === "FORBIDDEN" && <Note tone="bad">Banned use {r.ban}: “{work.bans[r.ban - 1] || "…"}”</Note>}
      {tier && r.status !== "REFUSED" && (
        <div className="facts-line"><span>Tier <b>{tier.n}. {tier.name}</b></span><span>Price <b>{gen(tier.price)} GEN</b></span><span>Deposit locked <b>{gen(tier.deposit)} GEN</b></span><span>Total from credit <b>{gen(need)} GEN</b></span></div>
      )}
      {r.status === "OFFERED" && live && (
        <div className="actions">
          <Btn disabled={credit < need} onClick={accept}>Accept and buy · {gen(need)} GEN</Btn>
          {!r.appealed && <Btn variant="ghost" onClick={() => setOpen((o) => !o)}>{open ? "Cancel appeal" : "Appeal for a cheaper tier"}</Btn>}
          {credit < need && <span className="small" style={{ color: "var(--amber)" }}>Credit is {gen(credit)} GEN. <Link to="/account">Deposit more.</Link></span>}
        </div>
      )}
      {r.status === "REFUSED" && live && !r.appealed && <div className="actions"><Btn variant="ghost" onClick={() => setOpen((o) => !o)}>{open ? "Cancel appeal" : "Appeal this ruling"}</Btn></div>}
      {r.status === "ACCEPTED" && r.permit_id != null && <div className="actions"><Link className="btn" to={`/permits?id=${r.permit_id}`}>Open permit {pad(r.permit_id)}</Link></div>}
      {open && (
        <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px dashed var(--rule2)" }}>
          <Field label="Your argument" hint={<Count value={arg} range={LIMITS.argument} />} help={`An appeal costs one filing fee (${gen(fee)} GEN), charged only if the outcome does not improve. You can appeal once.`}>
            <textarea value={arg} maxLength={LIMITS.argument[1]} onChange={(e) => setArg(e.target.value)} placeholder="The page is a non-commercial documentation site with no advertising and shows the credit line next to every photograph." />
          </Field>
          <Btn disabled={!argOk || credit < fee} onClick={appeal}>Submit appeal</Btn>
          {credit < fee && <span className="small" style={{ color: "var(--amber)" }}> Not enough credit for the filing fee.</span>}
        </div>
      )}
    </div>
  );
}
