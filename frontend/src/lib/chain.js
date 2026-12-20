import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { CONTRACT_ADDRESS } from "../config.js";

/*
 * The real adapter: reads go straight to Studionet's JSON-RPC (paced and cached: Studionet allows roughly
 * 60 requests a minute per IP), writes go through the wallet the person picked via EIP-6963.
 */

const readClient = createClient({ chain: studionet });

// ---- paced, cached reads --------------------------------------------------------------------------------------
const GAP_MS = 450;
const TTL_MS = 6000;
let chainTail = Promise.resolve();
let lastRun = 0;
const cache = new Map();
let epoch = 0;

export function invalidate() {
  epoch += 1;
  cache.clear();
}

function paced(task) {
  const run = chainTail.then(async () => {
    const wait = lastRun + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRun = Date.now();
    return task();
  });
  chainTail = run.catch(() => {});
  return run;
}

async function view(functionName, args = [], { fresh = false } = {}) {
  const key = `${functionName}:${JSON.stringify(args, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`;
  const hit = cache.get(key);
  if (!fresh && hit && hit.epoch === epoch && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = paced(() => readClient.readContract({ address: CONTRACT_ADDRESS, functionName, args })).then(
    (raw) => raw,
    (err) => {
      cache.delete(key);
      throw err;
    },
  );
  cache.set(key, { at: Date.now(), epoch, promise });
  return promise;
}

const json = async (fn, args, opts) => {
  const raw = await view(fn, args, opts);
  return typeof raw === "string" ? JSON.parse(raw) : raw;
};

export const reads = {
  stats: (o) => json("stats", [], o),
  solvency: (o) => json("solvency", [], o),
  listWorks: (offset = 0, limit = 20, o) => json("list_works", [offset, limit], o),
  getWork: (id, o) => json("get_work", [Number(id)], o),
  getRequest: (id, o) => json("get_request", [Number(id)], o),
  getPermit: (id, o) => json("get_permit", [Number(id)], o),
  worksOf: (who, offset = 0, limit = 20, o) => json("works_of", [who, offset, limit], o),
  requestsOf: (who, offset = 0, limit = 20, o) => json("requests_of", [who, offset, limit], o),
  permitsOf: (who, offset = 0, limit = 20, o) => json("permits_of", [who, offset, limit], o),
  creditOf: async (who, o) => BigInt(String(await view("credit_of", [who], o)).trim()),
  walletBalance: async (wallet) => {
    const hex = await wallet.provider.request({ method: "eth_getBalance", params: [wallet.address, "latest"] });
    return BigInt(hex);
  },
};

// ---- receipts -------------------------------------------------------------------------------------------------
const leaderOf = (tx) => {
  const cd = tx?.consensus_data ?? tx?.consensusData;
  let l = cd?.leader_receipt ?? cd?.leaderReceipt;
  if (Array.isArray(l)) l = l[0];
  return l && typeof l === "object" ? l : {};
};

function decodedText(v) {
  if (typeof v !== "string") return "";
  try {
    const bin = atob(v);
    return bin.slice(1);
  } catch {
    return v;
  }
}

export function refusalText(tx) {
  const l = leaderOf(tx);
  const parts = [];
  const r = l.result;
  if (r && typeof r === "object") {
    parts.push(String(r.payload ?? ""));
    if (r.raw) parts.push(decodedText(r.raw));
  } else if (typeof r === "string") {
    parts.push(decodedText(r));
  }
  const vm = l.genvm_result ?? l.genvmResult;
  if (vm && typeof vm === "object") parts.push(String(vm.stderr ?? ""), String(vm.stdout ?? ""));
  parts.push(String(l.error ?? ""));
  return parts.filter(Boolean).join(" | ").slice(0, 600);
}

export function readOutcome(tx) {
  const statusName = String(tx?.statusName ?? tx?.status_name ?? tx?.status ?? "").toUpperCase();
  const agreed = statusName === "ACCEPTED" || statusName === "FINALIZED";
  if (!agreed) return { status: "no_consensus", detail: statusName || "unknown" };
  const l = leaderOf(tx);
  const execution = l.execution_result ?? l.executionResult;
  const name = tx?.txExecutionResultName ?? tx?.tx_execution_result_name;
  if (execution === "SUCCESS" || (execution == null && name === "FINISHED_WITH_RETURN")) return { status: "ok", detail: "" };
  return { status: "refused", detail: refusalText(tx) };
}

// ---- writes ---------------------------------------------------------------------------------------------------
const writers = new Map();
function writerFor(wallet) {
  const key = `${wallet.address}`.toLowerCase();
  const hit = writers.get(key);
  if (hit && hit.provider === wallet.provider) return hit.client;
  const client = createClient({ chain: studionet, account: wallet.address, provider: wallet.provider });
  writers.set(key, { provider: wallet.provider, client });
  return client;
}

const errText = (e) => String(e?.shortMessage || e?.details || e?.message || e || "unknown error");
const userRejected = (e) => e?.code === 4001 || /user rejected|user denied|rejected the request/i.test(errText(e));

export async function write(wallet, functionName, args = [], { value = 0n, onPhase = () => {} } = {}) {
  const client = writerFor(wallet);
  onPhase("wallet");
  const pick = (e) => (e ? { distribution: e.distribution, messageAllocations: e.messageAllocations, feeValue: e.feeValue } : undefined);
  let fees;
  try {
    fees = pick(await client.estimateTransactionFeesForWrite({ address: CONTRACT_ADDRESS, functionName, args, value }));
  } catch {
    // A call that would revert cannot be simulated; the plain estimate still lets the refusal reach consensus.
    try {
      fees = pick(await client.estimateTransactionFees());
    } catch {
      fees = undefined;
    }
  }
  let hash;
  try {
    hash = await client.writeContract({ address: CONTRACT_ADDRESS, functionName, args, value, ...(fees ? { fees } : {}) });
  } catch (e) {
    return { status: userRejected(e) ? "rejected" : "error", detail: errText(e), hash: null };
  }
  onPhase("sent", hash);
  invalidate();
  let tx;
  for (let round = 0; round < 4; round++) {
    try {
      tx = await client.waitForTransactionReceipt({ hash, waitUntil: "decided", interval: 4000, retries: 150, fullTransaction: true });
      break;
    } catch (e) {
      if (round === 3) return { status: "pending", detail: errText(e), hash };
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  onPhase("decided", hash);
  invalidate();
  return { ...readOutcome(tx), hash };
}

export const mode = "live";
