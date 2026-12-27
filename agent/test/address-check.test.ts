import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");
const server = readFileSync(new URL("../../dashboard/server.ts", import.meta.url), "utf8");

test("paste Stellar address check is prominent in the hero and clearly view-only", () => {
  const hero = html.indexOf('id="hero"');
  const check = html.indexOf('id="addressCheck"');
  const wallet = html.indexOf('id="wallet"');
  assert.ok(hero > -1 && check > hero && wallet > check, "address check must be in hero before wallet section");
  assert.match(html, /👀 Check any Stellar address/);
  assert.match(html, /View-only · no signing/);
  assert.match(html, /No wallet connection and <strong>no signing<\/strong>/);
  assert.match(html, /id="addressCheckAddr"/);
  assert.match(html, /id="addressCheckCost"/);
  assert.match(html, /Bought at \$\/XLM/);
  assert.match(html, />Check address<\/button>/);
});

test("address check validates G address and reads holdings/trustlines without signing", () => {
  assert.match(html, /\/\^G\[A-Z2-7\]\{55\}\$\/\.test\(addr\)/);
  assert.match(html, /fetch\("\/api\/holdings\?address=" \+ encodeURIComponent\(addr\)\)/);
  assert.match(html, /holdings\.find\(\(x\) => x\.isNative\)/);
  assert.match(html, /address-check-holdings/);
  assert.match(html, /x\.issuer/);
  assert.match(html, /Use this address view-only/);
  assert.match(html, /wallet\.viewOnly = true/);
  assert.match(server, /rateLimited\(req, "holdings", 60, 60_000\)/);
});

test("optional bought price estimates loss with country mode and honest labels", () => {
  assert.match(html, /Estimated unrealised loss:/);
  assert.match(html, /window\.__demoPrice/);
  assert.match(html, /window\.__priceSource = s\.price\.source/);
  assert.match(html, /plainPriceSource\(window\.__priceSource/);
  assert.match(html, /COUNTRY_UI\[selectedCountry\(\)\]/);
  assert.match(html, /country\.modeLabel/);
  assert.match(html, /full XLM balance as one purchase/);
  assert.match(html, /Actual harvests are capped per slice/);
  assert.match(html, /Estimate only — not tax advice/);
});
