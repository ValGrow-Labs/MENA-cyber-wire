// Tests for the site's official address (src/lib/seo/config.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUCTION_DOMAIN, getBaseUrl } from "../src/lib/seo/config.ts";

test("the official address is menacyberwire.com", () => {
  assert.equal(PRODUCTION_DOMAIN, "https://menacyberwire.com");
  assert.equal(getBaseUrl(), "https://menacyberwire.com");
  assert.equal(getBaseUrl(""), "https://menacyberwire.com");
});

test("a configured address is used, without its trailing slash", () => {
  assert.equal(getBaseUrl("https://menacyberwire.com/"), "https://menacyberwire.com");
  assert.equal(getBaseUrl(" https://staging.menacyberwire.com "), "https://staging.menacyberwire.com");
});

test("the old Vercel address is ignored, even when it is still saved in the SEO settings", () => {
  assert.equal(getBaseUrl("https://mena-cyber-wire.vercel.app"), "https://menacyberwire.com");
  assert.equal(getBaseUrl("https://mena-cyber-wire.vercel.app/"), "https://menacyberwire.com");
});
