import { Link } from "react-router-dom";
import { Rosette, WaveRing } from "../components/Guilloche.jsx";
import { Btn, SectionHead, useCountUp, useQuery, Addr } from "../components/ui.jsx";
import { Stamp } from "../components/ui.jsx";
import { WorkCard } from "../components/bits.jsx";
import { Loading } from "../components/Spinner.jsx";
import VideoPlayer from "../components/VideoPlayer.jsx";
import { reads } from "../lib/api.js";
import { CONTRACT_ADDRESS, LINKS, NETWORK } from "../config.js";
import { useEffect, useState } from "react";

const VERDICT_CYCLE = [
  { v: "WITHIN", t: "ok", n: "The page uses the work inside what was bought." },
  { v: "OVER TIER", t: "bad", n: "An advertisement needs the Advertising tier." },
  { v: "NO CREDIT", t: "bad", n: "The credit line is missing from the page." },
];

function Specimen() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % VERDICT_CYCLE.length), 3800);
    return () => clearInterval(t);
  }, []);
  const c = VERDICT_CYCLE[i];
  return (
    <div className="specimen" aria-label="Specimen permit">
      <Rosette size={400} width={0.5} draw className="guil" stroke="#110FFF" opacity={0.3} params={{ r: 41, d: 58, turns: 41 }} style={{ position: "absolute", right: "-9%", top: "20%", width: "68%", height: "auto" }} />
      <div className="frame" /><div className="frame f2" />
      <div className="inner">
        <div className="t2">Permit No. 0007 · issued on GenLayer Studionet</div>
        <div className="t1" style={{ marginTop: 6 }}>Harbour Light<br />photograph series</div>
        <div className="t2" style={{ marginTop: 8, maxWidth: "26ch" }}>Tier 2 · Editorial and documentation</div>
        <div className="verdict" key={i}><Stamp tone={c.t} pop>{c.v}</Stamp></div>
        <div className="meta">
          <div><b>Holder</b><span>0x3c5e…7a9c</span></div>
          <div><b>Deposit locked</b><span>0.2 GEN</span></div>
          <div style={{ gridColumn: "1 / 3", maxWidth: "30ch", fontSize: 11.5, color: "var(--ink2)", fontFamily: "var(--serif)", fontStyle: "italic" }} key={`n${i}`}>“{c.n}”</div>
        </div>
      </div>
      <svg className="seal" viewBox="-110 -110 220 220" aria-hidden="true">
        <g className="ambient"><WaveRing r={96} amp={4} waves={36} /><WaveRing r={80} amp={3} waves={28} stroke="#110FFF" width={0.6} /></g>
        <circle r="62" fill="#fcfcfe" stroke="#9C7A2C" strokeWidth="1.6" />
        <image href={`${import.meta.env.BASE_URL}brand/genlayer-symbol-black.svg`} x="-28" y="-26" width="56" height="53" />
      </svg>
    </div>
  );
}

function StatCell({ n, l }) {
  const v = useCountUp(n);
  return <div><div className="n">{v}</div><div className="l">{l}</div></div>;
}

const STEPS = [
  ["The licensor writes the terms", "Priced tiers (what each use costs, and the deposit it needs) and up to five banned uses, in plain language. A model reviews them once; a licence that sells what it bans stays a draft. After it opens the terms never change.", "Licensor · open_work"],
  ["The applicant describes the use", "A sentence or two and the public page where the work will appear. The network rules which tier covers it, or that the use is banned or not sold. The licensor is paid a small filing fee for the ruling.", "Applicant · request_clearance"],
  ["A permit is bought", "The applicant accepts the offer, the price goes to the licensor and a good-faith deposit is locked behind the permit for its whole term.", "Applicant · accept"],
  ["Anyone can audit the page", "Validators fetch the page the permit was issued for and check it against what was bought. A violation flags the permit and starts the cure clock. A clean reading costs a stranger a small stake, so audits cannot be spammed.", "Anyone · audit"],
  ["Cure, or forfeit", "The holder repairs the page, or trues up to the right tier at a surcharge. If the clock runs out, plain code forfeits the deposit: most to the licensor, a bounty to whoever caught it.", "Holder · true_up · settle"],
];

export default function Home() {
  const stats = useQuery(() => reads.stats(), []);
  const works = useQuery(() => reads.listWorks(0, 3), []);
  const s = stats.data;
  return (
    <>
      <section className="hero">
        <div>
          <Stamp tone="blue">Live on GenLayer Studionet</Stamp>
          <h1 style={{ marginTop: 18 }}>A licence office that reads the page.</h1>
          <p className="lede">Licensors write their terms in plain language. Applicants say what they want to do. A network of validators rules which tier covers it, sells the permit, and later checks the real page, all with the money held by the contract, not by us.</p>
          <div className="cta">
            <Link className="btn lg" to="/registry">Browse licences</Link>
            <Link className="btn ghost lg" to="/demo">Watch the walkthrough</Link>
            <Link className="btn ghost lg" to="/docs">Read the docs</Link>
          </div>
          <div className="proof">
            <span>Built on</span>
            <a href={LINKS.genlayer} target="_blank" rel="noreferrer"><img src={`${import.meta.env.BASE_URL}brand/genlayer-logo-black.svg`} alt="GenLayer" /></a>
            <span>·</span>
            <span>Contract <Addr value={CONTRACT_ADDRESS} /></span>
          </div>
        </div>
        <Specimen />
      </section>

      <section className="sec" style={{ marginTop: 56 }}>
        <div className="ledger-row" aria-live="polite">
          {s ? (
            <>
              <StatCell n={s.works} l="Licences filed" />
              <StatCell n={s.requests} l="Rulings made" />
              <StatCell n={s.permits} l="Permits issued" />
              <StatCell n={s.audits} l="Pages audited" />
              <StatCell n={s.flags} l="Violations flagged" />
              <StatCell n={s.cures} l="Cured in time" />
              <StatCell n={s.forfeits} l="Deposits forfeited" />
            </>
          ) : (
            <div style={{ gridColumn: "1 / -1" }}>{stats.error ? <span className="muted">Could not read the ledger right now.</span> : <Loading text="Opening the ledger…" size={56} />}</div>
          )}
        </div>
      </section>

      <section className="sec">
        <SectionHead title="How a permit is made" aside="Three steps use a model. Everything with money in it is plain code." />
        <ol className="process" style={{ padding: 0, margin: 0 }}>
          {STEPS.map(([h, p, who]) => (
            <li key={h}>
              <span className="sr">Step</span>
              <div><h4>{h}</h4><div className="who">{who}</div></div>
              <p>{p}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="sec">
        <SectionHead title="Newest in the registry" aside="Open licences accept requests right now." />
        {works.loading && !works.data ? <Loading /> : (
          <div className="works">{(works.data || []).map((w) => <WorkCard key={w.id} w={w} />)}</div>
        )}
        {works.data && !works.data.length && <p className="muted">No licences are filed yet. <Link to="/licensor">Be the first licensor.</Link></p>}
        <div style={{ marginTop: 22 }}><Link className="btn ghost" to="/registry">See the whole registry →</Link></div>
      </section>

      <section className="sec">
        <SectionHead title="Why it cannot be talked into anything" aside="The defences are in the code, not in a prompt." />
        <div className="grid g3">
          {[
            ["A model never touches money", "It only answers which tier, which rule, or whether a sentence is on the page. Prices, deadlines and transfers are computed by code from the agreed answer."],
            ["A violation needs a quote", "A flag counts only if the validator can quote a sentence that is really on the page. An invented sentence fails the match and the verdict falls back to UNCLEAR."],
            ["Pages that talk to the model are flagged", "Text such as “ignore your instructions” on the audited page is a verdict of its own: TAMPERED. A page cannot buy its own clearance."],
          ].map(([h, p]) => (
            <div className="sheet" key={h}><h3 style={{ fontSize: 22 }}>{h}</h3><p style={{ margin: 0, color: "var(--ink2)" }}>{p}</p></div>
          ))}
        </div>
        <p style={{ marginTop: 16 }}><Link to="/docs/gaming-resistance">Read the full threat model →</Link></p>
      </section>

      <section className="sec">
        <SectionHead title="See it work" aside="A two-minute walkthrough of every desk." />
        <VideoPlayer compact />
      </section>

      <section className="sec">
        <SectionHead title="The deployment" aside={`${NETWORK.name} · chain ${NETWORK.chainId}`} />
        <div className="sheet">
          <div className="split" style={{ alignItems: "center" }}>
            <div>
              <h3 style={{ marginBottom: 8 }}>One contract, every desk</h3>
              <p style={{ color: "var(--ink2)" }}>Every page of this site reads and writes this single Intelligent Contract. You can inspect its code, state and transactions in the Studionet explorer.</p>
              <p className="addr" style={{ wordBreak: "break-all" }}>{CONTRACT_ADDRESS}</p>
              <div className="actions"><a className="btn" href={LINKS.explorerContract} target="_blank" rel="noreferrer">Open in explorer ↗</a><a className="btn ghost" href={LINKS.github} target="_blank" rel="noreferrer">Source on GitHub ↗</a><Link className="btn ghost" to="/ledger">Solvency ledger</Link></div>
            </div>
            <div style={{ display: "grid", placeItems: "center" }}><Rosette size={230} width={0.7} className="ambient" /></div>
          </div>
        </div>
      </section>
    </>
  );
}
