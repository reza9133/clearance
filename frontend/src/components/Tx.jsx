import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { SealSpinner } from "./Spinner.jsx";
import { Btn, Stamp } from "./ui.jsx";
import { LINKS } from "../config.js";
import { explain, duration } from "../lib/format.js";

const Ctx = createContext(null);
export const useTx = () => useContext(Ctx);

const END = {
  ok: { tone: "ok", head: "Recorded on Studionet", text: "Validators agreed and the contract accepted the call." },
  refused: { tone: "bad", head: "The contract refused", text: "" },
  no_consensus: { tone: "warn", head: "No agreement", text: "The validators did not agree on one answer, so nothing changed. Nothing was lost: try the same call again." },
  rejected: { tone: "warn", head: "Cancelled in wallet", text: "You rejected the request in your wallet. Nothing was sent." },
  pending: { tone: "warn", head: "Still pending", text: "The network has not decided yet. Check the transaction in the explorer; the page will show the result once it lands." },
  error: { tone: "bad", head: "Could not send", text: "" },
};

export function TxProvider({ children }) {
  const [st, setSt] = useState(null);
  const [, force] = useState(0);

  useEffect(() => {
    if (!st || st.phase === "end") return;
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [st]);

  const run = useCallback(async (opts, fn) => {
    setSt({ ...opts, phase: "wallet", hash: null, started: Date.now() });
    let result;
    try {
      result = await fn((phase, hash) => setSt((s) => (s ? { ...s, phase, hash: hash || s.hash } : s)));
    } catch (e) {
      result = { status: "error", detail: String(e?.shortMessage || e?.message || e), hash: null };
    }
    setSt((s) => (s ? { ...s, phase: "end", result } : s));
    return result;
  }, []);

  const close = () => {
    const done = st?.result;
    const cb = st?.onClose;
    setSt(null);
    cb?.(done);
  };

  return (
    <Ctx.Provider value={{ run }}>
      {children}
      {st && (
        <div className="veil" role="dialog" aria-modal="true" aria-label={st.title}>
          <div className="sheet modal tx">
            {st.phase !== "end" ? <Working st={st} /> : <Ended st={st} close={close} />}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

function Working({ st }) {
  const order = ["wallet", "sent", "decided"];
  const idx = order.indexOf(st.phase);
  const secs = Math.floor((Date.now() - st.started) / 1000);
  const rows = [
    ["Confirm in your wallet", "Approve the call and the network fee."],
    ["Sent to Studionet", "Waiting for the leader validator to pick it up."],
    [st.ai ? "Validators are reading and ruling" : "Validators are agreeing", st.ai ? "A model reads the text and the validators must give the same answer. This can take a minute or two." : "A short round of consensus."],
  ];
  return (
    <>
      <SealSpinner size={104} label="Working" />
      <h3>{st.title}</h3>
      <p className="muted small" style={{ margin: 0 }}>{st.intro}</p>
      <div className="phase-list">
        {rows.map(([t, d], i) => (
          <div key={t} className={`ph ${i < idx ? "done" : i === idx ? "now" : ""}`}>
            <span className="pip" />
            <span>{t}{i === idx && <><br /><span className="small muted" style={{ fontWeight: 400 }}>{d}</span></>}</span>
          </div>
        ))}
      </div>
      <div className="elapsed">{duration(secs)} elapsed{st.hash && <> · <a href={LINKS.explorerTx(st.hash)} target="_blank" rel="noreferrer">follow in explorer</a></>}</div>
    </>
  );
}

function Ended({ st, close }) {
  const r = st.result || {};
  const e = END[r.status] || END.error;
  const text = r.status === "refused" ? explain(r.detail) : r.status === "error" ? explain(r.detail) : e.text;
  return (
    <>
      <div className="big-stamp"><Stamp tone={e.tone} pop>{r.status === "ok" ? "Recorded" : r.status === "refused" ? "Refused" : r.status === "no_consensus" ? "Undetermined" : r.status === "rejected" ? "Cancelled" : r.status === "pending" ? "Pending" : "Error"}</Stamp></div>
      <h3>{e.head}</h3>
      <p style={{ margin: "8px 0 4px" }}>{text}</p>
      {r.status === "ok" && st.okText && <p className="muted small">{st.okText}</p>}
      {r.hash && <p className="small" style={{ margin: "10px 0 0" }}><a href={LINKS.explorerTx(r.hash)} target="_blank" rel="noreferrer">View transaction in the explorer ↗</a></p>}
      <div className="actions" style={{ justifyContent: "center", marginTop: 20 }}>
        <Btn onClick={close}>{r.status === "ok" ? "Done" : "Close"}</Btn>
      </div>
    </>
  );
}
