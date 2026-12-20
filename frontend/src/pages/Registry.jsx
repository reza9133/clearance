import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { reads } from "../lib/api.js";
import { WorkCard } from "../components/bits.jsx";
import { Btn, Empty, ErrorNote } from "../components/ui.jsx";
import { Loading } from "../components/Spinner.jsx";

const PAGE = 20;

export default function Registry() {
  const [items, setItems] = useState([]);
  const [more, setMore] = useState(true);
  const [state, setState] = useState({ loading: true, error: null });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");

  const load = async (offset, replace = false) => {
    setState({ loading: true, error: null });
    try {
      const rows = await reads.listWorks(offset, PAGE, { fresh: replace });
      setItems((cur) => (replace ? rows : [...cur, ...rows]));
      setMore(rows.length === PAGE);
      setState({ loading: false, error: null });
    } catch (e) {
      setState({ loading: false, error: e });
    }
  };
  useEffect(() => { load(0, true); }, []);

  const shown = useMemo(() => items.filter((w) => (status === "ALL" || w.status === status) && (!q || `${w.title} ${w.description} ${w.licensor}`.toLowerCase().includes(q.toLowerCase()))), [items, q, status]);

  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>The registry</h1>
      <p className="lede">Every licence filed with the contract, newest first. Open licences accept requests; the terms of an open licence can never change.</p>
      <div className="spread" style={{ margin: "26px 0 24px" }}>
        <div className="row">
          <input type="search" placeholder="Search title, description or licensor" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 320, maxWidth: "100%" }} aria-label="Search" />
          <div className="seg" role="group" aria-label="Status">
            {["ALL", "OPEN", "DRAFT", "RETIRED"].map((s) => <button key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>{s === "ALL" ? "All" : s[0] + s.slice(1).toLowerCase()}</button>)}
          </div>
        </div>
        <Link className="btn" to="/licensor">File a licence</Link>
      </div>
      {state.error && <ErrorNote error={state.error} retry={() => load(0, true)} />}
      {!items.length && state.loading ? <Loading text="Reading the registry…" /> : null}
      {shown.length > 0 && <div className="works">{shown.map((w) => <WorkCard key={w.id} w={w} />)}</div>}
      {!state.loading && !state.error && !shown.length && (
        <Empty title="No licences match" action={<Link className="btn" to="/licensor">File the first one</Link>}>{items.length ? "Try a different search or filter." : "The registry is empty."}</Empty>
      )}
      {items.length > 0 && more && (
        <div style={{ textAlign: "center", marginTop: 30 }}><Btn variant="ghost" loading={state.loading} onClick={() => load(items.length)}>Load older licences</Btn></div>
      )}
    </>
  );
}
