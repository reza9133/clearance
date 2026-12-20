import { Link } from "react-router-dom";
import { reads } from "../lib/api.js";
import { Addr, ErrorNote, SectionHead, Stamp, useQuery } from "../components/ui.jsx";
import { Loading } from "../components/Spinner.jsx";
import { CONTRACT_ADDRESS, LINKS, NETWORK } from "../config.js";
import { gen } from "../lib/format.js";

export default function Ledger() {
  const sol = useQuery(() => reads.solvency({ fresh: true }), []);
  const st = useQuery(() => reads.stats({ fresh: true }), []);
  const s = sol.data;
  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>The ledger</h1>
      <p className="lede">Anyone can check that the contract owes exactly what it holds. Every GEN ever deposited is either withdrawn, sitting as someone's credit, or locked behind a permit.</p>

      <SectionHead title="Solvency proof" aside="Computed by the contract on every read." />
      {sol.loading && !s ? <Loading text="Balancing the books…" /> : sol.error ? <ErrorNote error={sol.error} retry={sol.reload} /> : (
        <>
          <div className="eq" role="group" aria-label="Solvency equation">
            <div><div className="v">{gen(s.total_in)}</div><div className="l">Deposited in total</div></div>
            <div className="op">=</div>
            <div><div className="v">{gen(s.total_out)}</div><div className="l">Withdrawn</div></div>
            <div className="op">+</div>
            <div><div className="v">{gen(s.owed)}</div><div className="l">Owed as credit</div></div>
            <div className="op">+</div>
            <div><div className="v">{gen(s.locked)}</div><div className="l">Locked behind permits</div></div>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <Stamp tone={s.balanced ? "ok" : "bad"} pop>{s.balanced ? "Books balance" : "Books do not balance"}</Stamp>
            <span className="small muted">Sum of deposits held by all permits: {gen(s.permit_deposits)} GEN {BigInt(s.permit_deposits) === BigInt(s.locked) ? "(matches the locked total)" : "(does not match the locked total)"}</span>
          </div>
        </>
      )}

      <SectionHead title="Activity" aside="Counters since deployment." />
      {st.data && (
        <div className="tbl-scroll"><table className="tbl"><tbody>
          {[["Licences filed", st.data.works], ["Rulings made", st.data.requests], ["Permits issued", st.data.permits], ["Pages audited", st.data.audits], ["Violations flagged", st.data.flags], ["Flags cured", st.data.cures], ["Deposits forfeited", st.data.forfeits]].map(([k, v]) => <tr key={k}><td className="k">{k}</td><td className="num">{v}</td></tr>)}
        </tbody></table></div>
      )}

      <SectionHead title="Deployment" aside="What this site talks to." />
      <div className="tbl-scroll"><table className="tbl"><tbody>
        <tr><td className="k">Contract</td><td><Addr value={CONTRACT_ADDRESS} full /></td></tr>
        <tr><td className="k">Contract version</td><td>{st.data?.version || "…"}</td></tr>
        <tr><td className="k">Network</td><td>{NETWORK.name}</td></tr>
        <tr><td className="k">Chain ID</td><td>{NETWORK.chainId} ({NETWORK.chainIdHex})</td></tr>
        <tr><td className="k">RPC</td><td className="mono">{NETWORK.rpc}</td></tr>
        <tr><td className="k">Currency</td><td>{NETWORK.currency.symbol}, {NETWORK.currency.decimals} decimals</td></tr>
        <tr><td className="k">Explorer</td><td><a href={LINKS.explorerContract} target="_blank" rel="noreferrer">explorer-studio.genlayer.com ↗</a></td></tr>
        <tr><td className="k">Source</td><td><a href={LINKS.github} target="_blank" rel="noreferrer">github.com/reza9133/clearance ↗</a></td></tr>
      </tbody></table></div>
      <p style={{ marginTop: 20 }}>Want to know how the pieces fit? Read <Link to="/docs/money-and-credit">Money and credit</Link> in the docs.</p>
    </>
  );
}
