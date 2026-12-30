import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");
test("balanced phone frame only: no sideways overflow or zoom-out", () => {
  assert.match(html, /html,body\{max-width:100%;overflow-x:hidden\}/);
  assert.match(html, /\*,\*::before,\*::after\{box-sizing:border-box\}/);
  assert.match(html, /@media \(max-width:560px\)\{[\s\S]*\.hero\{padding:24px 0 22px;gap:20px\}/);
  assert.match(html, /\.stats,\.pf-grid,\.tax-totals\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.ok(!html.includes("section-tabs"), "no menu redesign");
});
