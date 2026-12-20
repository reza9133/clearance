import { useId } from "react";
import { rosettePaths } from "./Guilloche.jsx";

const P = rosettePaths({ R: 100, r: 37, d: 62, turns: 37, steps: 380, copies: 2, spread: 0.8 });
const Q = rosettePaths({ R: 100, r: 29, d: 70, turns: 29, steps: 380, copies: 1 });

/* The seal press: two counter-rotating engraved rosettes, a dashed ring that sweeps, and the GenLayer symbol breathing in the middle. */
export function SealSpinner({ size = 88, label }) {
  const id = useId().replace(/:/g, "");
  return (
    <span className="seal-spin" role="status" aria-label={label || "Loading"} style={{ width: size, height: size }}>
      <svg viewBox="-110 -110 220 220" width={size} height={size}>
        <defs><clipPath id={`s${id}`}><circle r="102" /></clipPath></defs>
        <circle r="104" fill="#fcfcfe" stroke="#0c1030" strokeWidth="1.4" />
        <g clipPath={`url(#s${id})`}>
          <g transform="scale(.8)"><g className="r1" fill="none" stroke="#110fff" strokeOpacity=".55" strokeWidth="1.5">{P.map((d, i) => <path key={i} d={d} />)}</g></g>
          <g transform="scale(.62)"><g className="r2" fill="none" stroke="#9c7a2c" strokeOpacity=".75" strokeWidth="1.8">{Q.map((d, i) => <path key={i} d={d} />)}</g></g>
        </g>
        <circle className="ring" r="96" fill="none" stroke="#110fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="90 515" />
        <circle r="38" fill="#fcfcfe" stroke="#0c1030" strokeWidth="1" />
        <g className="sym"><image href={`${import.meta.env.BASE_URL}brand/genlayer-symbol-black.svg`} x="-24" y="-23" width="48" height="45" /></g>
      </svg>
    </span>
  );
}

export function MiniSpin() {
  return <span className="mini-spin" aria-hidden="true" />;
}

export function Loading({ text = "Reading the ledger…", size = 76 }) {
  return (
    <div className="loading">
      <SealSpinner size={size} label={text} />
      <span>{text}</span>
    </div>
  );
}

export function InkLines({ rows = 4 }) {
  return (
    <div className="ink-lines" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => <i key={i} style={{ width: `${92 - i * 11}%` }} />)}
    </div>
  );
}
