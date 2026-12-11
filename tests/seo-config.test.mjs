// Tests for the site's official address (src/lib/seo/config.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUCTION_DOMAIN, getBaseUrl } from "../src/lib/seo/config.ts";

test("the official address is menacyberwire.com", () => {
  assert.equal(PRODUCTION_DOMAIN, "https://menacyberwire.com");
  assert.equal(getBaseUrl(), "https://menacyberwire.com");
  assert.equal(getBaseUrl(""), "https://menacyberwire.com");
});

test("a configured address on menacyberwire.com is used, without its trailing slash", () => {
  assert.equal(getBaseUrl("https://menacyberwire.com/"), "https://menacyberwire.com");
  assert.equal(getBaseUrl(" https://staging.menacyberwire.com "), "https://staging.menacyberwire.com");
});

test("an address on any other domain, such as an old hosting address saved in the SEO settings, is ignored", () => {
  assert.equal(getBaseUrl("https://old-host.example.app"), "https://menacyberwire.com");
  assert.equal(getBaseUrl("https://menacyberwire.com.other-site.net"), "https://menacyberwire.com");
  assert.equal(getBaseUrl("not a web address"), "https://menacyberwire.com");
});
