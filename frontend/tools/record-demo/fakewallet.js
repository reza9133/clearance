(() => {
  const listeners = {};
  const state = { chain: "0x1", accounts: [], connected: false };
  const ADDR = "0x9b1c3d5e7f20a4b6c8d0e2f4a6b8c0d2e4f6a8b1";
  const emit = (ev, data) => (listeners[ev] || []).forEach((f) => { try { f(data); } catch (e) {} });
  const provider = {
    isFake: true,
    async request({ method, params }) {
      if (window.__walletLog) window.__walletLog.push(method);
      switch (method) {
        case "eth_requestAccounts": state.connected = true; state.accounts = [ADDR]; emit("accountsChanged", state.accounts); return state.accounts;
        case "eth_accounts": return state.connected ? state.accounts : [];
        case "eth_chainId": return state.chain;
        case "net_version": return String(parseInt(state.chain, 16));
        case "wallet_switchEthereumChain":
          if (params[0].chainId === "0xf22f" && !window.__chainAdded) { const e = new Error("Unrecognized chain ID"); e.code = 4902; throw e; }
          state.chain = params[0].chainId; emit("chainChanged", state.chain); return null;
        case "wallet_addEthereumChain": window.__chainAdded = true; state.chain = params[0].chainId; emit("chainChanged", state.chain); return null;
        case "wallet_revokePermissions": state.connected = false; state.accounts = []; emit("accountsChanged", []); return null;
        case "eth_getBalance": return "0xad78ebc5ac6200000";
        default: throw new Error("unsupported " + method);
      }
    },
    on(ev, f) { (listeners[ev] ||= []).push(f); },
    removeListener(ev, f) { listeners[ev] = (listeners[ev] || []).filter((x) => x !== f); },
  };
  const info = { uuid: "350670db-19fa-4704-a166-e52e178b59d2", name: "Demo Wallet", rdns: "io.demo.wallet", icon: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#f6851b"/><path d="M6 22l4-12 6 7 6-7 4 12z" fill="#fff"/></svg>') };
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
})();
