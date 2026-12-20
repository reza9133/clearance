import json, time, sys
from playwright.sync_api import sync_playwright

W, H = 1280, 720
OUT = "./out"
chapters = []
t0 = None

def now(): return time.time() - t0

with sync_playwright() as p:
    b = p.chromium.launch(args=["--force-device-scale-factor=1"])
    ctx = b.new_context(viewport={"width": W, "height": H}, record_video_dir=OUT, record_video_size={"width": W, "height": H})
    ctx.add_init_script(path="tools/record-demo/fakewallet.js")
    ctx.add_init_script(path="tools/record-demo/overlay.js")
    pg = ctx.new_page()
    t0 = time.time()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))

    mx, my = 640, 360
    def glide(x, y, steps=28):
        global mx, my
        pg.mouse.move(x, y, steps=steps); mx, my = x, y
    def box(loc):
        loc.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})"); pg.wait_for_timeout(350)
        bb = loc.bounding_box(); return bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2
    def click(loc, pause=350):
        x, y = box(loc); glide(x, y); pg.wait_for_timeout(pause); pg.mouse.down(); pg.wait_for_timeout(70); pg.mouse.up(); pg.wait_for_timeout(300)
    def hover(loc, pause=600):
        x, y = box(loc); glide(x, y); pg.wait_for_timeout(pause)
    def type_into(loc, text, delay=12):
        click(loc, 200); loc.press_sequentially(text, delay=delay); pg.wait_for_timeout(300)
    def scroll(dy, wait=900):
        pg.evaluate(f"window.scrollBy({{top:{dy},behavior:'smooth'}})"); pg.wait_for_timeout(wait)
    def mark(n, title, text):
        chapters.append({"t": round(now(), 1), "title": title, "text": text})
        pg.evaluate("([n,t,d])=>window.__caption(n,t,d)", [f"{n:02d}", title, text])
        pg.wait_for_timeout(500)
    def wait_done(label="Recorded on Studionet"):
        pg.wait_for_selector(f"text={label}", timeout=30000); pg.wait_for_timeout(1500)

    pg.goto("http://127.0.0.1:4173/?demo=1#/"); pg.wait_for_timeout(1800)

    # 1 welcome
    mark(1, "Welcome to Clearance", "A licence office that reads the page: terms in plain language, rulings by validator consensus, money held by the contract.")
    glide(300, 420); pg.wait_for_timeout(3200)
    scroll(520, 1200); pg.wait_for_timeout(1800)
    scroll(-520, 1000)

    # 2 connect wallet
    mark(2, "Connect a wallet", "The site discovers every installed wallet with EIP-6963 and lets you choose which one to use.")
    click(pg.get_by_role("button", name="Connect wallet").first)
    pg.wait_for_selector(".wopt"); pg.wait_for_timeout(2200)
    click(pg.locator(".wopt").first)
    pg.wait_for_timeout(1400)

    # 3 switch network
    mark(3, "Switch to GenLayer Studionet", "If the wallet is on another chain, a banner says so. One click switches or adds Studionet (chain 61999).")
    pg.wait_for_selector(".banner[role=alert]"); pg.wait_for_timeout(2600)
    click(pg.locator(".banner[role=alert] button"))
    pg.wait_for_timeout(2600)

    # 4 deposit credit
    mark(4, "Put credit in the contract", "Every fee, price and deposit is paid from one credit balance. Open your wallet menu, then deposit some GEN.")
    click(pg.locator(".wchip")); pg.wait_for_timeout(1800)
    click(pg.get_by_role("link", name="Credit & account"))
    pg.wait_for_selector("text=Deposit credit >> nth=0"); pg.wait_for_timeout(1500)
    amt = pg.locator("input[inputmode=decimal]").first
    click(amt, 200); amt.press("Control+a"); amt.press_sequentially("2", delay=120); pg.wait_for_timeout(500)
    click(pg.get_by_role("button", name="Deposit credit"))
    wait_done()
    click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(1800)

    # 5 registry
    mark(5, "Find a licence", "The registry lists every licence. Open one to read its tiers, prices, deposits and banned uses.")
    click(pg.locator(".nav a", has_text="Registry")); pg.wait_for_timeout(2200)
    click(pg.locator(".work", has_text="Harbour Light")); pg.wait_for_timeout(1800)
    scroll(420, 1000); pg.wait_for_timeout(1900)
    scroll(380, 1000); pg.wait_for_timeout(1800)

    # 6 request
    mark(6, "Ask for a ruling", "Describe the use and the public page where the work will appear. Validators rule which tier covers it.")
    scroll(500, 1100)
    ta = pg.locator("textarea").first
    type_into(ta, "An editorial feature article about the harbour restoration that shows two photographs with their credit line.", 9)
    type_into(pg.locator("input[type=url]"), "https://example.org/promo-harbour-spring", 14)
    pg.wait_for_timeout(700)
    click(pg.get_by_role("button", name="Request ruling"))
    pg.wait_for_selector("text=Validators are reading and ruling"); pg.wait_for_timeout(3000)
    wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(2600)

    # 7 accept
    mark(7, "Accept the offer, get a permit", "The cheapest tier that covers the whole use is offered. Accepting pays the price and locks a deposit behind your permit.")
    pg.wait_for_timeout(2600)
    click(pg.get_by_role("button", name="Accept and buy").first)
    wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(1600)

    # 8 audit
    mark(8, "Audit the page", "Anyone can ask validators to read the permit's page. This page advertises with the work, which the tier did not buy.")
    click(pg.locator(".nav a", has_text="Permits")); pg.wait_for_timeout(2600)
    click(pg.get_by_role("button", name="Audit the page").first)
    pg.wait_for_selector("text=Validators are reading and ruling"); pg.wait_for_timeout(2800)
    wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(2200)
    scroll(160, 900); pg.wait_for_timeout(3200)

    # 9 true up
    mark(9, "Cure it: true up", "A flagged permit can be repaired. True up buys the dearer tier the page really needs, at a surcharge, and the flag is lifted.")
    pg.wait_for_timeout(1800)
    click(pg.get_by_role("button", name="True up to").first)
    wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(3000)

    # 10 licensor
    mark(10, "File your own licence", "On the Licensor desk, write the terms once: tiers, banned uses and a credit line. A model reviews them before they go live.")
    click(pg.locator(".nav a", has_text="Licensor desk")); pg.wait_for_timeout(2400)
    type_into(pg.locator("input[type=text]").nth(0), "Night Market sound recordings", 12)
    type_into(pg.locator("textarea").nth(0), "Field recordings of the night market, thirty clips of ambient sound with no music.", 6)
    type_into(pg.locator("input[type=text]").nth(1), "Audio: Night Market Archive", 10)
    scroll(300, 900)
    click(pg.get_by_role("button", name="File the draft"))
    wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(2400)
    type_into(pg.locator("input[type=text]").nth(0), "Podcasts and film", 12)
    type_into(pg.locator("textarea").nth(0), "Podcasts, short films and documentaries that use the recordings as background sound.", 6)
    click(pg.get_by_role("button", name="Add tier")); wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(1800)
    scroll(500, 1000)
    click(pg.get_by_role("button", name="Open the licence"))
    pg.wait_for_selector("text=Validators are reading and ruling"); pg.wait_for_timeout(2600)
    wait_done(); click(pg.get_by_role("button", name="Done")); pg.wait_for_timeout(2200)

    # 11 ledger + docs
    mark(11, "Check the books, read the docs", "The ledger proves the contract owes exactly what it holds. The documentation covers every rule, verdict and method.")
    click(pg.locator(".nav a", has_text="Ledger")); pg.wait_for_timeout(3000)
    click(pg.locator(".nav a", has_text="Docs")); pg.wait_for_timeout(3000)
    click(pg.locator(".toc a", has_text="Gaming resistance")); pg.wait_for_timeout(2800)
    scroll(380, 1100); pg.wait_for_timeout(2200)

    mark(12, "That is Clearance", "Connect, get credit, ask for a ruling, buy a permit, audit the page, cure it. Every step lives on Studionet.")
    click(pg.locator(".brand").first); pg.wait_for_timeout(4800)
    pg.evaluate("window.__captionOff()"); pg.wait_for_timeout(1200)
    total = now()
    path = pg.video.path()
    ctx.close(); b.close()
    json.dump({"chapters": chapters, "total": round(total, 1), "video": path, "errors": errs}, open(OUT + "/meta.json", "w"), indent=1)
    print("done", total, path, errs[:3])
