import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { WalletProvider } from "./lib/wallet.jsx";
import { TxProvider } from "./components/Tx.jsx";
import App from "./App.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <HashRouter>
      <WalletProvider>
        <TxProvider>
          <App />
        </TxProvider>
      </WalletProvider>
    </HashRouter>
  </React.StrictMode>,
);
