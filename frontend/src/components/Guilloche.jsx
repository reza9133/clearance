import { useMemo } from "react";

// Hypotrochoid: the curve family behind banknote engraving. Several phase-shifted copies make a rosette.
export function rosettePaths({ R = 100, r = 37, d = 62, turns = 37, steps = 760, copies = 3, spread = 0.5, cx = 0, cy = 0 }) {
  const out = [];
  for (let c = 0; c < copies; c++) {
    const dd = d + (c - (copies - 1) / 2) * spread * 6;
    let p = "";
    const total = Math.PI * 2 * turns;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * total;
      const x = (R - r) * Math.cos(t) + dd * Math.cos(((R - r) / r) * t);
      const y = (R - r) * Math.sin(t) - dd * Math.sin(((R - r) / r) * t);
      p += (i ? "L" : "M") + (cx + x).toFixed(1) + " " + (cy + y).toFixed(1);
    }
    out.push(p);
  }
  return out;
}

export function Rosette({ size = 200, stroke = "#110FFF", width = 0.6, opacity = 1, params, className = "", draw = false, style }) {
  const paths = useMemo(() => rosettePaths({ R: 100, r: 37, d: 62, turns: 37, steps: 620, copies: 3, ...params }), [params]);
  return (
    <svg viewBox="-130 -130 260 260" width={size} height={size} className={className} style={style} aria-hidden="true" fill="none" stroke={stroke} strokeWidth={width} strokeOpacity={opacity}>
      <g className={draw ? "draw" : ""}>
        {paths.map((d, i) => (
          <path key={i} d={d} pathLength="1" />
        ))}
      </g>
    </svg>
  );
}

// Fine concentric-wave ring used for borders and the permit seal.
export function WaveRing({ r = 90, amp = 3, waves = 48, stroke = "#9C7A2C", width = 0.8 }) {
  let d = "";
  const N = 480;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2;
    const rr = r + amp * Math.sin(waves * t);
    d += (i ? "L" : "M") + (rr * Math.cos(t)).toFixed(1) + " " + (rr * Math.sin(t)).toFixed(1);
  }
  return <path d={d + "Z"} fill="none" stroke={stroke} strokeWidth={width} />;
}
