import { useId } from "react";
import { rosettePaths } from "./Guilloche.jsx";

const ROS = rosettePaths({ R: 100, r: 37, d: 62, turns: 37, steps: 420, copies: 2, spread: 0.7 });

/*
 * The Clearance mark: an engraved rosette (the permit's security pattern) inside an open ring, with a brass
 * tick passing through the opening: a ring that lets one thing through.
 */
export function LogoMark({ size = 40 }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="-60 -60 120 120" role="img" aria-label="Clearance">
      <defs>
        <clipPath id={`c${id}`}><circle r="40" /></clipPath>
      </defs>
      <circle r="52" fill="#fcfcfe" stroke="#0c1030" strokeWidth="1.2" />
      <circle r="49" fill="none" stroke="#110fff" strokeOpacity=".35" strokeWidth=".8" />
      <g clipPath={`url(#c${id})`} transform="scale(.4)" fill="none" stroke="#110fff" strokeWidth="1.1" strokeOpacity=".5">
        {ROS.map((d, i) => <path key={i} d={d} />)}
      </g>
      <path d="M 34.6 -20 A 40 40 0 1 0 34.6 20" fill="none" stroke="#110fff" strokeWidth="9" strokeLinecap="round" />
      <path d="M -14 2 L -3 14 L 24 -15" fill="none" stroke="#9c7a2c" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Logo({ size = 40, text = true }) {
  return (
    <span className="brand">
      <LogoMark size={size} />
      {text && (
        <span>
          <span className="word">Clearance</span>
          <span className="sub">Rights desk on GenLayer</span>
        </span>
      )}
    </span>
  );
}
