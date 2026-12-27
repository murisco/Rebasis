import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

// Pure wallet helpers from the dashboard page, exercised with mock envs.
// UX contract (2026-12-24): one simple picker everywhere —
// WalletConnect, Browser wallet, Albedo, View-only. No wallet-specific
// top option, no visible diagnostics.
const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");
const block = html.match(/\/\* wallet-env:start[\s\S]*?\*\/([\s\S]*?)\/\* wallet-env:end \*\//)![1];
const sandbox: Record<string, unknown> = { console };
vm.createContext(sandbox);
vm.runInContext(
  block +
    "\n;this.__api = { detectWalletEnv, walletDiagText, wcDeepLinks, buildPickerOptions, requestInjectedAccess, signWithInjected };",
  sandbox,
);
const api = sandbox.__api as any;

const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const VARIAL_UA = MOBILE_UA + " FreighterMobile/1.32.30";
const DESKTOP_UA = "Mozilla/5.0 (Macintosh) Chrome/140";
const SIMPLE_IDS = ["walletconnect", "browser", "albedo", "viewonly"];

test("simple picker ordering in every context: WalletConnect, Browser wallet, Albedo, View-only", () => {
  const envs = [
    api.detectWalletEnv({ stellar: { provider: "freighter", platform: "mobile", version: "1" }, freighterApi: {} }, { userAgent: VARIAL_UA }, "no"),
    api.detectWalletEnv({ freighterApi: {} }, { userAgent: MOBILE_UA }, "no"),
    api.detectWalletEnv({ freighterApi: {} }, { userAgent: DESKTOP_UA }, "yes"),
    api.detectWalletEnv({}, { userAgent: DESKTOP_UA }, "no"),
  ];
  for (const env of envs) {
    const opts = api.buildPickerOptions(env, true);
    assert.equal(opts.map((o: any) => o.id).join(","), SIMPLE_IDS.join(","));
    assert.equal(opts[0].name, "WalletConnect");
    assert.match(opts[0].desc, /Varial, Lobstr, xBull and other Stellar wallet apps/);
    assert.equal(opts[1].name, "Browser wallet");
    assert.ok(opts.every((o: any) => !/connect in this browser|Approve in/i.test(o.name + o.desc)));
  }
});

test("browser wallet shows DETECTED only when a provider actually answered", () => {
  const detected = api.buildPickerOptions(
    api.detectWalletEnv({ freighterApi: {} }, { userAgent: DESKTOP_UA }, "yes"), true);
  assert.equal(detected[1].status, "DETECTED");
  const beaconOnly = api.buildPickerOptions(
    api.detectWalletEnv({ stellar: { provider: "freighter", platform: "mobile", version: "1" } }, { userAgent: VARIAL_UA }, "no"), true);
  assert.equal(beaconOnly[1].status, ""); // beacon has no signing methods
});

test("injected provider: connect + sign via provider (browser wallet path)", async () => {
  const calls: string[] = [];
  const provider = {
    provider: "freighter", platform: "mobile", version: "2",
    requestAccess: async () => { calls.push("access"); return { address: "GABC" }; },
    getNetwork: async () => ({ network: "TESTNET", networkPassphrase: "Test SDF Network ; September 2015" }),
    signTransaction: async (xdr: string) => { calls.push("sign:" + xdr); return { signedTxXdr: "SIGNED" }; },
  };
  const env = api.detectWalletEnv({ stellar: provider, freighterApi: {} }, { userAgent: VARIAL_UA }, "no");
  assert.equal(env.providerMethods, true);
  const got = await api.requestInjectedAccess(provider);
  assert.equal(got.address, "GABC");
  assert.equal(await api.signWithInjected(provider, "XDR1", "GABC", got.passphrase), "SIGNED");
  assert.equal(calls.join(","), "access,sign:XDR1");
});

test("deep links: Open wallet app / Open Lobstr, app schemes, never bare wc:", () => {
  const uri = "wc:abc@2?relay-protocol=irn&symKey=deadbeef";
  const links = api.wcDeepLinks(uri);
  assert.equal(links[0].label, "Open wallet app");
  assert.equal(links[0].href, "freighterwallet://wc-redirect?uri=" + encodeURIComponent(uri));
  assert.equal(links[1].label, "Open Lobstr");
  assert.equal(links[1].href, "lobstr://wc?uri=" + encodeURIComponent(uri));
  assert.ok(links.every((l: any) => !l.href.startsWith("wc:")));
});

test("page: one Connect Wallet label, no special Varial option, no visible diagnostics", () => {
  assert.ok(!html.includes("Connect Varial Wallet"));
  assert.ok(!html.includes("Approve in Varial"));
  assert.ok(!html.includes("connect in this browser"));
  assert.ok(!html.includes("pickerDiag"), "diagnostics must not render to users");
  assert.ok(html.includes("console.debug"), "diagnostics go to console only");
  assert.ok(!html.includes("deposits need the Varial Wallet desktop extension"));
  assert.ok(html.includes(">Connect Wallet</button>"));
  assert.ok(html.includes("warmWalletConnect"), "sign-client preloaded on page load");
  assert.ok(html.includes("restoreWalletConnectSession"), "session restored on reload");
});

test("sign result UX: approve toast dismissed on settle, result announced in view", () => {
  // signWithWallet wraps signing and always hides the approve toast.
  assert.match(html, /async function signWithWallet\(xdr\)[\s\S]*?finally \{\s*hideToast\(\);/);
  assert.ok(html.includes("function hideToast()"));
  // Success/error: fixed toast (auto-dismiss ~6s ok / 9s err) + inline
  // record scrolled into view, so nothing hides below the fold.
  assert.match(html, /function announceResult\(html, toastText, kind\) \{[\s\S]*?toast\(toastText, kind, kind === "err" \? 9000 : 6000\);[\s\S]*?scrollIntoView/);
  for (const path of ["Deposited ", "Deposit failed: ", "Agent ", "Pause failed: ", "Your vault is live and ACTIVE: ", "Create vault failed: "]) {
    assert.ok(html.includes('announceResult(') && html.includes(path), path);
  }
  assert.ok(!html.includes('walletMsg("✅ Deposited'), "deposit success must announce, not sit below fold");
  assert.match(html, /\.toast\{position:fixed/);
});

test("connected state copy: headings/intro switch, no connect prompt when connected", () => {
  for (const id of ["walletSectionTitle", "walletIntro", "walletCardTitle", "heroNote"]) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.match(html, /walletCardTitle"\)\.textContent = wallet\.viewOnly \? "View-only address" : "Wallet connected"/);
  assert.match(html, /walletSectionTitle"\)\.textContent = wallet\.viewOnly \? "Viewing a testnet address" : "Wallet connected"/);
  assert.ok(html.includes("Your wallet is connected on <strong>Stellar testnet</strong>"));
  assert.ok(html.includes("Signing stays in your wallet — Rebasis never sees your keys."));
  // disconnected resets copy
  assert.match(html, /if \(!connected\) \{[\s\S]*?walletCardTitle"\)\.textContent = "Connect wallet";/);
});

test("nav UX: hamburger menu, no agent pill, hero clean, refresh to top", () => {
  assert.ok(html.includes('id="menuBtn"') && html.includes('aria-expanded="false"') && html.includes('id="siteMenu"'));
  for (const item of ["Try it", "How it works", "Proof", "Agent log", "Wallet", "Simulator", "Contract ↗", "GitHub ↗", "Download tax CSV"]) assert.ok(html.includes(item), item);
  assert.ok(!html.includes("Agent live · Stellar testnet"));
  assert.ok(!html.includes(">View contract ↗</a>"));
  assert.ok(html.includes("history.scrollRestoration='manual'"));
  assert.ok(!html.includes("if(!location.hash)"), "refresh-to-top must not skip when a section hash is present");
  assert.match(html, /document\.addEventListener\("click"[\s\S]*?setMenu\(false\)/);
});

test("refresh stays at top: session restore never scrolls or toasts", () => {
  assert.ok(html.includes('setConnected(address, "WalletConnect", { restored: true })'));
  assert.match(html, /if \(restored\) \{[\s\S]*?stayAtTopAfterRestore\(\);[\s\S]*?return;/);
  assert.ok(html.includes("function stayAtTopAfterRestore()"));
  assert.ok(!html.includes("if (location.hash || userInteracted) return;"), "leftover section hash must not block refresh-to-top");
  // load-time browser-wallet probe must not overwrite connected hint copy
  assert.match(html, /if \(!wallet\.address\) \$\("walletHint"\)\.textContent = "WalletConnect for wallet apps/);
});

test("refresh always lands at top: hash cleared, top re-asserted until interaction, menu taps still scroll", () => {
  // head script: manual scroll restoration, clears leftover section hash,
  // instant scroll to top repeated on load/pageshow/timers until user interacts
  assert.match(html, /history\.scrollRestoration='manual'/);
  assert.match(html, /if\(location\.hash\)history\.replaceState\(null,'',location\.pathname\+location\.search\)/);
  assert.match(html, /window\.scrollTo\(\{top:0,left:0,behavior:'instant'\}\)/);
  assert.match(html, /addEventListener\('pageshow',top\)/);
  assert.match(html, /\[0,50,150,300,600,1000,1800\]\.forEach\(function\(t\)\{setTimeout\(top,t\);\}\)/);
  assert.match(html, /\['pointerdown','touchstart','keydown','wheel'\]/);
  // wallet restore stays silent and re-asserts top the same way
  assert.match(html, /function stayAtTopAfterRestore\(\) \{[\s\S]*?__rebasisForceTop/);
  // explicit menu/anchor navigation is untouched: section links remain
  assert.ok(html.includes('href="#tax-report"') || html.includes("#tax-report"));
});

test("back-to-top: appears after scroll, accessible, layered under toast/modal", () => {
  assert.ok(html.includes('id="backTop"') && html.includes('aria-label="Back to top"'));
  assert.match(html, /window\.scrollY > 600/);
  assert.match(html, /addEventListener\("scroll", updateBackTop, \{ passive: true \}\)/);
  assert.match(html, /scrollTo\(\{ top: 0, behavior: reduce \? "auto" : "smooth" \}\)/);
  assert.ok(html.includes("env(safe-area-inset-bottom)") && html.includes("env(safe-area-inset-right)"));
  // z-index 90 sits below modal backdrop (95) and toast (200), so it never covers them
  assert.match(html, /\.back-top\{[^}]*z-index:90/);
  assert.match(html, /\.back-top\{[^}]*visibility:hidden;pointer-events:none/);
});

test("hamburger menu actually opens on phone: not hidden by mobile nav rule", () => {
  // root cause 2026-12-26: @media<=980px `.nav nav{display:none}` hid the
  // menu <nav class="site-menu"> itself, so taps toggled hidden with no visual
  assert.ok(!html.includes(".nav nav{display:none}"), "mobile rule must exempt .site-menu");
  assert.ok(html.includes(".nav nav:not(.site-menu){display:none}"));
  // explicit block beats .nav nav{display:flex} (menu would be a row on desktop)
  assert.match(html, /\.nav-actions \.site-menu\{display:block;position:absolute/);
  assert.ok(html.includes("[hidden]{display:none!important}"), "hidden still wins when closed");
  // tap target hardening + stacking below modal(95)/toast(200)
  assert.match(html, /\.menu-btn\{[^}]*pointer-events:auto;touch-action:manipulation/);
  assert.match(html, /\.menu-btn span\{pointer-events:none/);
  assert.match(html, /header\{position:sticky;top:0;z-index:94/);
  // handler lives in its own script right after </header>, before main script
  const headerEnd = html.indexOf("</header>");
  const handler = html.indexOf('menuBtn.addEventListener("click"');
  const mainScript = html.indexOf('src="/freighter-api.js"');
  assert.ok(headerEnd > -1 && handler > headerEnd && handler < mainScript, "menu handler isolated from main script");
});

test("withdraw own deposit: per-depositor ledger UI, no trapped funds", () => {
  assert.ok(html.includes('id="yourDeposit"') && html.includes("Your deposit in shared demo vault"));
  assert.ok(html.includes('id="withdrawForm"') && html.includes('id="withdrawBtn"'));
  assert.ok(html.includes('fetch("/api/withdraw/build"'));
  assert.ok(html.includes("withdraw your own deposit yourself anytime") || html.includes("Withdraw my deposit"));
  assert.ok(!html.includes("withdraw is owner-only"), "trapped-funds warning must be gone");
  assert.ok(html.includes("CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5"), "v3 vault linked");
});

test("connecting never auto-scrolls: manual connect and restore stay put, toast confirms", () => {
  const setConnected = html.slice(html.indexOf("function setConnected"), html.indexOf("async function chooseWallet"));
  assert.ok(!setConnected.includes("scrollIntoView"), "setConnected must not scroll");
  assert.match(setConnected, /toast\("✅ Connected on Stellar testnet\.", "ok"\)/);
  const connectWallet = html.slice(html.indexOf("async function connectWallet()"), html.indexOf("async function disconnectWallet"));
  assert.ok(!connectWallet.includes("scrollIntoView"), "connectWallet must not scroll");
  // explicit navigation still scrolls: tapping connect while already connected, menu/anchors
  assert.match(html, /wallet\.address\s*\?\s*document\.getElementById\("wallet"\)\.scrollIntoView/);
});

test("active vault identity: personal vs shared is crystal clear, deposit targets active vault", () => {
  for (const id of ["vaultIdentity", "vaultKindBadge", "vaultIdentityTitle", "vaultIdentityAddress", "useMyVaultBtn", "useSharedVaultBtn", "vaultBalLabel", "depositLabel", "yourDepositLabel"]) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(html.includes("This is YOUR vault"));
  assert.ok(html.includes("Shared demo vault"));
  assert.ok(html.includes("Deposit into my vault"));
  assert.ok(html.includes("Your vault balance (live)"));
  assert.ok(html.includes("all target YOUR vault — not the shared demo vault"));
  // deposit/withdraw/register/check all send the ACTIVE vault contract id;
  // after create, selected-vault=mine so active = personal vault
  assert.match(html, /lsSet\("personal-vault", contractId\); lsSet\("my-vault", contractId\); lsSet\("selected-vault", "mine"\)/);
  assert.match(html, /function activeVaultId\(\) \{[\s\S]*?if \(kind === "mine"\) return personalVaultId\(\);/);
  assert.ok((html.match(/contractId: myVaultId\(\) \|\| undefined/g) || []).length >= 5);
  assert.match(html, /fetch\("\/api\/deposit\/build"[\s\S]*?contractId: myVaultId\(\) \|\| undefined/);
  // legacy withdraw selection must not overwrite the personal vault
  assert.ok(html.includes('lsSet("selected-vault", "previous")'));
  assert.ok(!html.includes('lsSet("my-vault", "CAZEX3YV'), "legacy selection must not clobber personal vault");
  // switcher lives in the hamburger menu, not on the main page; banner stays
  const menu = html.slice(html.indexOf('id="siteMenu"'), html.indexOf("</nav>"));
  assert.ok(menu.includes('id="useMyVaultBtn"') && menu.includes('id="useSharedVaultBtn"'), "vault switcher in hamburger menu");
  assert.ok(menu.includes("Active vault"), "menu vault section labelled");
  const banner = html.slice(html.indexOf('id="vaultIdentity"'), html.indexOf('id="vaultBalLabel"'));
  assert.ok(!banner.includes("useMyVaultBtn") && !banner.includes("useSharedVaultBtn"), "no switcher buttons in main-page banner");
  assert.ok(banner.includes("⇄ Switch vault"), "banner points to menu switcher");
  assert.ok(!html.includes("vault-switch"), "old main-page switcher gone");
  // personal vault is the default when one exists; shared proof stays visible
  assert.match(html, /return personalVaultId\(\) \? "mine" : "shared";/);
  assert.ok(html.includes('id="proof"') && html.includes('id="runs"') && html.includes('id="onchain"'), "shared proof sections remain");
});

test("hero CTA: no duplicate wallet address, connected state starts harvesting", () => {
  assert.ok(!html.includes('"Wallet: " + shortAddr(wallet.address)'), "hero must not repeat the header address");
  assert.match(html, /\$\("connectBtn"\)\.textContent = label;/, "header keeps the connected address");
  assert.match(html, /\$\("connectBtnHero"\)\.textContent = wallet\.address \? "Start harvesting →" : "Connect Wallet";/);
  assert.match(html, /\$\("connectBtnHero"\)\.addEventListener\("click", \(\) => wallet\.address\s*\? document\.getElementById\("taxCountryCard"\)\.scrollIntoView\(\{ behavior: "smooth", block: "start" \}\)\s*: openPicker\(\)\);/);
});
