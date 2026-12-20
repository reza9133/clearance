import { formatEther, parseEther } from "viem";

export const short = (a, l = 6, r = 4) => (a && a.length > l + r + 2 ? `${a.slice(0, l)}…${a.slice(-r)}` : a || "");
export const isZero = (a) => !a || /^0x0+$/i.test(a);

export function gen(wei, max = 6) {
  try {
    const s = formatEther(BigInt(wei));
    const [i, f = ""] = s.split(".");
    const frac = f.slice(0, max).replace(/0+$/, "");
    return frac ? `${i}.${frac}` : i;
  } catch {
    return "0";
  }
}
export const genLabel = (wei, max) => `${gen(wei, max)} GEN`;

export function toWei(text) {
  const t = String(text ?? "").trim();
  if (!/^\d+(\.\d{1,18})?$/.test(t)) throw new Error("Enter a plain decimal amount such as 0.05");
  return parseEther(t);
}

export function duration(secs) {
  secs = Math.max(0, Math.floor(Number(secs)));
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (d) return h ? `${d}d ${h}h` : `${d}d`;
  if (h) return m ? `${h}h ${m}m` : `${h}h`;
  if (m) return s && m < 5 ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}

export const nowSec = () => Math.floor(Date.now() / 1000);

export function dateTime(sec) {
  if (!sec) return "—";
  return new Date(Number(sec) * 1000).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
export function dateOnly(sec) {
  if (!sec) return "—";
  return new Date(Number(sec) * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
export function ago(sec) {
  if (!sec) return "—";
  const d = nowSec() - Number(sec);
  if (d < 5) return "just now";
  if (d < 0) return `in ${duration(-d)}`;
  return `${duration(d)} ago`;
}
export function until(sec) {
  const d = Number(sec) - nowSec();
  return d > 0 ? duration(d) : "now";
}

export function pad(n, w = 4) {
  return String(n).padStart(w, "0");
}

export const sameAddr = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

// Plain-language text for the contract's refusal reasons and common transport errors.
export function explain(detail) {
  const t = String(detail || "").toLowerCase();
  const map = [
    ["not enough credit", "Your credit balance is too low. Deposit GEN on the Account page first."],
    ["audited too recently", "This permit was audited less than a minute ago. Wait a moment and try again."],
    ["cure time is still running", "The cure window is still open, so the permit cannot be settled yet."],
    ["the cure time is over", "The cure window has closed. Anyone can now settle the permit."],
    ["term has not ended", "The permit's term is not over yet."],
    ["the term is over", "The term is over. Call release to return the deposit."],
    ["only the licensor", "Only the licensor of this work can do that."],
    ["licensor cannot clear their own", "A licensor cannot request clearance for their own work."],
    ["only the applicant", "Only the applicant who filed this request can do that."],
    ["only the permit holder", "Only the permit holder can do that."],
    ["appealed once", "This ruling was already appealed once."],
    ["has expired", "This ruling has expired (offers live for 3 days)."],
    ["no rechecks left", "All three rechecks for this flag are used up."],
    ["not open", "This licence is not open."],
    ["terms are fixed", "The terms are fixed once a licence is open."],
    ["already in the licence", "That entry is already part of the licence."],
    ["at most 4 tiers", "A licence holds at most 4 tiers."],
    ["at most 5 banned", "A licence holds at most 5 banned uses."],
    ["add at least one tier", "Add at least one tier before opening the licence."],
    ["public http", "The use page must be a public http(s) link."],
    ["nothing to withdraw", "There is no credit to withdraw."],
    ["no offer to accept", "There is no offer to accept on this request."],
    ["no over-tier flag", "There is no OVER_TIER flag to true up."],
    ["not flagged", "This permit is not flagged."],
    ["only an active permit", "Only an active permit can be released."],
    ["permit is closed", "This permit is already closed."],
    ["rejected", "You rejected the request in your wallet."],
    ["user denied", "You rejected the request in your wallet."],
    ["429", "The node is rate limiting this browser. Wait a few seconds and retry."],
    ["failed to fetch", "Could not reach Studionet. Check your connection and try again."],
  ];
  for (const [needle, text] of map) if (t.includes(needle)) return text;
  return detail ? String(detail).slice(0, 280) : "The contract refused the call.";
}

export const VERDICTS = {
  WITHIN: { tone: "ok", text: "Within what was bought" },
  ABSENT: { tone: "ok", text: "Work not on the page" },
  UNCLEAR: { tone: "mute", text: "Reading proves nothing" },
  DARK: { tone: "mute", text: "Page unreadable" },
  OVER_TIER: { tone: "bad", text: "Needs a dearer tier" },
  OUTSIDE: { tone: "bad", text: "Banned or unsold use" },
  NO_CREDIT: { tone: "bad", text: "Credit line missing" },
  TAMPERED: { tone: "bad", text: "Page addresses the model" },
};
