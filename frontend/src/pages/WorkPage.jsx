import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { reads, write } from "../lib/api.js";
import { useWallet } from "../lib/wallet.jsx";
import { useTx } from "../components/Tx.jsx";
import { Addr, Btn, Count, Empty, ErrorNote, Field, Note, SectionHead, useQuery } from "../components/ui.jsx";
import { NeedWallet } from "../components/WalletUI.jsx";
import { Kv, WorkStamp } from "../components/bits.jsx";
import { Loading } from "../components/Spinner.jsx";
import { Rosette } from "../components/Guilloche.jsx";
import { LIMITS } from "../config.js";
import { dateOnly, duration, gen, pad, sameAddr } from "../lib/format.js";

export default function WorkPage() {
  const { id } = useParams();
  const w = useWallet();
  const nav = useNavigate();
  const tx = useTx();
  const work = useQuery(() => reads.getWork(id), [id]);
  const credit = useQuery(() => reads.creditOf(w.address), [w.address, w.onNetwork], { enabled: w.connected && w.onNetwork });
  const [use, setUse] = useState("");
  const [url, setUrl] = useState("");

  if (work.loading && !work.data) return <Loading text="Pulling the charter…" />;
  if (work.error) {
    const missing = /work id|between/i.test(String(work.error?.message));
    return missing ? <Empty title="No such licence" action={<Link className="btn" to="/registry">Back to the registry</Link>}>Licence No. {pad(id)} is not in the registry.</Empty> : <ErrorNote error={work.error} retry={work.reload} />;
  }
  const d = work.data;
  const mine = sameAddr(w.address, d.licensor);
  const fee = BigInt(d.filing_fee);
  const lowCredit = credit.data != null && credit.data < fee;
  const useOk = use.trim().length >= LIMITS.use[0] && use.trim().length <= LIMITS.use[1];
  const urlOk = /^https?:\/\/[^/\s]+\.[a-z]{2,}(\/\S*)?$/i.test(url.trim());

  const request = () =>
    tx.run(
      { title: "Asking the network for a ruling", intro: "Validators read the licence and your description, then agree on one tier.", ai: true, okText: "Your ruling is on the Applicant desk.", onClose: (r) => r?.status === "ok" && nav("/applicant") },
      (onPhase) => write(w, "request_clearance", [Number(d.id), use.trim(), url.trim()], { onPhase }),
    );
  const retire = () =>
    tx.run({ title: "Retiring the licence", intro: "No new rulings or permits after this. Existing permits keep their terms.", onClose: () => work.reload() }, (onPhase) => write(w, "retire_work", [Number(d.id)], { onPhase }));

  return (
    <div className="charter">
      <p className="small"><Link to="/registry">← Registry</Link></p>
      <div className="sheet" style={{ paddingTop: 30, overflow: "hidden" }}>
        <div style={{ position: "absolute", right: -60, top: -60, opacity: .4, pointerEvents: "none", WebkitMaskImage: "radial-gradient(circle, #000 35%, transparent 70%)", maskImage: "radial-gradient(circle, #000 35%, transparent 70%)" }}><Rosette size={300} width={0.6} className="ambient" /></div>
        <div className="charter-h">
          <div style={{ maxWidth: "70ch" }}>
            <div className="row" style={{ marginBottom: 10 }}><WorkStamp status={d.status} pop /><span className="muted small">Licence No. {pad(d.id)} · filed {dateOnly(d.created)}</span></div>
            <h1>{d.title}</h1>
            <p className="lede" style={{ marginBottom: 0 }}>{d.description}</p>
          </div>
        </div>
        <Kv items={[
          ["Licensor", <Addr key="a" value={d.licensor} />],
          ["Filing fee per ruling", `${gen(d.filing_fee)} GEN`],
          ["Permit term", duration(d.term_secs)],
          ["Cure window", duration(d.cure_secs)],
          ["Audit stake (strangers)", `${gen(d.audit_stake)} GEN`],
          ["Credit line", d.credit_line ? `“${d.credit_line}”` : "None required"],
        ]} />
        {d.status === "DRAFT" && (
          <Note tone="warn">
            <b>This licence is a draft and cannot take requests yet.</b>{d.review ? <> The last review said: “{d.review}”</> : null}
            {mine && <> <Link to="/licensor">Continue at the Licensor desk.</Link></>}
          </Note>
        )}
        {d.status === "RETIRED" && <Note>This licence is retired: no new rulings or permits. Permits already sold keep their terms.</Note>}
      </div>

      <section className="sec" style={{ marginTop: 50 }}>
        <SectionHead title="Tiers" aside="A use is ruled to the cheapest tier that covers all of it." />
        <div className="tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Tier</th><th>What it covers</th><th className="num">Price</th><th className="num">Deposit locked</th></tr></thead>
            <tbody>
              {d.tiers.map((t) => (
                <tr key={t.n}>
                  <td className="k">{t.n}. {t.name}</td>
                  <td>{t.scope}</td>
                  <td className="num"><span className="tier-price">{gen(t.price)}</span> GEN</td>
                  <td className="num">{gen(t.deposit)} GEN</td>
                </tr>
              ))}
              {!d.tiers.length && <tr><td colSpan={4} className="muted">No tiers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sec" style={{ marginTop: 44 }}>
        <SectionHead title="Banned uses" aside="Banned for everyone, at any price." />
        {d.bans.length ? <ul className="ban-list">{d.bans.map((b, i) => <li key={i}>{b}</li>)}</ul> : <p className="muted">This licence bans nothing; only the tiers define what is allowed.</p>}
      </section>

      {d.status === "OPEN" && (
        <section className="sec" style={{ marginTop: 50 }}>
          <SectionHead title="Ask for clearance" aside="One ruling costs the filing fee." />
          {mine ? (
            <Note>You are the licensor of this work. A licensor cannot request clearance for their own licence.</Note>
          ) : (
            <div className="split">
              <div className="sheet">
                <NeedWallet why="to request a ruling">
                  <Field label="What do you want to do with the work?" hint={<Count value={use} range={LIMITS.use} />} help="Describe the use in a sentence or two: where it appears, who sees it, whether money is involved.">
                    <textarea value={use} maxLength={LIMITS.use[1]} onChange={(e) => setUse(e.target.value)} placeholder="A magazine article about harbour restoration that shows two of the photographs with their credit line." />
                  </Field>
                  <Field label="Public page where the work will appear" error={url && !urlOk ? "Enter a public http(s) address with a real domain." : ""} help="This is the only page the permit can ever be audited on. It must be readable without logging in.">
                    <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourpage.com/article" />
                  </Field>
                  {lowCredit && <Note tone="warn">Your credit ({gen(credit.data)} GEN) is below the filing fee. <Link to="/account">Deposit credit</Link> first.</Note>}
                  <div className="actions"><Btn disabled={!useOk || !urlOk || lowCredit} onClick={request}>Request ruling · {gen(fee)} GEN</Btn></div>
                </NeedWallet>
              </div>
              <div>
                <h4>What happens next</h4>
                <p className="muted small">Validators read this licence and your description and agree on one outcome: a tier with its price, a banned use, or “not sold”. You then have three days to accept the offer or appeal once with an argument. The filing fee is paid to the licensor either way.</p>
                <p className="muted small">Credit available: {credit.data != null ? `${gen(credit.data)} GEN` : w.connected ? "…" : "connect to see"}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {mine && d.status === "OPEN" && (
        <div className="actions" style={{ marginTop: 30 }}><Btn variant="ghost" onClick={retire}>Retire this licence</Btn></div>
      )}
    </div>
  );
}
