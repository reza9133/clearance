import { Link } from "react-router-dom";
import { Rosette } from "./Guilloche.jsx";
import { Stamp } from "./ui.jsx";
import { gen, duration, pad, short } from "../lib/format.js";
import { VERDICTS } from "../lib/format.js";

export const workTone = { OPEN: "ok", DRAFT: "warn", RETIRED: "" };
export const reqTone = { OFFERED: "blue", REFUSED: "bad", ACCEPTED: "ok" };
export const permitTone = { ACTIVE: "ok", FLAGGED: "warn", FORFEITED: "bad", RELEASED: "" };

export const WorkStamp = ({ status, pop }) => <Stamp tone={workTone[status]} pop={pop}>{status}</Stamp>;
export const ReqStamp = ({ status, pop }) => <Stamp tone={reqTone[status]} pop={pop}>{status}</Stamp>;
export const PermitStamp = ({ status, pop }) => <Stamp tone={permitTone[status]} pop={pop}>{status}</Stamp>;
export function VerdictStamp({ verdict, pop }) {
  if (!verdict) return <Stamp>Not audited</Stamp>;
  const t = VERDICTS[verdict]?.tone;
  return <Stamp tone={t === "ok" ? "ok" : t === "bad" ? "bad" : ""} pop={pop}>{verdict.replace("_", " ")}</Stamp>;
}

const BAND = [
  { r: 29, d: 70, turns: 29 },
  { r: 37, d: 62, turns: 37 },
  { r: 41, d: 58, turns: 41 },
  { r: 23, d: 74, turns: 23 },
];

export function WorkCard({ w }) {
  const cheapest = w.tiers.length ? w.tiers.reduce((a, t) => (BigInt(t.price) < BigInt(a.price) ? t : a)) : null;
  return (
    <Link to={`/work/${w.id}`} className="work">
      <div className="band">
        <Rosette size={330} width={0.7} params={BAND[w.id % BAND.length]} />
        <span className="no">No. {pad(w.id)}</span>
        <WorkStamp status={w.status} />
      </div>
      <div className="body">
        <h3>{w.title}</h3>
        <p>{w.description}</p>
        <div className="facts">
          <span><b>{w.tiers.length}</b> tier{w.tiers.length === 1 ? "" : "s"}</span>
          <span><b>{w.bans.length}</b> ban{w.bans.length === 1 ? "" : "s"}</span>
          {cheapest && <span>from <b>{gen(cheapest.price)} GEN</b></span>}
          <span>term <b>{duration(w.term_secs)}</b></span>
          <span className="mono">{short(w.licensor, 6, 4)}</span>
        </div>
      </div>
    </Link>
  );
}

export const Kv = ({ items }) => (
  <dl className="kvs">
    {items.map(([k, v]) => (
      <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
    ))}
  </dl>
);
