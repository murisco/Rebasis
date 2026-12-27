import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../../dashboard/index.html", import.meta.url), "utf8");

test("active vault switcher is first in the hamburger menu with clear selected state", () => {
  const menu = html.indexOf('id="siteMenu"');
  const vault = html.indexOf('class="menu-vault"');
  const firstLink = html.indexOf('<a href="#try">');
  assert.ok(menu > -1 && vault > menu && firstLink > vault, "vault switcher must be at the very top of the menu");
  assert.match(html, /🏦 Active vault/);
  assert.match(html, /Tap one to switch where deposits go/);
  assert.match(html, /id="useMyVaultBtn"[^>]*aria-pressed="false"/);
  assert.match(html, /id="useSharedVaultBtn"[^>]*aria-pressed="true">✓ Shared demo vault/);
  assert.match(html, /\.menu-vault button\[aria-pressed="true"\]\{[^}]*linear-gradient/);
  // Switching keeps the menu open so the new selected state is visible.
  assert.match(html, /e\.target\.closest\("select,\.menu-country,\.menu-vault"\)/);
});

test("menu scrolls within the mobile viewport and banner Switch opens it at the top", () => {
  assert.match(html, /\.site-menu\{[^}]*max-height:calc\(100dvh - 96px\)[^}]*overflow-y:auto/);
  assert.match(html, /id="switchVaultBtn"[^>]*>⇄ Switch vault<\/button>/);
  assert.match(html, /window\.__openVaultSwitcher = function/);
  assert.match(html, /siteMenu\.scrollTop = 0/);
  assert.match(html, /e\.target\.id === "switchVaultBtn"/);
});
