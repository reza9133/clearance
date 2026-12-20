import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "../lib/wallet.jsx";
import { NETWORK, LINKS } from "../config.js";
import { Btn, CopyBtn, useQuery } from "./ui.jsx";
import { reads } from "../lib/api.js";
import { gen, short } from "../lib/format.js";

const FALLBACK_ICON = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#110fff"/><path d="M8 12h16v10H8z" fill="none" stroke="#fff" stroke-width="2"/><circle cx="21" cy="17" r="1.6" fill="#fff"/></svg>');

export function WalletButton() {
  const w = useWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const f = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, []);

  if (!w.connected) {
    return <Btn onClick={w.openModal} loading={w.busy}>Connect wallet</Btn>;
  }
  return (
    <div className="chip-wallet" ref={ref}>
      <button className="wchip" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <img src={w.walletInfo?.icon || FALLBACK_ICON} alt="" />
        <span className={`dot ${w.onNetwork ? "" : "wrong"}`} />
        <span>{short(w.address, 6, 4)}</span>
      </button>
      {open && <WalletMenu close={() => setOpen(false)} />}
    </div>
  );
}

function WalletMenu({ close }) {
  const w = useWallet();
  const credit = useQuery(() => reads.creditOf(w.address, { fresh: true }), [w.address]);
  const bal = useQuery(() => reads.walletBalance({ provider: w.provider, address: w.address }), [w.address, w.chainId], { enabled: w.onNetwork });
  return (
    <div className="menu" role="menu">
      <div className="row" style={{ gap: 10, marginBottom: 6 }}>
        <img src={w.walletInfo?.icon || FALLBACK_ICON} alt="" width="26" height="26" style={{ borderRadius: 6 }} />
        <div><b>{w.walletInfo?.name || "Wallet"}</b><div className="small muted">Connected via EIP-6963</div></div>
      </div>
      <div className="small addr" style={{ wordBreak: "break-all" }}>{w.address}<CopyBtn text={w.address} /></div>
      <hr />
      <div className="kv"><span className="muted">Network</span><span style={{ color: w.onNetwork ? "var(--green)" : "var(--amber)", fontWeight: 600 }}>{w.onNetwork ? NETWORK.name : `Chain ${w.chainId ?? "?"}`}</span></div>
      <div className="kv"><span className="muted">Wallet balance</span><span>{w.onNetwork ? (bal.data != null ? `${gen(bal.data, 4)} GEN` : "…") : "—"}</span></div>
      <div className="kv"><span className="muted">Clearance credit</span><span>{credit.data != null ? `${gen(credit.data, 4)} GEN` : "…"}</span></div>
      <hr />
      {!w.onNetwork && <button className="item" onClick={async () => { await w.switchNetwork(); }}>Switch to {NETWORK.name}</button>}
      <Link className="item" to="/account" onClick={close}>Credit & account</Link>
      <a className="item" href={LINKS.explorerAddress(w.address)} target="_blank" rel="noreferrer">Address in explorer ↗</a>
      <button className="item" style={{ color: "var(--red)" }} onClick={async () => { close(); await w.disconnect(); }}>Disconnect</button>
    </div>
  );
}

export function WalletModal() {
  const w = useWallet();
  if (!w.modal) return null;
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && w.closeModal()} role="dialog" aria-modal="true" aria-label="Connect a wallet">
      <div className="sheet modal">
        <button className="x-btn" onClick={w.closeModal} aria-label="Close">×</button>
        <h3>Connect a wallet</h3>
        <p className="muted small" style={{ margin: 0 }}>Clearance finds the wallets installed in this browser using EIP-6963, so you choose which one to use.</p>
        {w.providers.length ? (
          <div className="wlist">
            {w.providers.map((p) => (
              <button key={p.info.uuid} className="wopt" onClick={() => w.connect(p)} disabled={w.busy}>
                <img src={p.info.icon || FALLBACK_ICON} alt="" />
                <span><b>{p.info.name}</b><span>{p.info.rdns}</span></span>
              </button>
            ))}
          </div>
        ) : (
          <div className="note warn" style={{ marginTop: 18 }}>
            <div><b>No wallet found.</b> Install a browser wallet that supports EIP-6963 (MetaMask, Rabby, Coinbase Wallet and others), reload this page, and try again.</div>
          </div>
        )}
        <p className="small muted" style={{ marginTop: 14, marginBottom: 0 }}>After connecting you will be asked to use <b>{NETWORK.name}</b> (chain {NETWORK.chainId}). You can disconnect at any time from the wallet menu.</p>
      </div>
    </div>
  );
}

export function NetworkBanner() {
  const w = useWallet();
  if (!w.connected || w.onNetwork) return null;
  return (
    <div className="banner" role="alert">
      <div className="wrap">
        <span><b>Wrong network.</b> Your wallet is on chain {w.chainId ?? "?"}. Switch to {NETWORK.name} (chain {NETWORK.chainId}) to read your account and send transactions.</span>
        <Btn size="sm" variant="brass" onClick={w.switchNetwork} loading={w.busy}>Switch to {NETWORK.name}</Btn>
      </div>
    </div>
  );
}

export function Toasts() {
  const w = useWallet();
  useEffect(() => {
    if (!w.notice) return;
    const t = setTimeout(w.clearNotice, 6500);
    return () => clearTimeout(t);
  }, [w.notice]);
  if (!w.notice) return null;
  return (
    <div className="toasts" aria-live="polite">
      <div className={`toast ${w.notice.tone}`}><span style={{ flex: 1 }}>{w.notice.text}</span><button onClick={w.clearNotice} aria-label="Dismiss">×</button></div>
    </div>
  );
}

// Wrap anything that needs a connected wallet on the right network.
export function NeedWallet({ children, why = "to continue" }) {
  const w = useWallet();
  if (!w.connected) {
    return (
      <div className="note brass">
        <div className="spread" style={{ width: "100%" }}>
          <span>Connect a wallet {why}.</span>
          <Btn size="sm" onClick={w.openModal}>Connect wallet</Btn>
        </div>
      </div>
    );
  }
  if (!w.onNetwork) {
    return (
      <div className="note warn">
        <div className="spread" style={{ width: "100%" }}>
          <span>Your wallet is on the wrong network. Switch to {NETWORK.name} {why}.</span>
          <Btn size="sm" variant="brass" onClick={w.switchNetwork} loading={w.busy}>Switch network</Btn>
        </div>
      </div>
    );
  }
  return children;
}
