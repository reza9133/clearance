# Clearance frontend

A multi-page React site for the [Clearance](https://github.com/reza9133/clearance) contract on **GenLayer Studionet**.

| | |
|---|---|
| Contract | `0x399cbe15e18365927fd1E49C5A1d6dBcA89506F1` ([explorer](https://explorer-studio.genlayer.com/address/0x399cbe15e18365927fd1E49C5A1d6dBcA89506F1)) |
| Network | GenLayer Studionet, chain id `61999` (`0xf22f`), RPC `https://studio.genlayer.com/api` |
| Stack | Vite, React 18, react-router (hash routes), `genlayer-js`, `viem` |

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (relative base: GitHub Pages, IPFS or any static host)
npm run preview
```

## Pages

| Route | What it does | Contract calls |
|---|---|---|
| `#/` | Landing page, live counters, newest licences, walkthrough video, deployment card | `stats`, `list_works` |
| `#/registry` | Search and filter every licence, paginated | `list_works` |
| `#/work/:id` | A licence's charter: tiers, bans, terms; ask for a ruling; licensor can retire | `get_work`, `request_clearance`, `retire_work` |
| `#/licensor` | File a draft, add tiers and bans, open it for AI review | `works_of`, `create_work`, `add_tier`, `add_ban`, `open_work`, `retire_work` |
| `#/applicant` | Your rulings: accept an offer or appeal once | `requests_of`, `get_work`, `accept`, `appeal` |
| `#/permits` | Your permits and a lookup for any permit: audit, recheck, true up, settle, release | `permits_of`, `get_permit`, `audit`, `true_up`, `settle`, `release` |
| `#/account` | Credit balance, deposit, withdraw, wallet balance | `credit_of`, `deposit_credit`, `withdraw_credit` |
| `#/ledger` | Solvency proof, counters, deployment details | `solvency`, `stats` |
| `#/docs/:section` | Full documentation (15 chapters) | none |
| `#/demo` | Video walkthrough with chapters and a seekable player | none |

## Wallet (EIP-6963)

`src/lib/wallet.jsx`. The site never touches `window.ethereum`.

* It dispatches `eip6963:requestProvider`, collects `eip6963:announceProvider` events and lists every wallet by name and icon.
* **Connect** uses `eth_requestAccounts` on the chosen provider; the last wallet is restored silently with `eth_accounts` (no popup) unless you disconnected.
* **Disconnect** forgets the wallet, stops listening to it and calls `wallet_revokePermissions` so the wallet drops the permission too.
* **Wrong network:** a banner and a toast say so; one click runs `wallet_switchEthereumChain` and, if the wallet does not know the chain, `wallet_addEthereumChain` with the Studionet settings.
* `accountsChanged`, `chainChanged` and `disconnect` are handled live.
* Every action sits behind `<NeedWallet>`, which asks to connect or switch before showing the form.

## How calls are made (`src/lib/chain.js`)

* **Reads** go straight to the RPC with `genlayer-js`, paced (about one request per 450 ms) and cached for a few seconds, because Studionet allows roughly 60 requests a minute per IP.
* **Writes** use a `genlayer-js` client built with the picked EIP-1193 provider. Studio v0.123 needs fees: the site calls `estimateTransactionFeesForWrite` (plain `estimateTransactionFees` as fallback), sends the transaction, then waits for the `decided` state.
* A call counts as done only if the validators accepted it **and** the execution returned. A reverted call shows the contract's refusal in plain language (`src/lib/format.js` → `explain`); an undetermined call says nothing changed and can be retried.
* Amounts are `bigint` wei end to end; inputs are validated against the contract's bounds before anything is sent.

## Changing the deployment

The contract at the address above is version 1.1.0, the version in this repository (a live end-to-end run against it passed 117 of 117 checks, see `../reports/`). To point the site at another deployment, change `CONTRACT_ADDRESS` there.

Edit `src/config.js` (`CONTRACT_ADDRESS`, links, network). If the contract changes, replace `public/clearance.abi.json` and update the pages that call the changed methods.

## Demo mode

`/?demo=1` swaps the chain layer for an in-memory simulation (`src/lib/demo.js`) with sample data. The wallet code is the real one, so a real wallet still connects and switches network, but nothing is sent. This is what the walkthrough video was recorded against. Leave it from the banner at the top.

## Walkthrough video

`public/demo/clearance-demo.mp4` (960x540, H.264, keyframe every second, index at the front of the file) with `chapters.json` and `poster.jpg`. The player (`src/components/VideoPlayer.jsx`) downloads the whole file (about 6 MB) and plays it from memory, so seeking and chapters work even on hosts that ignore HTTP Range requests (without that, every jump restarts the video at 0:00). It supports click or drag seeking, chapter buttons that play from that moment, speed, fullscreen and keyboard keys. To re-record it see `tools/record-demo/README.md`.

## Design notes

Light, engraved-certificate look: cool porcelain paper, ink navy, GenLayer cobalt `#110FFF` and a brass accent. The logo, spinner and permit specimen are drawn from the same hypotrochoid guilloche generator (`src/components/Guilloche.jsx`), so the security pattern is the brand. GenLayer's logo and symbol come from the official media kit (`public/brand/`).
