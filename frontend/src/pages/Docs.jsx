import { Link, NavLink, useParams } from "react-router-dom";
import { GROUPS, SECTIONS } from "./docsContent.jsx";
import { Empty } from "../components/ui.jsx";

export default function Docs() {
  const { section } = useParams();
  const idx = Math.max(0, SECTIONS.findIndex((s) => s.slug === (section || "introduction")));
  const cur = SECTIONS[idx];
  if (section && !SECTIONS.some((s) => s.slug === section)) return <Empty title="No such chapter" action={<Link className="btn" to="/docs">Open the docs</Link>}>That documentation page does not exist.</Empty>;
  const prev = SECTIONS[idx - 1], next = SECTIONS[idx + 1];
  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>Documentation</h1>
      <p className="lede" style={{ marginBottom: 34 }}>How Clearance works, what the contract guarantees, and how to use every desk.</p>
      <div className="docs">
        <nav className="toc" aria-label="Documentation">
          {GROUPS.map((g) => (
            <div key={g}>
              <div className="grp">{g}</div>
              {SECTIONS.filter((s) => s.group === g).map((s) => <NavLink key={s.slug} to={`/docs/${s.slug}`} className={s.slug === cur.slug ? "on" : ""}>{s.title}</NavLink>)}
            </div>
          ))}
        </nav>
        <article className="doc">
          <h2>{cur.title}</h2>
          {cur.body}
          <div className="doc-nav">
            {prev ? <Link to={`/docs/${prev.slug}`}><small>← Previous</small><b>{prev.title}</b></Link> : <span />}
            {next ? <Link to={`/docs/${next.slug}`} style={{ textAlign: "right" }}><small>Next →</small><b>{next.title}</b></Link> : <span />}
          </div>
        </article>
      </div>
    </>
  );
}
