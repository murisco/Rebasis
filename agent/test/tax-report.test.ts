import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");
const server = readFileSync(new URL("../../dashboard/server.ts", import.meta.url), "utf8");

test("tax report: pretty preview, plain totals, real file download", () => {
  // CSV endpoint forces a file download, never an inline raw table.
  assert.match(server, /"content-disposition": 'attachment; filename="rebasis-tax-export\.csv"'/);
  assert.match(server, /"content-length": Buffer\.byteLength\(csv\)/);
  assert.match(server, /"x-content-type-options": "nosniff"/);
  // Menu opens the pretty report, not the raw CSV.
  assert.match(html, /<a href="#tax-report">Tax report<\/a>/);
  assert.ok(!html.includes('<a href="/api/tax.csv" download>Download tax CSV</a>'));
  // Preview section with totals and plain-English rows.
  assert.match(html, /<section id="tax-report" aria-label="Tax report">/);
  for (const id of ["taxHarvests", "taxTotalLoss", "taxTotalBasis", "taxTotalProceeds", "taxRows"]) {
    assert.ok(html.includes(`id="${id}"`), id);
  }
  assert.match(html, /function renderTaxReport\(\)/);
  assert.match(html, /Sold and bought straight back/);
  assert.match(html, /actual slice/);
  assert.match(html, /modelled full-lot/);
  assert.match(html, /SIMULATED/);
  // Security audit: demo endpoint removed, rate limits, cooldown, headers,
  // unknown-route 404, Albedo origin check, no external QR service.
  assert.match(server, /Demo run endpoint removed/);
  assert.ok(!server.includes("runOnce(\"demo\")"));
  for (const b of ["register", "check", "vault", "friendbot"]) assert.ok(server.includes(`rateLimited(req, "${b}"`), b);
  assert.match(server, /CHECK_COOLDOWN_MS/);
  assert.match(server, /x-frame-options/);
  assert.match(server, /Not found\. Rebasis lives at \//);
  assert.match(html, /e\.origin !== "https:\/\/albedo\.link"/);
  assert.ok(!html.includes("qrserver"));
  // Download button fetches a blob and saves the named file, with fallback.
  assert.match(html, /data-tax-download/);
  assert.match(html, /a\.download = "rebasis-tax-export\.csv"/);
  assert.match(html, /URL\.createObjectURL/);
  assert.match(html, /Download started: rebasis-tax-export\.csv/);
  // Share path for phones / in-app browsers where downloads vanish (Varial iOS):
  // navigator.share with a real File, copy-text fallback, clear messages.
  assert.match(html, /data-tax-share>📤 Share tax CSV</);
  assert.match(html, /new File\(\[text\], "rebasis-tax-export\.csv", \{ type: "text\/csv" \}\)/);
  assert.match(html, /navigator\.canShare\(\{ files: \[file\] \}\)/);
  assert.match(html, /navigator\.share\(\{ files: \[file\]/);
  assert.match(html, /Save to Files, Mail or WhatsApp/);
  assert.match(html, /navigator\.clipboard\.writeText\(text\)/);
  assert.match(html, /CSV text was copied/);
  assert.match(html, /Share cancelled — nothing was sent/);
  // Mobile/in-app detection prefers Share; desktop keeps download primary.
  assert.match(html, /function isMobileOrInApp\(\)/);
  assert.match(html, /if \(isMobileOrInApp\(\)\) \{/);
  assert.match(html, /btn\.style\.order = "-1"/);
  // Prefetch keeps the share sheet inside the tap gesture on iOS.
  assert.match(html, /function primeTaxCsv\(\)/);
  assert.match(html, /const text = taxCsvCache \|\| await fetchTaxCsvText\(\)/);
  // Mobile-clean cards, no wide table.
  assert.match(html, /\.tax-card\{min-width:0;overflow-wrap:anywhere/);
  assert.match(html, /@media \(max-width:560px\)\{\.tax-totals\{grid-template-columns:1fr\}/);
});
