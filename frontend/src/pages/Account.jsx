import { useState } from "react";
import { reads, write } from "../lib/api.js";
import { useWallet } from "../lib/wallet.jsx";
import { useTx } from "../components/Tx.jsx";
import { Addr, Btn, ErrorNote, Field, Note, SectionHead, useQuery } from "../components/ui.jsx";
import { NeedWallet } from "../components/WalletUI.jsx";
import { Loading } from "../components/Spinner.jsx";
import { gen, toWei } from "../lib/format.js";
import { NETWORK } from "../config.js";

export default function Account() {
  return (
    <>
      <h1 className="page-title" style={{ fontSize: "clamp(36px,5vw,58px)" }}>Credit & account</h1>
      <p className="lede">Everything inside Clearance is paid from one credit balance: filing fees, permits, deposits and audit stakes. Deposit GEN once, spend it across every desk, and withdraw what is left whenever you want.</p>
      <NeedWallet why="to manage your credit"><AccountBody /></NeedWallet>
    </>
  );
}

function AccountBody() {
  const w = useWallet();
  const tx = useTx();
  const q = useQuery(async () => ({ credit: await reads.creditOf(w.address, { fresh: true }), balance: await reads.walletBalance(w) }), [w.address, w.chainId]);
  const [amt, setAmt] = useState("0.5");
  let wei = null;
  try { wei = toWei(amt); } catch { /* */ }
  const tooMuch = wei != null && q.data && wei > q.data.balance;

  const deposit = () => tx.run({ title: "Depositing credit", intro: "The deposit method is plain code and never reverts, so attached GEN cannot get stuck.", okText: "Your credit balance is updated.", onClose: q.reload }, (onPhase) => write(w, "deposit_credit", [], { value: wei, onPhase }));
  const withdraw = () => tx.run({ title: "Withdrawing credit", intro: "All of your credit is sent back to your wallet.", okText: "Credit sent to your wallet.", onClose: q.reload }, (onPhase) => write(w, "withdraw_credit", [], { onPhase }));

  if (q.loading && !q.data) return <Loading text="Counting your credit…" />;
  if (q.error) return <ErrorNote error={q.error} retry={q.reload} />;
  return (
    <>
          <div className="split">
            <div className="stack">
              <div className="sheet">
                <div className="grid g2">
                  <div><div className="muted small">Clearance credit</div><div style={{ fontFamily: "var(--display)", fontSize: 46, lineHeight: 1.1 }}>{gen(q.data.credit)} <span style={{ fontSize: 20 }}>GEN</span></div></div>
                  <div><div className="muted small">Wallet balance</div><div style={{ fontFamily: "var(--display)", fontSize: 46, lineHeight: 1.1 }}>{gen(q.data.balance, 4)} <span style={{ fontSize: 20 }}>GEN</span></div></div>
                </div>
              </div>
              <div className="sheet">
                <h3>Deposit</h3>
                <Field label="Amount" error={amt && wei == null ? "Enter a decimal amount such as 0.5" : tooMuch ? "That is more than your wallet balance." : ""} help="You will be asked to attach this amount to the transaction.">
                  <div className="unit-in"><input type="text" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /><span className="u">GEN</span></div>
                </Field>
                <div className="row" style={{ marginBottom: 14 }}>{["0.1", "0.5", "1", "5"].map((v) => <button key={v} className="chip" style={{ border: 0, cursor: "pointer" }} onClick={() => setAmt(v)}>{v} GEN</button>)}</div>
                <Btn disabled={!wei || wei <= 0n || tooMuch} onClick={deposit}>Deposit credit</Btn>
              </div>
              <div className="sheet">
                <h3>Withdraw</h3>
                <p className="muted">Withdrawing sends your whole credit balance back to your wallet. Deposits locked behind live permits are not part of it; they return when the permit is released.</p>
                <Btn variant="ghost" disabled={q.data.credit <= 0n} onClick={withdraw}>Withdraw {gen(q.data.credit)} GEN</Btn>
              </div>
            </div>
            <div className="stack">
              <h4>Your account</h4>
              <p className="addr" style={{ wordBreak: "break-all", margin: 0 }}>{w.address}</p>
              <p className="small muted">Connected with {w.walletInfo?.name}. Network: {NETWORK.name}.</p>
              <Note>Need test GEN? Studionet tokens come from the GenLayer faucet in the Studio. Studionet is a test network: balances have no real-world value.</Note>
              <Note tone="brass">Every write call also pays a small network fee that the wallet shows before you confirm.</Note>
            </div>
          </div>
    </>
  );
}
