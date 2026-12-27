import "../agent/src/env.ts";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unrealised } from "../agent/src/fifo.ts";
import { loadState, taxCsv } from "../agent/src/store.ts";
import {
  WalletError,
  buildCreateVaultXdr,
  buildDepositXdr,
  buildInitializeVaultXdr,
  buildPauseXdr,
  buildWithdrawXdr,
  fundWithFriendbot,
  readHoldings,
  readVault,
  submitSignedXdr,
  SHARED_VAULT_OWNER,
  VAULT_CONTRACT_ID,
} from "./wallet.ts";
import { COUNTRY_MODES, countryMode } from "../agent/src/countries.ts";
import { chartData, explainRun, simulateSamples } from "../agent/src/insights.ts";
import { liveSwapSettings } from "../agent/src/live-swap.ts";
import { fetchPrice } from "../agent/src/price.ts";
import { checkDueUserVaults, publicRegistration, upsertRegistration, verifyVault } from "../agent/src/user-vaults.ts";
import { saveState } from "../agent/src/store.ts";
import { validateAddress, validateContractId } from "./wallet.ts";
import { LOGO_ETAG, LOGO_WEBP_BASE64 } from "./logo.ts";
import { proofSummary } from "../agent/src/proof.ts";

const here = dirname(fileURLToPath(import.meta.url));
const logoWebp = Buffer.from(LOGO_WEBP_BASE64, "base64");
const port = Number(process.env.PORT ?? 4173);

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 200_000) throw new WalletError("Request body too large.", 413);
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new WalletError("Request body must be JSON.");
  }
}

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin-allow-popups",
} as const;

function sendJson(res: import("node:http").ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...SECURITY_HEADERS, ...extra });
  res.end(JSON.stringify(body));
}

// --- Rate limiting (in-memory, per IP; single Railway instance) ---
const rateBuckets = new Map<string, number[]>();
function clientIp(req: IncomingMessage): string {
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return first || req.socket.remoteAddress || "unknown";
}
/** Returns retry-after seconds when limited, else null. */
function rateLimited(req: IncomingMessage, bucket: string, limit: number, windowMs: number): number | null {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (hits.length >= limit) {
    rateBuckets.set(key, hits);
    return Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000));
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 5000) rateBuckets.clear(); // bound memory under abuse
  return null;
}
function tooMany(res: import("node:http").ServerResponse, retryAfter: number, what: string) {
  sendJson(res, 429, { error: `Too many ${what} requests. Wait ${retryAfter}s and try again.`, retryAfterSeconds: retryAfter },
    { "retry-after": String(retryAfter) });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/logo.webp" && (req.method === "GET" || req.method === "HEAD")) {
      // Selected Rebasis logo B: one small cached asset for header/footer/favicon.
      const headers = {
        "content-type": "image/webp",
        "content-length": logoWebp.length,
        "cache-control": "public, max-age=31536000, immutable",
        etag: LOGO_ETAG,
        ...SECURITY_HEADERS,
      };
      if (req.headers["if-none-match"] === LOGO_ETAG) {
        res.writeHead(304, headers);
        res.end();
        return;
      }
      res.writeHead(200, headers);
      res.end(req.method === "HEAD" ? undefined : logoWebp);
      return;
    }
    if (url.pathname === "/api/state") {
      const state = await loadState();
      const last = state.runs.at(-1);
      const price = last?.price ?? {
        asset: state.policy.asset,
        priceUsd: 0.3,
        source: "demo price (disclosed)",
        fetchedAt: new Date().toISOString(),
      };
      // Modelled full-lot vs actual swapped-slice, simulated/live/anchored
      // counts separated (see agent/src/proof.ts).
      const proof = proofSummary(state.runs, state.missedRuns ?? 0, state.lastRunAt ?? null);
      const settings = liveSwapSettings();
      const today = new Date().toISOString().slice(0, 10);
      const liveToday = state.runs.filter((r) => r.startedAt.slice(0, 10) === today && r.decision.action === "harvest" && r.swap?.mode === "live-testnet").length;
      const budget = { liveToday, dailyCap: settings.dailyCap, maxSwapXlm: settings.maxSwapXlm, liveEnabled: settings.enabled };
      sendJson(res, 200, {
        ...state, userVaults: state.userVaults.map((r) => ({ id: r.id, contractId: r.contractId, shared: r.shared, lastCheckAt: r.lastCheckAt, nextCheckAt: r.nextCheckAt, lastResult: r.lastResult })), price, unrealised: unrealised(state.lots, price), proof, budget,
        chart: chartData(state.runs, state.missedRuns ?? 0),
        explanation: explainRun(last, state.policy, budget),
        countries: Object.values(COUNTRY_MODES),
        country: countryMode(state.policy.country),
      });
      return;
    }
    if (url.pathname === "/api/tax.csv") {
      const state = await loadState();
      const csv = taxCsv(state);
      res.writeHead(200, {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="rebasis-tax-export.csv"',
        "content-length": Buffer.byteLength(csv),
        "cache-control": "no-store",
        ...SECURITY_HEADERS,
      });
      res.end(csv);
      return;
    }
    if (url.pathname === "/api/demo/run") {
      // Removed (audit fix): an unauthenticated demo trigger must never run
      // the real agent, live-swap, or poison the demo price env. The demo
      // is simulator-only via GET /api/simulate.
      sendJson(res, 410, { error: "Demo run endpoint removed. Use the no-wallet simulator (GET /api/simulate) — it sends nothing on-chain." });
      return;
    }
    if (url.pathname === "/api/config") {
      // Public config only. A Reown/WalletConnect project ID is a public
      // client identifier (allowlist origins in the Reown dashboard), not a secret.
      const projectId = process.env.REOWN_PROJECT_ID ?? process.env.WALLETCONNECT_PROJECT_ID ?? null;
      sendJson(res, 200, {
        network: "testnet",
        chainId: "stellar:testnet",
        walletConnect: { enabled: Boolean(projectId), projectId },
        vaultContractId: VAULT_CONTRACT_ID,
        sharedVaultOwner: SHARED_VAULT_OWNER,
        countries: Object.values(COUNTRY_MODES),
      });
      return;
    }
    if (url.pathname === "/api/simulate") {
      const state = await loadState();
      let price;
      try { price = await fetchPrice(state.policy.asset); }
      catch { price = state.runs.at(-1)?.price ?? { asset: "XLM", priceUsd: 0.26, source: "demo price (disclosed fallback)", fetchedAt: new Date().toISOString() }; }
      sendJson(res, 200, simulateSamples(state.policy, price, countryMode(url.searchParams.get("country")).code));
      return;
    }
    if (url.pathname === "/api/holdings" && req.method === "GET") {
      const retry = rateLimited(req, "holdings", 60, 60_000);
      if (retry) { tooMany(res, retry, "holdings"); return; }
      sendJson(res, 200, await readHoldings(url.searchParams.get("address")));
      return;
    }
    // Vault build/submit endpoints: rate-limited as a group.
    if (req.method === "POST" && /^\/api\/(vault\/|deposit\/|withdraw\/)/.test(url.pathname)) {
      const retry = rateLimited(req, "vault-build", 30, 60_000);
      if (retry) { tooMany(res, retry, "vault"); return; }
    }
    // --- Wallet (Varial Wallet, formerly Freighter; testnet only) ---
    if (url.pathname === "/freighter-api.js") {
      // Official @stellar/freighter-api bundle, served same-origin so the
      // page needs no external assets. Exposes window.freighterApi.
      const js = await readFile(
        join(here, "..", "node_modules", "@stellar", "freighter-api", "build", "index.min.js"),
        "utf8",
      );
      res.writeHead(200, {
        "content-type": "text/javascript; charset=utf-8",
        "cache-control": "public, max-age=86400",
        ...SECURITY_HEADERS,
      });
      res.end(js);
      return;
    }
    if (url.pathname === "/api/vault" && req.method === "GET") {
      const retry = rateLimited(req, "vault", 60, 60_000);
      if (retry) { tooMany(res, retry, "vault"); return; }
      sendJson(res, 200, await readVault(url.searchParams.get("contractId") ?? undefined, url.searchParams.get("address") ?? undefined));
      return;
    }
    if (url.pathname === "/api/vault/pause/build" && req.method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, await buildPauseXdr(body.address, body.paused === true, body.contractId));
      return;
    }
    if (url.pathname === "/api/vault/create/build" && req.method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, await buildCreateVaultXdr(body.address));
      return;
    }
    if (url.pathname === "/api/vault/initialize/build" && req.method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, await buildInitializeVaultXdr(body.address, body.contractId));
      return;
    }
    if (url.pathname === "/api/friendbot" && req.method === "POST") {
      const retry = rateLimited(req, "friendbot", 5, 10 * 60_000);
      if (retry) { tooMany(res, retry, "Friendbot funding"); return; }
      const body = await readJsonBody(req);
      sendJson(res, 200, await fundWithFriendbot(body.address));
      return;
    }
    if (url.pathname === "/api/deposit/build" && req.method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, await buildDepositXdr(body.address, body.amount, body.contractId));
      return;
    }
    if (url.pathname === "/api/withdraw/build" && req.method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, await buildWithdrawXdr(body.address, body.amount, body.contractId));
      return;
    }
    if (url.pathname === "/api/deposit/submit" && req.method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, await submitSignedXdr(body.signedXdr));
      return;
    }

    if (url.pathname === "/api/user-vault/register" && req.method === "POST") {
      const retry = rateLimited(req, "register", 10, 10 * 60_000);
      if (retry) { tooMany(res, retry, "registration"); return; }
      const body = await readJsonBody(req);
      const owner = validateAddress(body.address);
      const contractId = body.contractId ? validateContractId(body.contractId) : VAULT_CONTRACT_ID;
      const lotIn = (body.lot ?? {}) as Record<string, unknown>;
      const amount = Number(lotIn.amount), cost = Number(lotIn.costPerUnitUsd ?? lotIn.cost);
      const date = String(lotIn.acquiredAt ?? lotIn.date ?? "");
      if (!(amount > 0 && amount <= 100000) || !(cost > 0 && cost < 100) || !/^\d{4}-\d{2}-\d{2}/.test(date)) {
        sendJson(res, 400, { error: "Add a valid purchase lot: amount, cost per XLM and bought-on date." }); return;
      }
      const vault = await readVault(contractId, owner);
      const probe = { id: "", owner, contractId, shared: contractId === VAULT_CONTRACT_ID, country: String(body.country ?? "OTHER"),
        lots: [], harvestedKeys: [], scheduledRebuys: [], createdAt: "", updatedAt: "", lastCheckAt: null, nextCheckAt: null, lastResult: null, lastRunId: null };
      const problem = verifyVault(probe, vault);
      if (problem) { sendJson(res, 400, { error: problem, vault }); return; }
      const state = await loadState();
      let reg;
      try {
        reg = upsertRegistration(state, { owner, contractId, shared: contractId === VAULT_CONTRACT_ID,
          country: String(body.country ?? "OTHER"),
          lot: { id: `user-lot-${Date.now()}`, asset: "XLM", amount, costPerUnitUsd: cost, acquiredAt: date } });
      } catch (e) {
        // Owner/country overwrite guard: existing registration is untouched.
        sendJson(res, 409, { error: (e as Error).message }); return;
      }
      await saveState(state);
      sendJson(res, 200, { ok: true, registration: publicRegistration(reg), vault });
      return;
    }
    if (url.pathname === "/api/user-vault/status" && req.method === "GET") {
      const owner = validateAddress(url.searchParams.get("address"));
      const contractId = url.searchParams.get("contractId") ? validateContractId(url.searchParams.get("contractId")) : VAULT_CONTRACT_ID;
      const state = await loadState();
      const reg = state.userVaults.find((r) => r.owner === owner && r.contractId === contractId);
      sendJson(res, 200, { registered: Boolean(reg), registration: reg ? publicRegistration(reg) : null });
      return;
    }
    if (url.pathname === "/api/user-vault/check" && req.method === "POST") {
      const retry = rateLimited(req, "check", 10, 10 * 60_000);
      if (retry) { tooMany(res, retry, "vault check"); return; }
      const body = await readJsonBody(req);
      const owner = validateAddress(body.address);
      const contractId = body.contractId ? validateContractId(body.contractId) : VAULT_CONTRACT_ID;
      const state0 = await loadState();
      const reg0 = state0.userVaults.find((r) => r.owner === owner && r.contractId === contractId);
      if (!reg0) { sendJson(res, 404, { error: "Vault not registered yet. Deposit and add a purchase lot first." }); return; }
      // Manual-check cooldown: the scheduler already checks every 30 min;
      // tapping Check repeatedly cannot force extra harvest attempts.
      const CHECK_COOLDOWN_MS = 60_000;
      const lastCheckMs = reg0.lastCheckAt ? Date.parse(reg0.lastCheckAt) : 0;
      if (lastCheckMs && Date.now() - lastCheckMs < CHECK_COOLDOWN_MS) {
        const wait = Math.ceil((CHECK_COOLDOWN_MS - (Date.now() - lastCheckMs)) / 1000);
        sendJson(res, 429, { error: `Vault was just checked. Wait ${wait}s before checking again — the agent also checks every 30 minutes.`, retryAfterSeconds: wait },
          { "retry-after": String(wait) });
        return;
      }
      const runs = await checkDueUserVaults({ readVault: (cid, o) => readVault(cid, o) }, reg0.id);
      const state = await loadState();
      const reg = state.userVaults.find((r) => r.id === reg0.id);
      sendJson(res, 200, { ok: true, run: runs[0] ?? null, registration: reg ? publicRegistration(reg) : null });
      return;
    }
    if (url.pathname.startsWith("/api/")) { sendJson(res, 404, { error: "Unknown API route." }); return; }
    if (url.pathname !== "/" && url.pathname !== "/index.html") {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
      res.end("Not found. Rebasis lives at /");
      return;
    }
    const html = await readFile(join(here, "index.html"), "utf8");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", ...SECURITY_HEADERS });
    res.end(req.method === "HEAD" ? undefined : html);
  } catch (err) {
    const status = err instanceof WalletError ? err.status : 500;
    sendJson(res, status, { error: (err as Error).message });
  }
});

server.listen(port, "0.0.0.0", () => console.log(`Rebasis dashboard: http://0.0.0.0:${port}`));

// On Railway (single service) run the 30-minute agent scheduler in-process.
if (process.env.REBASIS_RUN_AGENT === "1") {
  const { runScheduler } = await import("../agent/src/scheduler.ts");
  runScheduler().catch((err) => console.error(`[agent] scheduler failed: ${(err as Error).message}`));
}
