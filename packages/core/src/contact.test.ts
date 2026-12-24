import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeBusinessLink } from "@followy/db";

test("signup link: Facebook pages and websites, typed or pasted", () => {
  assert.equal(normalizeBusinessLink("facebook.com/mybrand"), "https://facebook.com/mybrand");
  assert.equal(normalizeBusinessLink(" https://www.facebook.com/profile.php?id=100 "), "https://www.facebook.com/profile.php?id=100");
  assert.equal(normalizeBusinessLink("www.mybrand.com.bd"), "https://www.mybrand.com.bd/");
});

test("signup link: names, emails and links that lead nowhere are refused", () => {
  for (const bad of ["", "My Brand", "mybrand", "me@gmail.com", "facebook.com", "https://m.facebook.com/", "javascript:alert(1)", "ftp://x.com", "1.2.3.4"]) {
    assert.equal(normalizeBusinessLink(bad), null, bad);
  }
});
