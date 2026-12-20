import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import Logo, { LogoMark } from "./Logo.jsx";
import { Rosette } from "./Guilloche.jsx";
import { NetworkBanner, Toasts, WalletButton, WalletModal } from "./WalletUI.jsx";
import { CONTRACT_ADDRESS, DEMO, LINKS, NETWORK } from "../config.js";
import { CopyBtn } from "./ui.jsx";
import { short } from "../lib/format.js";

const NAV = [
  ["/registry", "Registry"],
  ["/licensor", "Licensor desk"],
  ["/applicant", "Applicant desk"],
  ["/permits", "Permits"],
  ["/ledger", "Ledger"],
  ["/docs", "Docs"],
  ["/demo", "Demo"],
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);
  return (
    <>
      <div className="watermark" aria-hidden="true">
        <Rosette size={900} width={0.5} />
        <Rosette size={980} width={0.5} stroke="#9C7A2C" className="b" params={{ r: 29, d: 70, turns: 29 }} />
      </div>
      <div className="top-rule" />
      <header className="hdr">
        <div className="wrap hdr-in">
          <Link to="/" aria-label="Clearance home" style={{ textDecoration: "none" }}><Logo size={46} /></Link>
          <nav className={`nav ${open ? "open" : ""}`} aria-label="Main">
            {NAV.map(([to, label]) => (
              <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "on" : "")}>{label}</NavLink>
            ))}
          </nav>
          <div className="hdr-tools"><WalletButton /></div>
          <button className="burger" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>☰</button>
        </div>
      </header>
      {DEMO && (
        <div className="banner demo">
          <div className="wrap">
            <span><b>Demo mode.</b> Simulated chain with sample data. Nothing is sent to GenLayer.</span>
            <button className="link-btn" onClick={() => { sessionStorage.removeItem("clearance.demo"); location.href = location.pathname + location.hash; }}>Leave demo</button>
          </div>
        </div>
      )}
      <NetworkBanner />
      <main className="page">
        <div className="wrap"><Outlet /></div>
      </main>
      <Footer />
      <WalletModal />
      <Toasts />
    </>
  );
}

function Footer() {
  return (
    <footer className="ftr">
      <div className="wrap">
        <div className="ftr-in">
          <div>
            <Logo size={36} />
            <p className="small muted" style={{ marginTop: 14, maxWidth: "34ch" }}>A licence office that reads the page. Terms in plain language, rulings by validator consensus, money held by the contract.</p>
            <div className="gl">
              <span>Built on</span>
              <a href={LINKS.genlayer} target="_blank" rel="noreferrer"><img src={`${import.meta.env.BASE_URL}brand/genlayer-logo-black.svg`} alt="GenLayer" /></a>
            </div>
          </div>
          <div>
            <h5>Use</h5>
            <ul>
              <li><Link to="/registry">Registry</Link></li>
              <li><Link to="/licensor">Licensor desk</Link></li>
              <li><Link to="/applicant">Applicant desk</Link></li>
              <li><Link to="/permits">Permits</Link></li>
              <li><Link to="/account">Credit</Link></li>
            </ul>
          </div>
          <div>
            <h5>Learn</h5>
            <ul>
              <li><Link to="/docs">Documentation</Link></li>
              <li><Link to="/docs/contract-reference">Contract reference</Link></li>
              <li><Link to="/ledger">Solvency ledger</Link></li>
              <li><Link to="/demo">Video walkthrough</Link></li>
            </ul>
          </div>
          <div>
            <h5>Project</h5>
            <ul>
              <li><a href={LINKS.github} target="_blank" rel="noreferrer">GitHub</a></li>
              <li><a href={LINKS.x} target="_blank" rel="noreferrer">@amirhp771 on X</a></li>
              <li><a href={LINKS.explorerContract} target="_blank" rel="noreferrer">Contract in explorer</a></li>
              <li><a href={LINKS.docs} target="_blank" rel="noreferrer">GenLayer docs</a></li>
            </ul>
          </div>
        </div>
        <div className="fine">
          <span>Contract <span className="addr">{short(CONTRACT_ADDRESS, 8, 6)}</span><CopyBtn text={CONTRACT_ADDRESS} /> on {NETWORK.name} (chain {NETWORK.chainId})</span>
          <span>Testnet software, unaudited. Do not use funds you cannot lose.</span>
        </div>
      </div>
    </footer>
  );
}
