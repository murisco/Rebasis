import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");

test("motion UI: animated hero flow, reveal, count-up, tickers, steps", () => {
  // Hero: staggered rise, vault ring, particles, pulsing XLM->USDC->XLM nodes.
  assert.match(html, /class="vault rise"/);
  assert.match(html, /class="vault-ring"/);
  assert.match(html, /class="particles"/);
  assert.match(html, /@keyframes nodePulse/);
  assert.match(html, /@keyframes arrowDot/);
  // Scroll reveal + numbered section labels, JS-added so content never hides without JS.
  assert.match(html, /IntersectionObserver/);
  assert.match(html, /counter\(lbsec,decimal-leading-zero\)/);
  // Count-up proof stats + simulator total.
  assert.match(html, /function countUp\(/);
  assert.match(html, /countUp\(\$\("proofRuns"\)/);
  assert.match(html, /countUp\(\$\("simTotal"\)/);
  // Proof marquee + live ledger ticker + next-check countdown.
  assert.match(html, /id="proofTicker"/);
  assert.match(html, /@keyframes marqueeMove/);
  assert.match(html, /horizon-testnet\.stellar\.org\/ledgers/);
  assert.match(html, /id="ledgerTicker"/);
  assert.match(html, /id="menuLedger"/);
  assert.match(html, /Next agent check in/);
  // Animated check -> sell -> buy back -> record for demo + simulator.
  assert.match(html, /id="demoSteps"/);
  assert.match(html, /id="simSteps"/);
  assert.match(html, /function animateSteps\(/);
  // Button shine / micro-interactions.
  assert.match(html, /\.btn::after/);
});

test("motion UI: reduced-motion respected, no preloader, core UI intact", () => {
  assert.match(html, /prefers-reduced-motion:reduce\)\{\s*\n?\s*\.rise/);
  assert.match(html, /const reduceMotion = window\.matchMedia/);
  assert.ok(!/preloader/i.test(html));
  // Wallet / menu / refresh-to-top / run log must not regress.
  assert.match(html, /id="connectBtn"/);
  assert.match(html, /id="menuBtn"/);
  assert.match(html, /scrollRestoration='manual'/);
  assert.match(html, /const RUNS_PAGE = 5/);
  assert.match(html, /id="backTop"/);
  // Ledger fetch failure is graceful, never blocks the page.
  assert.match(html, /unavailable right now/);
});

test("premium hero + selected logo B (loop R)", async () => {
  // Header + footer use the selected artwork; favicon/apple-touch/og too.
  assert.equal((html.match(/<img class="logo-mark" src="\/logo\.webp"/g) ?? []).length, 2);
  assert.match(html, /<link rel="icon" type="image\/webp"[^>]*href="\/logo\.webp" \/>/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/logo\.webp" \/>/);
  assert.match(html, /property="og:image" content="https:\/\/rebasis-production\.up\.railway\.app\/logo\.webp"/); assert.match(html, /name="theme-color"/);
  assert.ok(!html.includes("rbGrad"), "old inline SVG logo mark removed");
  const { LOGO_ETAG, LOGO_WEBP_BASE64 } = await import("../../dashboard/logo.ts");
  const logo = Buffer.from(LOGO_WEBP_BASE64, "base64");
  assert.equal(logo.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(logo.subarray(8, 12).toString("ascii"), "WEBP");
  assert.ok(logo.length < 10_000, `optimized logo stays small (${logo.length} bytes)`);
  assert.match(LOGO_ETAG, /^"[0-9a-f]{32}"$/);
  const server = readFileSync(new URL("../../dashboard/server.ts", import.meta.url), "utf8");
  assert.match(server, /url\.pathname === "\/logo\.webp"/);
  assert.match(server, /max-age=31536000, immutable/);
  assert.match(html, /hero-bg/);
  assert.match(html, /basis-chart/);
  assert.match(html, /\$0\.42 → \$0\.26/);
  assert.match(html, /@keyframes bcDraw/);
  assert.match(html, /class="h-line/);
  assert.match(html, /connectBtnHero/);
  assert.match(html, /prefers-reduced-motion: reduce/);
});

test("Try demo run is visible on mobile: scrolls to simulator and reports progress/result", () => {
  // In-view panel with plain status, progress and result (never silent).
  assert.match(html, /id="demoRunPanel" aria-live="polite"/);
  assert.match(html, /id="demoRunStatus" role="status"/);
  assert.match(html, /id="demoRunProgress"/);
  assert.match(html, /id="demoRunResult"/);
  assert.match(html, /Check → Sell → Buy back → Record/);
  // Tap immediately changes the button, scrolls the simulator into view,
  // forces reveal cards visible, and toasts so the tap always answers.
  assert.match(html, /btn\.textContent = "⏳ Running demo…"/);
  assert.match(html, /\$\("simSteps"\)\.scrollIntoView\(\{ behavior: reduceMotion \? "auto" : "smooth", block: "center" \}\)/);
  assert.match(html, /section\.querySelectorAll\("\.reveal"\)\.forEach\(\(el\) => el\.classList\.add\("in"\)\)/);
  assert.match(html, /Demo running — watch Check → Sell → Buy back → Record/);
  // Sequence runs in the simulator with per-step plain progress, awaited.
  assert.match(html, /await animateSteps\("simSteps", harvest, \{/);
  assert.match(html, /1\/4 Checking sample wallets/);
  assert.match(html, /2\/4 Selling the losing slice/);
  assert.match(html, /3\/4 Buying the same coin straight back/);
  assert.match(html, /4\/4 Recording the loss/);
  assert.match(html, /progress\.style\.width = Math\.round\(\(\(k \+ 1\) \/ total\) \* 100\) \+ "%"/);
  // Plain result + replay state; errors also explain and offer replay.
  assert.match(html, /✅ Demo done\./);
  assert.match(html, /Simulated only — nothing was sent/);
  assert.match(html, /btn\.textContent = "↻ Replay demo run"/);
  assert.match(html, /Demo could not finish\./);
  assert.match(html, /aria-busy/);
  assert.match(html, /id="demoReplayBtn"/);
  assert.match(html, /\$\("demoReplayBtn"\)\.addEventListener\("click", \(\) => \$\("run"\)\.click\(\)\)/);
  // Demo uses the no-wallet simulator, not a state-mutating agent run.
  assert.match(html, /loadSimulator\(\{ animate: false, throwOnError: true \}\)/);
  assert.ok(!html.includes('fetch("/api/demo/run"'), "demo tap must not silently mutate agent state");
  // Per-container step timers: hero/simulator animations cannot cancel
  // each other, and a country-change reload cannot hijack a running demo.
  assert.match(html, /const stepTimers = new Map\(\)/);
  assert.match(html, /options\.animate !== false && !demoRunning/);
  // Mobile: steps form a readable 2x2 grid and the section clears the header.
  assert.match(html, /#simulate\{scroll-margin-top:92px\}/);
  assert.match(html, /@media \(max-width:560px\)\{#simulate \.flow-steps\{display:grid;grid-template-columns:1fr 1fr\}/);
});
