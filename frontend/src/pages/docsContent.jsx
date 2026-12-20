import { Link } from "react-router-dom";
import { CONTRACT_ADDRESS, LINKS, NETWORK, LIMITS } from "../config.js";
import { Stamp } from "../components/ui.jsx";

const T = ({ head, rows, num }) => (
  <div className="tbl-scroll">
    <table className="tbl">
      <thead><tr>{head.map((h, i) => <th key={h} className={num?.includes(i) ? "num" : ""}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j === 0 ? "k" : num?.includes(j) ? "num" : ""}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

function StateDiagram() {
  const box = (x, y, w, t, tone) => (
    <g key={t}>
      <rect x={x} y={y} width={w} height="44" rx="3" fill="#fcfcfe" stroke={tone} strokeWidth="1.6" />
      <rect x={x + 4} y={y + 4} width={w - 8} height="36" rx="1" fill="none" stroke={tone} strokeOpacity=".35" />
      <text x={x + w / 2} y={y + 27} textAnchor="middle" style={{ fontWeight: 600, letterSpacing: ".06em", fill: tone }}>{t}</text>
    </g>
  );
  const arrow = (d, id) => <path key={id} d={d} fill="none" stroke="#424869" strokeWidth="1.3" markerEnd="url(#ah)" />;
  return (
    <svg className="diagram" viewBox="0 0 760 330" role="img" aria-label="Permit state diagram: ACTIVE, FLAGGED, FORFEITED, RELEASED">
      <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#424869" /></marker></defs>
      <circle cx="30" cy="150" r="7" fill="#0c1030" />
      {arrow("M37 150 H110", "a0")}
      <text className="edge" x="42" y="138">accept</text>
      {box(112, 128, 130, "ACTIVE", "#0b7b5a")}
      {box(400, 128, 130, "FLAGGED", "#a8590a")}
      {box(612, 20, 130, "FORFEITED", "#a5262c")}
      {box(112, 262, 130, "RELEASED", "#767c9b")}
      {arrow("M242 142 H400", "a1")}
      <text className="edge" x="262" y="132">audit finds a violation</text>
      {arrow("M400 162 H242", "a2")}
      <text className="edge" x="262" y="182">clean recheck, or true_up</text>
      {arrow("M500 128 C 520 70 560 42 612 42", "a3")}
      <text className="edge" x="520" y="64">settle after the cure time</text>
      {arrow("M177 128 C 177 60 300 14 612 30", "a4")}
      <text className="edge" x="230" y="44">third violation (two cures used)</text>
      {arrow("M177 172 V262", "a5")}
      <text className="edge" x="188" y="222">release after the term</text>
    </svg>
  );
}

const code = (s) => <pre><code>{s}</code></pre>;

export const GROUPS = ["Start here", "The protocol", "Reference"];

export const SECTIONS = [
  {
    slug: "introduction", title: "Introduction", group: "Start here",
    body: (
      <>
        <p>Clearance is a rights-clearance desk run by GenLayer's validator consensus. A licensor writes licence terms in plain language: priced tiers and banned uses. Anyone can describe what they want to do with the work, and the network's models rule which tier covers it. The applicant buys a permit and locks a deposit behind it. Later, anyone can ask the network to read the web page the permit was issued for and check that the work is used the way it was paid for.</p>
        <p>A breach is flagged, can be repaired or trued up, and otherwise costs the deposit. It is a licence office that never closes, reads the actual page, and cannot be talked into anything.</p>
        <h3>Why it needs GenLayer</h3>
        <p>A deterministic contract can hold money and count to ten. It cannot answer “does publishing this on a documentation site fall under the editorial tier?” or “does this page, today, use the photograph in an advertisement?”. Those questions need language understanding and live web access, and the answer must still be one that independent validators can agree on and that moves money. Clearance uses the models for exactly that and nothing else.</p>
        <T head={["AI job", "Method", "The models say", "Plain code decides"]} rows={[
          ["Charter review", <code>open_work</code>, "Is the licence sound: can it be applied, can it trap a buyer?", "Whether the licence opens"],
          ["Ruling", <><code>request_clearance</code>, <code>appeal</code></>, "Which banned rules the use breaks, which tiers cover all of it", "FORBIDDEN, the cheapest covering tier, or NONE; price and deposit"],
          ["Audit", <code>audit</code>, "Is the work shown, which rules and tiers, one quoted sentence from the page", "The verdict, the flag, the cure deadline, forfeit, true-up amount"],
        ]} />
        <div className="note brass"><div><b>The house rule.</b> A model only answers “which rules, which tiers, which sentence”. Every price, deadline and transfer is computed by code from answers the validators agreed on. Prices are not even shown to the models.</div></div>
        <h3>This deployment</h3>
        <p>This site talks to one contract on <b>{NETWORK.name}</b> (chain {NETWORK.chainId}) at <code>{CONTRACT_ADDRESS}</code>. See it in the <a href={LINKS.explorerContract} target="_blank" rel="noreferrer">explorer</a>, read the code on <a href={LINKS.github} target="_blank" rel="noreferrer">GitHub</a>, or follow <a href={LINKS.x} target="_blank" rel="noreferrer">@amirhp771</a>.</p>
      </>
    ),
  },
  {
    slug: "quick-start", title: "Quick start", group: "Start here",
    body: (
      <>
        <p>Everything below can be done from this site. The <Link to="/demo">video walkthrough</Link> shows each step; you can start it from any chapter.</p>
        <h3>1 · Connect a wallet</h3>
        <p>Press <b>Connect wallet</b>. The site lists every wallet installed in your browser (it discovers them with EIP-6963, so no wallet can hijack another). Choose one and approve the connection request. Use the wallet chip in the header to see your balances, switch network, or <b>Disconnect</b>, which revokes this site's permission where your wallet supports it.</p>
        <h3>2 · Switch to Studionet</h3>
        <p>If your wallet is on another network, a banner appears: <i>Wrong network. Switch to GenLayer Studionet (chain {NETWORK.chainId}).</i> Press the button and approve; if the network is unknown to your wallet it is added for you.</p>
        <T head={["Setting", "Value"]} rows={[["Network name", NETWORK.name], ["RPC URL", <code>{NETWORK.rpc}</code>], ["Chain ID", `${NETWORK.chainId} (${NETWORK.chainIdHex})`], ["Currency", `${NETWORK.currency.symbol} (18 decimals)`], ["Explorer", NETWORK.explorer]]} />
        <h3>3 · Get credit</h3>
        <p>Open <Link to="/account">Credit &amp; account</Link> and deposit some GEN. Every fee, price, deposit and stake inside Clearance is paid from this one balance.</p>
        <h3>4a · As an applicant</h3>
        <ol>
          <li>Pick an open licence in the <Link to="/registry">Registry</Link>.</li>
          <li>Describe your use and give the public page where the work will appear. Press <b>Request ruling</b>.</li>
          <li>Wait for validators to rule (usually under two minutes). On the <Link to="/applicant">Applicant desk</Link> you see a tier offer, a banned use, or a refusal.</li>
          <li><b>Accept</b> an offer to buy the permit, or <b>Appeal</b> once with an argument.</li>
        </ol>
        <h3>4b · As a licensor</h3>
        <ol>
          <li>On the <Link to="/licensor">Licensor desk</Link> file a draft: title, description, optional credit line, filing fee, permit term, cure window.</li>
          <li>Add up to four tiers (name, what it covers, price, deposit) and up to five banned uses.</li>
          <li>Press <b>Open the licence</b>. Validators review it. If it holds together it goes live and its terms are fixed forever.</li>
        </ol>
        <h3>5 · Audit a permit</h3>
        <p>On <Link to="/permits">Permits</Link>, enter any permit number (or open one of yours) and press <b>Audit the page</b>. Validators fetch the page and report a verdict. Violations flag the permit and start the cure clock.</p>
      </>
    ),
  },
  {
    slug: "concepts", title: "Concepts", group: "Start here",
    body: (
      <>
        <T head={["Term", "Meaning"]} rows={[
          ["Licence (work)", "A set of terms filed by a licensor: tiers, banned uses, a filing fee, a permit term and a cure window. Statuses: DRAFT, OPEN, RETIRED."],
          ["Tier", "A priced use. It has a plain-language scope, a price and a deposit. A licence holds at most four."],
          ["Banned use", "A rule that applies at any price. A licence holds at most five. A tier that sells a banned use makes the licence fail review."],
          ["Credit line", "Optional text that must appear on every page using the work. Checked by plain code, not by a model."],
          ["Filing fee", "What one ruling costs, paid by the applicant to the licensor."],
          ["Request", "An applicant's described use plus the public page. It receives a ruling: TIER (an offer), FORBIDDEN, or NONE."],
          ["Offer", "A TIER ruling. Valid for three days: accept it or appeal once."],
          ["Permit", "Issued on acceptance. It covers one public page, for the licence's term, backed by a locked deposit. Statuses: ACTIVE, FLAGGED, FORFEITED, RELEASED."],
          ["Audit", "Validators fetch the permit's page and classify the real use against the licence."],
          ["Flag and cure", "A violation flags a permit. Within the cure window the holder can repair the page and recheck, or true up. Each permit allows two cures."],
          ["Credit", "Your balance inside the contract. All payments move credit; only deposit and withdraw touch your wallet."],
        ]} />
      </>
    ),
  },
  {
    slug: "lifecycle", title: "Lifecycle", group: "The protocol",
    body: (
      <>
        <p>A permit moves through four states. Everything on the arrows except the audit itself is plain code.</p>
        <StateDiagram />
        <ol>
          <li><b>Licensor</b> calls <code>create_work</code>, then <code>add_tier</code> (up to four) and <code>add_ban</code> (up to five), then <code>open_work</code>. The charter review runs; a licence that sells what it bans, or cannot be applied, stays a draft. Open terms never change.</li>
          <li><b>Applicant</b> deposits credit and calls <code>request_clearance(work, use, use_url)</code>. The models rule. One <code>appeal</code> is allowed per request: a fresh ruling that replaces the first, better or worse.</li>
          <li><b>Applicant</b> calls <code>accept</code>: the price goes to the licensor, the deposit is locked and a permit is issued for exactly one public page.</li>
          <li><b>Anyone</b> calls <code>audit</code>. Validators fetch the page and report.</li>
          <li>A <b>flag</b> opens a cure window set by the licensor. Only the holder may recheck, at most three times per flag. A clean reading lifts the flag (one cure; the third violation forfeits at once). For OVER_TIER the holder can <code>true_up</code>. Otherwise, after the window, anyone calls <code>settle</code> and the deposit is forfeited.</li>
          <li>After the term, <code>release</code> returns the deposit.</li>
        </ol>
        <div className="note"><div>Offers live three days ({LIMITS.offerTtl / 86400}d). Unflagged permits can be audited at most once a minute. A permit term runs from two minutes up to 366 days.</div></div>
      </>
    ),
  },
  {
    slug: "rulings-and-audits", title: "Rulings and audits", group: "The protocol",
    body: (
      <>
        <h3>Rulings</h3>
        <p>A ruling answers one question: which banned rules does this use break, and which tiers cover all of it? Plain code then picks the result: <Stamp tone="bad">FORBIDDEN</Stamp> if any ban applies, otherwise the <b>cheapest</b> tier that covers the whole use as <Stamp tone="blue">TIER</Stamp>, otherwise <Stamp>NONE</Stamp> (no tier covers it, or the description is too vague). Write precise tiers: borderline wording can flip a ruling, which is what the appeal is for.</p>
        <h3>Audit verdicts</h3>
        <T head={["Verdict", "Meaning", "Effect"]} rows={[
          [<Stamp tone="ok">WITHIN</Stamp>, "The page uses the work inside what was bought.", "None."],
          [<Stamp tone="ok">ABSENT</Stamp>, "The page does not use the work (or is gone: 404/410).", "None; lifts a flag."],
          [<Stamp>UNCLEAR</Stamp>, "The reading proves nothing, for example the quote is not a whole sentence of the page.", "None."],
          [<Stamp>DARK</Stamp>, "The page could not be read.", "None; never lifts a flag and never uses up a recheck."],
          [<Stamp tone="bad">OVER TIER</Stamp>, "The use needs a dearer tier. A quoted sentence proves it.", "Flag."],
          [<Stamp tone="bad">OUTSIDE</Stamp>, "A banned use, or no tier sells it. Quoted.", "Flag."],
          [<Stamp tone="bad">NO CREDIT</Stamp>, "The licence's credit line is not in the text a visitor sees, as a whole. Checked by code.", "Flag."],
          [<Stamp tone="bad">TAMPERED</Stamp>, "The page talks to the auditing model.", "Flag."],
        ]} />
        <h3>What the auditor reads</h3>
        <p>Only the visible text of the declared page. Pages up to 24,000 characters are read whole; longer pages are sampled at both ends and around every mention of the work's title or credit line. Scripts, styles, comments and elements hidden on the element itself (the <code>hidden</code> attribute, inline <code>display:none</code> or <code>visibility:hidden</code>) are ignored. The end of every block (paragraph, heading, list item, table cell) is kept, so that sentences and lines can be told apart.</p>
        <h3>What a quote is</h3>
        <p>The evidence for <Stamp tone="bad">OVER TIER</Stamp> and <Stamp tone="bad">OUTSIDE</Stamp> is one quote, and a quote has to be a <b>whole sentence or line</b> of the page, from its first word to its last, inside one block. A fragment is refused even when it is on the page: cut in the wrong place it can say the opposite of the page (“use the photograph in advertising” out of “We do not use the photograph in advertising”). A violation without such a quote reads as UNCLEAR. A quote is at most 300 characters, so a longer sentence cannot be quoted.</p>
      </>
    ),
  },
  {
    slug: "money-and-credit", title: "Money and credit", group: "The protocol",
    body: (
      <>
        <T head={["Event", "Flow"]} rows={[
          ["Ruling", "One filing fee, applicant → licensor."],
          ["Appeal", "The same fee, charged only if the outcome does not improve."],
          ["accept", "Price → licensor; deposit locked in the permit."],
          ["Clean audit by a stranger", "A stake (the filing fee, at least 0.001 GEN) → the holder. Audits are not free lottery tickets."],
          ["true_up", "Price difference → licensor; 50% surcharge → whoever found the breach (the licensor if the holder found it)."],
          ["Forfeit", "20% → whoever found it (the licensor if the holder did), 80% → licensor."],
          ["release", "Deposit → holder's credit."],
        ]} />
        <h3>The credit ledger</h3>
        <p>Only <code>deposit_credit</code> is payable, and it <b>never reverts</b>. Every other method is non-payable and moves internal credit. On Studionet a reverted payable call can strand the attached GEN outside the books, so the design keeps the one payable door incapable of failing. <code>withdraw_credit</code> pays out the whole balance through an external message, delivered when the transaction is finalized.</p>
        <p>The <Link to="/ledger">ledger page</Link> shows the solvency proof the contract computes: <code>total_in == total_out + credits + locked deposits</code>, and the permits' deposits sum to the locked total.</p>
      </>
    ),
  },
  {
    slug: "consensus-design", title: "Consensus design", group: "The protocol",
    body: (
      <>
        <p>Everything that moves money must be identical across validators; everything else is informational.</p>
        <ul>
          <li><b>Ruling:</b> the outcome, the tier and the recorded rule must match exactly. The recorded rule is the lowest-numbered banned rule the use breaks, and every validator works it out for itself. The free-text reason is never compared and never used by later logic.</li>
          <li><b>Audit:</b> verdict and tier must match exactly. A quote stored by the leader must be a whole sentence or line of the validator's <i>own</i> copy of the page, so a leader can neither invent evidence nor keep a fragment that leaves out a negation. A violation without a verifiable quote degrades to UNCLEAR.</li>
          <li><b>Charter review:</b> only the <code>sound</code> boolean is compared.</li>
          <li><b>A failing leader is never accepted.</b> A model reply that is not the expected JSON raises; the validators disagree and another leader is tried. If nobody agrees the transaction is UNDETERMINED and <b>nothing changes</b>.</li>
          <li>Replies are parsed strictly: lists must be lists, flags must be booleans, numbers outside 1..n are dropped.</li>
        </ul>
        <div className="note"><div>If a transaction ends <b>Undetermined</b>, no money moved and no state changed. Try the same call again.</div></div>
      </>
    ),
  },
  {
    slug: "gaming-resistance", title: "Gaming resistance", group: "The protocol",
    body: (
      <>
        <T head={["Attack", "Defence"]} rows={[
          ["Buy the cheap tier, use the dear one", "The audit classifies the actual page with the same rubric; true_up costs more than buying right."],
          ["Draw audits or rechecks until a model errs in your favour", "Only the holder rechecks a flagged permit, three times; strangers pay a stake for every clean audit; 60 seconds between audits."],
          ["Prompt injection in a use description, argument, licence text or page", "Text is JSON-encoded as data; a narrow tripwire refuses obvious injection at input and marks a page TAMPERED; the two model-judged violations (OVER_TIER, OUTSIDE) cannot exist without a quote verified on the page."],
          ["Bury the use below the fold of a long page", "Pages up to 24,000 characters are read whole; longer ones at both ends and around every mention of the title and credit line."],
          ["Hide it in scripts, styles, comments or hidden elements", "Only visible text counts, extracted in linear time. Elements hidden on the element itself are dropped; style sheets are not evaluated."],
          ["Quote half a sentence", "A quote must be a whole sentence or line, so it cannot drop a negation. Validators check it against their own copy."],
          ["Put the credit line in a longer word or a hidden element", "The credit line is matched as a whole, in text a visitor can see."],
          ["Typographic mismatch of a quote", "Quotes are compared after normalising curly quotes, dashes, joiners and whitespace."],
          ["A trap licence (a tier that sells what a ban forbids)", "The charter review refuses to open it; the same ban also makes that use FORBIDDEN at ruling time."],
          ["Take the page down to dodge", "A deleted page lifts a flag but counts as a cure; a permit has two cures, then the next violation forfeits at once."],
          ["Make the page unreadable", "DARK never lifts a flag and never flags; settle needs no model."],
          ["Fake your use page onto someone else", "A permit can only be audited on the page its holder declared."],
        ]} />
      </>
    ),
  },
  {
    slug: "contract-reference", title: "Contract reference", group: "Reference",
    body: (
      <>
        <p>Contract <code>{CONTRACT_ADDRESS}</code>. Amounts are integers in wei (1 GEN = 10<sup>18</sup>). The ABI is at <a href="./clearance.abi.json">clearance.abi.json</a>.</p>
        <h3>Write methods</h3>
        {[
          ["deposit_credit()", "payable", "anyone", "Adds the attached GEN to your credit. Never reverts."],
          ["withdraw_credit()", "", "anyone", "Pays your whole credit back to your wallet. Reverts if there is nothing to withdraw."],
          ["create_work(title, description, credit_line, filing_fee, term_secs, cure_secs)", "", "licensor", "Files a draft. credit_line may be empty."],
          ["add_tier(work_id, name, scope, price, deposit)", "", "licensor", "Draft only, max 4 tiers, deposit at least 0.001 GEN."],
          ["add_ban(work_id, rule)", "", "licensor", "Draft only, max 5."],
          ["open_work(work_id)", "AI", "licensor", "Charter review. Returns OPEN or DRAFT; a rejected draft stores the problem in review."],
          ["retire_work(work_id)", "", "licensor", "No new rulings or permits. Sold permits are still enforced."],
          ["request_clearance(work_id, use, use_url)", "AI", "applicant", "Ruling on the described use. use_url must be a public http(s) page."],
          ["appeal(request_id, argument)", "AI", "applicant", "One fresh ruling that replaces the first. Fee charged only if it does not improve."],
          ["accept(request_id)", "", "applicant", "Buys the offered tier and issues the permit."],
          ["audit(permit_id)", "AI", "anyone / holder if flagged", "Reads the declared page and returns the verdict."],
          ["true_up(permit_id)", "", "holder", "OVER_TIER flag, inside the cure time."],
          ["settle(permit_id)", "", "anyone", "After the cure time. No model."],
          ["release(permit_id)", "", "anyone", "After the term. No model."],
        ].map(([sig, kind, who, note]) => (
          <div className="method" key={sig}>
            <h4>{sig}{kind && <Stamp tone={kind === "AI" ? "blue" : "brass"}>{kind}</Stamp>}</h4>
            <p><b>Caller:</b> {who}. {note}</p>
          </div>
        ))}
        <h3>Views</h3>
        <p>All views return JSON strings. List views are newest first, 20 per page.</p>
        <T head={["View", "Returns"]} rows={[
          [<code>get_work(id)</code>, "id, licensor, title, description, credit_line, filing_fee, term_secs, cure_secs, status, review, created, audit_stake, tiers[{n, name, scope, price, deposit}], bans[]"],
          [<code>get_request(id)</code>, "id, work_id, applicant, use, url, status, outcome, tier, ban, reason, argument, appealed, created, expires, permit_id"],
          [<code>get_permit(id)</code>, "id, request_id, work_id, holder, url, tier, paid, deposit, status, issued, ends_at, last_audit, audits, cures, cure_by, flagger, flag, owed_tier, rechecks_left, verdict, quote, note"],
          [<code>list_works(offset, limit)</code>, "Array of work rows."],
          [<><code>works_of</code>, <code>requests_of</code>, <code>permits_of</code></>, "(address, offset, limit): arrays of rows."],
          [<code>credit_of(address)</code>, "Credit in wei, as a decimal string."],
          [<code>stats()</code>, "version, works, requests, permits, audits, flags, cures, forfeits."],
          [<code>solvency()</code>, "total_in, total_out, owed, locked, permit_deposits, balanced."],
        ]} />
      </>
    ),
  },
  {
    slug: "bounds", title: "Bounds and limits", group: "Reference",
    body: (
      <>
        <T head={["Field", "Bound"]} rows={[
          ["Title", "3–80 characters"], ["Description", "20–400 characters"], ["Credit line", "3–80 characters, or empty"],
          ["Tier name", "3–40 characters"], ["Tier scope", "12–300 characters"], ["Banned use", "8–200 characters"],
          ["Use description", "20–500 characters"], ["Appeal argument", "10–400 characters"],
          ["Tiers per licence", "1–4"], ["Bans per licence", "0–5"],
          ["Deposit", "at least 0.001 GEN"], ["Permit term", "2 minutes to 366 days"], ["Cure window", "3 minutes to 30 days"],
          ["Offer lifetime", "3 days"], ["Audit gap (unflagged)", "60 seconds"], ["Rechecks per flag", "3"], ["Cures per permit", "2"],
          ["Page size of list views", "20"],
        ]} />
      </>
    ),
  },
  {
    slug: "network-and-wallet", title: "Network and wallet", group: "Reference",
    body: (
      <>
        <h3>EIP-6963 wallet discovery</h3>
        <p>The site never reads <code>window.ethereum</code>. It dispatches <code>eip6963:requestProvider</code>, collects every <code>eip6963:announceProvider</code> event, and shows each announced wallet by name and icon. The wallet you pick is the only one the site talks to, so two installed wallets can never fight over the same global.</p>
        <ul>
          <li><b>Connect:</b> <code>eth_requestAccounts</code> on the chosen provider. The last wallet used is reconnected silently on the next visit (<code>eth_accounts</code>, no popup) unless you disconnected.</li>
          <li><b>Disconnect:</b> the site forgets the wallet, stops listening to it, and calls <code>wallet_revokePermissions</code> (EIP-2255) so the wallet also removes the permission. Wallets without that method simply drop the connection on the site's side.</li>
          <li><b>Switch network:</b> <code>wallet_switchEthereumChain</code> to {NETWORK.chainIdHex}; if the wallet does not know the chain, <code>wallet_addEthereumChain</code> with the settings in the quick start.</li>
          <li><b>Live events:</b> <code>accountsChanged</code>, <code>chainChanged</code> and <code>disconnect</code> update the page immediately.</li>
        </ul>
        <h3>Fees</h3>
        <p>On Studio v0.123 every write carries estimated transaction fees. The site asks the network to estimate them and falls back to the plain estimate for calls that would revert, so a refusal still reaches consensus and is reported with a plain reason.</p>
        <h3>Reading without a wallet</h3>
        <p>Registry, work pages, the ledger and the audit lookup read the contract straight from Studionet's RPC and need no wallet. Reads are paced and cached because Studionet allows roughly 60 requests a minute per IP.</p>
      </>
    ),
  },
  {
    slug: "integrate", title: "Use the contract from code", group: "Reference",
    body: (
      <>
        <p>This site is a thin layer over the contract; any script can do the same with <code>genlayer-js</code>.</p>
        {code(`import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const address = "${CONTRACT_ADDRESS}";

// read: no wallet needed
const client = createClient({ chain: studionet });
const works = JSON.parse(await client.readContract({ address, functionName: "list_works", args: [0, 20] }));

// write: with an EIP-1193 provider (here: the one the user picked via EIP-6963)
const signer = createClient({ chain: studionet, account: accountAddress, provider });
const fees = await signer.estimateTransactionFeesForWrite({ address, functionName: "audit", args: [0] })
  .catch(() => signer.estimateTransactionFees());
const hash = await signer.writeContract({ address, functionName: "audit", args: [0], value: 0n, fees });
const receipt = await signer.waitForTransactionReceipt({ hash, waitUntil: "decided", fullTransaction: true });`)}
        <p>A write counts only if the validators accepted it <i>and</i> the execution returned. A reverted call and a failed agreement are different things: the first carries a refusal reason, the second (UNDETERMINED) changes nothing and can be retried.</p>
      </>
    ),
  },
  {
    slug: "troubleshooting", title: "Troubleshooting", group: "Reference",
    body: (
      <>
        <T head={["You see", "What it means", "What to do"]} rows={[
          ["Wrong network banner", "The wallet is not on chain 61999.", "Press Switch to GenLayer Studionet and approve."],
          ["No wallet found", "No EIP-6963 wallet announced itself.", "Install a wallet, reload the page."],
          ["Undetermined", "Validators could not agree (a model answered differently, or the page changed between fetches). Nothing changed.", "Retry the same call."],
          ["Refused: not enough credit", "The credit balance cannot cover the call.", "Deposit on the Account page."],
          ["Refused: audited too recently", "An unflagged permit was audited in the last minute.", "Wait a minute."],
          ["Verdict DARK", "The validators could not read the page (blocked, login wall, timeout).", "Use a page that is public and readable without scripts."],
          ["Rate limiting message", "Studionet limits requests per IP.", "Wait a few seconds; the site paces and caches reads."],
          ["Still pending", "The transaction is not decided yet.", "Follow it in the explorer; the page updates after it lands."],
        ]} />
      </>
    ),
  },
  {
    slug: "limitations", title: "Limitations", group: "Reference",
    body: (
      <>
        <ul>
          <li><b>Text only.</b> The auditor reads the page's text. A use visible only in an image, with no caption, credit or quoted text, is not seen.</li>
          <li><b>One declared page per permit.</b> Use elsewhere is simply not licensed. Declare a page you control: third-party comments on it can trigger a flag (remove them and recheck).</li>
          <li><b>Dynamic pages and blocked validators.</b> A page that changes between two fetches can make validators disagree (then nothing happens); a page that blocks validators reads as DARK and cannot be audited.</li>
          <li><b>Model variance.</b> Borderline wording can flip a ruling. Write precise tiers; the charter review and the appeal exist for this.</li>
          <li><b>The injection tripwire is narrow on purpose.</b> It is not the defence; the whole-sentence-on-the-page requirement is.</li>
          <li><b>Hidden text is judged on the element only.</b> Hiding through a style sheet or a script is not seen, because the auditor does not render the page's CSS.</li>
          <li><b>Long sentences cannot be quoted.</b> A sentence over 300 characters proves nothing on its own.</li>
          <li><b>Terms are immutable.</b> To change a licence, retire it and open a new one.</li>
          <li><b>Not legal enforcement.</b> A permit is an on-chain record and the deposit is the only enforcement.</li>
          <li><b>Testnet.</b> Unaudited code, no real value.</li>
        </ul>
        <p>Found a problem? Open an issue on <a href={LINKS.github} target="_blank" rel="noreferrer">GitHub</a> or write to <a href={LINKS.x} target="_blank" rel="noreferrer">@amirhp771</a>.</p>
      </>
    ),
  },
];
