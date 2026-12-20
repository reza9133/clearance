// Everything that points at the deployment lives here.
export const CONTRACT_ADDRESS = "0x399cbe15e18365927fd1E49C5A1d6dBcA89506F1";

export const LINKS = {
  github: "https://github.com/reza9133/clearance",
  x: "https://x.com/amirhp771",
  explorerContract: `https://explorer-studio.genlayer.com/address/${CONTRACT_ADDRESS}`,
  explorerTx: (hash) => `https://explorer-studio.genlayer.com/transactions/${hash}`,
  explorerAddress: (a) => `https://explorer-studio.genlayer.com/address/${a}`,
  genlayer: "https://genlayer.com",
  docs: "https://docs.genlayer.com",
};

export const NETWORK = {
  name: "GenLayer Studionet",
  chainId: 61999,
  chainIdHex: "0xf22f",
  rpc: "https://studio.genlayer.com/api",
  explorer: "https://explorer-studio.genlayer.com",
  currency: { name: "GEN Token", symbol: "GEN", decimals: 18 },
};

// Bounds enforced by the contract (contracts/clearance.py)
export const LIMITS = {
  title: [3, 80],
  description: [20, 400],
  credit: [3, 80],
  tierName: [3, 40],
  scope: [12, 300],
  ban: [8, 200],
  use: [20, 500],
  argument: [10, 400],
  maxTiers: 4,
  maxBans: 5,
  minTerm: 120,
  maxTerm: 366 * 86400,
  minCure: 180,
  maxCure: 30 * 86400,
  minDepositWei: 10n ** 15n,
  maxRechecks: 3,
  maxCures: 2,
  auditGap: 60,
  offerTtl: 3 * 86400,
};

// Demo mode (simulated chain, used for the walkthrough video): open the site with ?demo=1
export const DEMO =
  typeof window !== "undefined" &&
  (new URLSearchParams(window.location.search).get("demo") === "1" ||
    window.sessionStorage?.getItem("clearance.demo") === "1");
if (DEMO && typeof window !== "undefined") window.sessionStorage?.setItem("clearance.demo", "1");
