import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { NETWORK } from "../config.js";

/*
 * EIP-6963 multi-wallet discovery.
 * The page listens for `eip6963:announceProvider`, asks wallets to announce themselves with
 * `eip6963:requestProvider`, lets the person pick one, and talks to that provider only
 * (never to window.ethereum, which any wallet can overwrite).
 */

const Ctx = createContext(null);
export const useWallet = () => useContext(Ctx);

const KEY_LAST = "clearance.wallet.rdns";
const KEY_OFF = "clearance.wallet.off";

const hexToInt = (h) => (typeof h === "string" ? parseInt(h, 16) : Number(h));

export function WalletProvider({ children }) {
  const [providers, setProviders] = useState([]); // [{info, provider}]
  const [active, setActive] = useState(null); // {info, provider}
  const [address, setAddress] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null); // {tone, text}
  const [modal, setModal] = useState(false);
  const activeRef = useRef(null);
  activeRef.current = active;

  const say = useCallback((tone, text) => setNotice({ tone, text, at: Date.now() }), []);

  // ---- discovery
  useEffect(() => {
    const seen = new Map();
    const onAnnounce = (event) => {
      const detail = event.detail;
      if (!detail?.info?.uuid || !detail?.provider) return;
      if (seen.has(detail.info.uuid)) return;
      seen.set(detail.info.uuid, detail);
      setProviders(Array.from(seen.values()));
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    // some wallets announce late: ask once more
    const t = setTimeout(() => window.dispatchEvent(new Event("eip6963:requestProvider")), 800);
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      clearTimeout(t);
    };
  }, []);

  // ---- subscribe to the active provider's events
  useEffect(() => {
    if (!active) return;
    const p = active.provider;
    const onAccounts = (accts) => {
      if (!accts || !accts.length) {
        setAddress(null);
        setActive(null);
        localStorage.removeItem(KEY_LAST);
        say("warn", "The wallet has no account connected to this site any more.");
      } else {
        setAddress(accts[0]);
        say("info", `Account changed to ${accts[0].slice(0, 6)}…${accts[0].slice(-4)}`);
      }
    };
    const onChain = (id) => setChainId(hexToInt(id));
    const onDisconnect = () => {
      setAddress(null);
      setActive(null);
    };
    p.on?.("accountsChanged", onAccounts);
    p.on?.("chainChanged", onChain);
    p.on?.("disconnect", onDisconnect);
    return () => {
      p.removeListener?.("accountsChanged", onAccounts);
      p.removeListener?.("chainChanged", onChain);
      p.removeListener?.("disconnect", onDisconnect);
    };
  }, [active, say]);

  // ---- silent reconnect to the wallet used last time (no popup: eth_accounts only)
  useEffect(() => {
    if (active || localStorage.getItem(KEY_OFF) === "1") return;
    const last = localStorage.getItem(KEY_LAST);
    if (!last) return;
    const found = providers.find((p) => p.info.rdns === last);
    if (!found) return;
    (async () => {
      try {
        const accts = await found.provider.request({ method: "eth_accounts" });
        if (accts?.length) {
          const cid = await found.provider.request({ method: "eth_chainId" });
          setActive(found);
          setAddress(accts[0]);
          setChainId(hexToInt(cid));
        }
      } catch {
        /* ignore */
      }
    })();
  }, [providers, active]);

  const connect = useCallback(
    async (entry) => {
      setBusy(true);
      try {
        const accts = await entry.provider.request({ method: "eth_requestAccounts" });
        if (!accts?.length) throw new Error("The wallet returned no account.");
        const cid = await entry.provider.request({ method: "eth_chainId" });
        setActive(entry);
        setAddress(accts[0]);
        setChainId(hexToInt(cid));
        localStorage.setItem(KEY_LAST, entry.info.rdns);
        localStorage.removeItem(KEY_OFF);
        setModal(false);
        if (hexToInt(cid) !== NETWORK.chainId) {
          say("warn", `Connected to ${entry.info.name}, but it is on the wrong network. Switch to ${NETWORK.name} to send transactions.`);
        } else {
          say("ok", `Connected with ${entry.info.name}.`);
        }
        return true;
      } catch (e) {
        const rejected = e?.code === 4001 || /reject|denied/i.test(e?.message || "");
        say("bad", rejected ? "Connection request was rejected in the wallet." : `Could not connect: ${e?.message || e}`);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [say],
  );

  const disconnect = useCallback(async () => {
    const cur = activeRef.current;
    // EIP-2255: really revoke the site's permission where the wallet supports it.
    try {
      await cur?.provider?.request?.({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    } catch {
      /* wallets without the method simply forget the site on our side */
    }
    localStorage.removeItem(KEY_LAST);
    localStorage.setItem(KEY_OFF, "1");
    setActive(null);
    setAddress(null);
    setChainId(null);
    say("info", "Wallet disconnected. This site no longer sees your account.");
  }, [say]);

  const switchNetwork = useCallback(async () => {
    const cur = activeRef.current;
    if (!cur) return false;
    const p = cur.provider;
    setBusy(true);
    try {
      try {
        await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: NETWORK.chainIdHex }] });
      } catch (e) {
        if (e?.code === 4902 || e?.code === -32603 || /unrecognized|not added|unknown chain/i.test(e?.message || "")) {
          await p.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: NETWORK.chainIdHex,
                chainName: NETWORK.name,
                nativeCurrency: NETWORK.currency,
                rpcUrls: [NETWORK.rpc],
                blockExplorerUrls: [NETWORK.explorer],
              },
            ],
          });
        } else {
          throw e;
        }
      }
      const cid = await p.request({ method: "eth_chainId" });
      setChainId(hexToInt(cid));
      if (hexToInt(cid) === NETWORK.chainId) say("ok", `Switched to ${NETWORK.name}.`);
      return hexToInt(cid) === NETWORK.chainId;
    } catch (e) {
      const rejected = e?.code === 4001 || /reject|denied/i.test(e?.message || "");
      say("bad", rejected ? "Network switch was rejected in the wallet." : `Could not switch network: ${e?.message || e}`);
      return false;
    } finally {
      setBusy(false);
    }
  }, [say]);

  const value = useMemo(
    () => ({
      providers,
      active,
      provider: active?.provider || null,
      walletInfo: active?.info || null,
      address,
      chainId,
      onNetwork: chainId === NETWORK.chainId,
      connected: !!address,
      busy,
      notice,
      clearNotice: () => setNotice(null),
      modal,
      openModal: () => setModal(true),
      closeModal: () => setModal(false),
      connect,
      disconnect,
      switchNetwork,
      say,
    }),
    [providers, active, address, chainId, busy, notice, modal, connect, disconnect, switchNetwork, say],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
