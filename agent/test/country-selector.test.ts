import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");

test("tax country selector is prominent in wallet section before the lot form", () => {
  const wallet = html.indexOf('id="wallet"');
  const card = html.indexOf('id="taxCountryCard"');
  const lot = html.indexOf('id="lotForm"');
  assert.ok(wallet > -1 && card > wallet && lot > card, "country card must sit in wallet section before lot form");
  assert.match(html, /Step 1 · Before you add a lot/);
  assert.match(html, /🌍 Tax country/);
  assert.match(html, /id="walletCountrySelect"/);
  assert.match(html, /id="countryModePill"/);
  for (const code of ["NG", "US", "GB", "CA", "AU", "OTHER"]) {
    assert.match(html, new RegExp(`<option value="${code}"`));
  }
  assert.match(html, /31-day delayed buyback/);
  assert.match(html, /Instant buyback/);
});

test("hero, menu, wallet and simulator country selectors stay in sync and persist", () => {
  for (const id of ["countrySelect", "menuCountrySelect", "walletCountrySelect", "simulatorCountrySelect"]) {
    assert.match(html, new RegExp(`class="country country-select" id="${id}"`));
  }
  assert.match(html, /function syncCountrySelectors\(code\)/);
  assert.match(html, /document\.querySelectorAll\("\.country-select"\)\.forEach/);
  assert.match(html, /lsSet\("country", code\)/);
  assert.match(html, /syncCountrySelectors\(savedCountry\)/);
  // Menu must not close while the user is choosing a country.
  assert.match(html, /e\.target\.closest\("select,\.menu-country,\.menu-vault"\)/);
});

test("registration sends the selected country and existing country is shown honestly", () => {
  assert.match(html, /country: selectedCountry\(\), lot/);
  assert.match(html, /function selectedCountry\(\) \{\s+const el = \$\("walletCountrySelect"\)/);
  assert.match(html, /This vault is already registered under/);
  assert.match(html, /will not silently overwrite an existing registration/);
});
