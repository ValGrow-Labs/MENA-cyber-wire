// Unit tests for the Central CMS adapter. Run: node --test tests/central-cms.test.mjs
// No network: a fake fetch is injected. Node >= 23.6 runs the TypeScript module directly.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as cc from "../src/lib/central-cms.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const SITE = cc.DEFAULT_WEBSITE_SLUG;
const ENV = { CENTRAL_CMS_API_URL: "https://cms.example.test" };
const WID = "w-1";
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3600e3).toISOString();

function article(over = {}) {
  return { id: "a1", website_id: WID, slug: "story-one", title: "Story <b>one</b>", excerpt: "Short",
    content: "<p>First para.</p><p>Second <script>alert(1)</script>para.</p>", featured_image: "https://img.test/a.jpg",
    image_alt: "alt", author: "Desk", seo_title: "SEO", meta_description: "Meta", canonical_url: null,
    published_at: hoursAgo(2), updated_at: null, category: { id: "c1", name: "Cat", slug: "cat" },
    tags: [{ id: "t1", name: "Tag", slug: "tag" }], ...over };
}

function fakeFetch(body, calls = [], ok = true) {
  return async (url, init) => { calls.push({ url, init }); return { ok, json: async () => body }; };
}

test("disabled when CENTRAL_CMS_API_URL is not set: no request", async () => {
  const calls = [];
  assert.deepEqual(await cc.fetchCentralArticles({ env: {}, fetchImpl: fakeFetch({}, calls), now: NOW }), []);
  assert.equal(calls.length, 0);
});

test("unsafe base URLs are refused", () => {
  for (const url of ["http://cms.example.test", "ftp://x", "https://u:p@x.test", "https://x.test/?a=1", "not a url"]) {
    assert.equal(cc.centralConfig({ CENTRAL_CMS_API_URL: url }), null, url);
  }
  assert.ok(cc.centralConfig({ CENTRAL_CMS_API_URL: "http://localhost:3000" }));
});

test("fetches only this website, sanitises and keeps visible articles", async () => {
  const calls = [];
  const body = { website: { id: WID, slug: SITE }, articles: [article()] };
  const out = await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch(body, calls), now: NOW });
  assert.equal(calls[0].url, `https://cms.example.test/api/public/articles?website=${SITE}&limit=50`);
  assert.equal(out.length, 1);
  assert.equal(out[0].title, "Story one");
  assert.deepEqual(out[0].paragraphs, ["First para.", "Second para."]);
  assert.ok(!out[0].content.includes("alert"));
});

test("another website's response is rejected entirely", async () => {
  const body = { website: { id: "other", slug: "some-other-site" }, articles: [article({ website_id: "other" })] };
  assert.deepEqual(await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch(body), now: NOW }), []);
});

test("articles from another website id inside the response are dropped", async () => {
  const body = { website: { id: WID, slug: SITE }, articles: [article({ website_id: "intruder" })] };
  assert.deepEqual(await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch(body), now: NOW }), []);
});

test("7-day window enforced from published_at (boundaries)", async () => {
  const day = 24;
  const cases = [[7 * day - 0.01, 1], [7 * day, 0], [7 * day + 1, 0], [-1, 0]];
  for (const [age, expected] of cases) {
    const body = { website: { id: WID, slug: SITE }, articles: [article({ published_at: hoursAgo(age) })] };
    const out = await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch(body), now: NOW });
    assert.equal(out.length, expected, `age ${age}h`);
  }
});

test("drafts or malformed rows (no published_at, bad slug) are dropped", async () => {
  const body = { website: { id: WID, slug: SITE }, articles: [article({ published_at: null }),
    article({ slug: "../etc" }), article({ title: "" })] };
  assert.deepEqual(await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch(body), now: NOW }), []);
});

test("non-https images are dropped", async () => {
  const body = { website: { id: WID, slug: SITE }, articles: [article({ featured_image: "http://img.test/a.jpg" })] };
  const [a] = await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch(body), now: NOW });
  assert.equal(a.featuredImage, null);
});

test("API failure or timeout falls back to []", async () => {
  assert.deepEqual(await cc.fetchCentralArticles({ env: ENV, fetchImpl: fakeFetch({}, [], false), now: NOW }), []);
  const boom = async () => { throw new Error("timeout"); };
  assert.deepEqual(await cc.fetchCentralArticles({ env: ENV, fetchImpl: boom, now: NOW }), []);
  assert.equal(await cc.fetchCentralArticle("story-one", { env: ENV, fetchImpl: boom, now: NOW }), null);
});

test("single article lookup checks website and window", async () => {
  const ok = { website: { id: WID, slug: SITE }, article: article() };
  assert.equal((await cc.fetchCentralArticle("story-one", { env: ENV, fetchImpl: fakeFetch(ok), now: NOW })).slug, "story-one");
  const old = { website: { id: WID, slug: SITE }, article: article({ published_at: hoursAgo(200) }) };
  assert.equal(await cc.fetchCentralArticle("story-one", { env: ENV, fetchImpl: fakeFetch(old), now: NOW }), null);
  assert.equal(await cc.fetchCentralArticle("../x", { env: ENV, fetchImpl: fakeFetch(ok), now: NOW }), null);
});

test("local content wins on slug collision", () => {
  const merged = cc.mergeBySlug([{ slug: "a", v: "local" }], [{ slug: "a", v: "central" }, { slug: "b", v: "central" }]);
  assert.deepEqual(merged.map((m) => m.v), ["local", "central"]);
});
