import { useCallback, useEffect, useRef, useState } from "react";
import { MiniSpin } from "./Spinner.jsx";
import { LINKS } from "../config.js";
import { short } from "../lib/format.js";

export function Btn({ children, loading, disabled, variant = "", size = "", as, ...rest }) {
  const cls = `btn ${variant} ${size}`.trim();
  const Tag = as || "button";
  return (
    <Tag className={cls} disabled={disabled || loading} {...rest}>
      {loading && <MiniSpin />}
      {children}
    </Tag>
  );
}

export function Field({ label, hint, help, error, children }) {
  return (
    <label className="field">
      <span className="lab"><span>{label}</span>{hint && <span className="hint">{hint}</span>}</span>
      {children}
      {error ? <div className="err">{error}</div> : help ? <div className="help">{help}</div> : null}
    </label>
  );
}

export function Count({ value, range }) {
  const n = String(value || "").trim().length;
  const ok = n >= range[0] && n <= range[1];
  return <span style={{ color: n === 0 || ok ? undefined : "var(--red)" }}>{n}/{range[1]} · min {range[0]}</span>;
}

export function SectionHead({ title, aside }) {
  return (
    <div className="sec-head">
      <h2>{title}</h2>
      <span className="fill" />
      {aside && <span className="aside">{aside}</span>}
    </div>
  );
}

export function Stamp({ tone = "", pop, children }) {
  return <span className={`stamp ${tone} ${pop ? "pop" : ""}`}>{children}</span>;
}

export function Note({ tone = "", children }) {
  return <div className={`note ${tone}`}><div>{children}</div></div>;
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <h4>{title}</h4>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function CopyBtn({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="copy"
      type="button"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); } catch { /* clipboard may be blocked */ }
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function Addr({ value, full = false, link = true }) {
  if (!value) return <span className="muted">—</span>;
  const text = full ? value : short(value);
  return (
    <span className="addr">
      {link ? <a href={LINKS.explorerAddress(value)} target="_blank" rel="noreferrer">{text}</a> : text}
      <CopyBtn text={value} />
    </span>
  );
}

// useQuery: run an async loader, expose {data, error, loading, reload}.
export function useQuery(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: enabled });
  const tick = useRef(0);
  const run = useCallback(async () => {
    const my = ++tick.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loader();
      if (my === tick.current) setState({ data, error: null, loading: false });
    } catch (e) {
      if (my === tick.current) setState({ data: undefined, error: e, loading: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    if (enabled) run();
    else setState({ data: undefined, error: null, loading: false });
  }, [run, enabled]);
  return { ...state, reload: run };
}

export function ErrorNote({ error, retry }) {
  const msg = String(error?.shortMessage || error?.message || error || "Something went wrong");
  const limited = /429|rate/i.test(msg);
  return (
    <div className="note bad">
      <div>
        <b>{limited ? "Studionet is rate limiting this browser." : "Could not read from the network."}</b>{" "}
        {limited ? "Wait a few seconds, then try again." : msg.slice(0, 240)}
        {retry && <> <button className="link-btn" onClick={retry}>Try again</button></>}
      </div>
    </div>
  );
}

export function useTicker(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function useCountUp(target, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf, start;
    const to = Number(target) || 0;
    const step = (t) => {
      start ??= t;
      const k = Math.min(1, (t - start) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
