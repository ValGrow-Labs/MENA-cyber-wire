// Tests for the Central CMS adapter (src/lib/cms/cms-news.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CMS_SITE,
  createCmsNews,
  mapCategory,
  mergeCmsArticles,
  toNewsArticle,
} from "../src/lib/cms/cms-news.ts";

/** A CmsArticle as the client returns it. */
function cmsArticle(overrides = {}) {
  return {
    id: "264379bf-ce61-4899-8a95-6f8458e9b37c",
    slug: "github-breach",
    title: "GitHub Says Enterprise Customer Data Was Exposed",
    excerpt: "GitHub has notified enterprise customers.",
    blocks: [
      { type: "p", inlines: [{ text: "GitHub has begun notifying customers." }] },
      { type: "ul", items: [[{ text: "Tighter extension rules" }]] },
      {
        type: "p",
        inlines: [{ text: "Source: " }, { text: "SecurityWeek", href: "https://www.securityweek.com/github/" }],
      },
    ],
    author: "MENA Cyber Wire Staff",
    publishedAt: "2026-12-11T13:48:18.468Z",
    updatedAt: null,
    category: { slug: "threats-incidents", name: "Threats & Incidents" },
    tags: ["GitHub"],
    imageUrl: null,
    imageAlt: null,
    seoTitle: "GitHub Confirms Customer Data Stolen",
    metaDescription: "GitHub notified enterprise customers.",
    readMinutes: 3,
    source: { name: "SecurityWeek", url: "https://www.securityweek.com/github/" },
    ...overrides,
  };
}

/** A row as the CMS public API sends it. */
function apiRow(overrides = {}) {
  return {
    id: "c88f4246-6899-4098-8747-8530f7182f8f",
    slug: "chaos-ransomware-takedown",
    title: "Police Dismantle Chaos Ransomware Infrastructure",
    excerpt: "An international operation took down the group's servers.",
    content:
      '<p>German police have announced a takedown.</p><p>Source: <a href="https://www.securityweek.com/chaos/">SecurityWeek</a></p>',
    author: "MENA Cyber Wire Staff",
    published_at: "2026-12-11T13:48:18.451978+00:00",
    updated_at: null,
    category: { id: "x", name: "Threats & Incidents", slug: "threats-incidents" },
    tags: [],
    featured_image: null,
    ...overrides,
  };
}

function feedItem(overrides = {}) {
  return {
    id: "pub-1",
    title: "Wire story",
    description: "",
    sourceName: "The Record",
    sourceUrl: "https://therecord.media/x",
    publishedAt: "2026-12-11T10:00:00.000Z",
    region: "Global",
    category: "Vulnerability",
    severity: "Medium",
    verificationStatus: "WATCH",
    tags: [],
    upvotes: 0,
    commentCount: 0,
    isDemo: false,
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const quiet = () => {};

// ---------------------------------------------------------------------------------------------
// Mapping

test("toNewsArticle maps a CMS article to a NewsArticle", () => {
  const a = toNewsArticle(cmsArticle());
  assert.equal(a.id, "cms-github-breach");
  assert.equal(a.title, "GitHub Says Enterprise Customer Data Was Exposed");
  assert.equal(a.description, "GitHub has notified enterprise customers.");
  assert.equal(a.sourceName, "SecurityWeek");
  assert.equal(a.sourceUrl, "https://www.securityweek.com/github/");
  assert.equal(a.publishedAt, "2026-12-11T13:48:18.468Z");
  assert.equal(a.region, "MENA General");
  assert.equal(a.country, undefined);
  assert.equal(a.category, "Data Breach");
  assert.equal(a.severity, "High");
  assert.equal(a.verificationStatus, "WATCH");
  assert.equal(a.upvotes, 0);
  assert.equal(a.commentCount, 0);
  assert.equal(a.readTime, "3 min read");
  assert.equal(a.isDemo, false);
  assert.equal(a.imageUrl, undefined);
  assert.deepEqual(a.tags, ["GitHub", "Data Breach"]);
  assert.deepEqual(a.blocks, cmsArticle().blocks);
  assert.ok(!a.id.startsWith("mcw-desk-"), "CMS stories must not be treated as desk background pieces");
});

test("toNewsArticle credits the site itself when the article has no source line", () => {
  const a = toNewsArticle(cmsArticle({ source: null }));
  assert.equal(a.sourceName, "MENA Cyber Wire");
  assert.equal(a.sourceUrl, "/article/cms-github-breach");
});

test("toNewsArticle keeps a CMS image and does not repeat a tag", () => {
  const a = toNewsArticle(
    cmsArticle({ imageUrl: "https://cms.example.com/media/a.jpg", tags: ["Data Breach", "GitHub"] })
  );
  assert.equal(a.imageUrl, "https://cms.example.com/media/a.jpg");
  assert.deepEqual(a.tags, ["Data Breach", "GitHub"]);
});

test("category and severity follow the CMS category, with defaults", () => {
  const vuln = toNewsArticle(cmsArticle({ category: { slug: "vulnerabilities", name: "Vulnerabilities" } }));
  assert.equal(vuln.category, "Vulnerability");
  assert.equal(vuln.severity, "High");

  const policy = toNewsArticle(cmsArticle({ category: { slug: "policy-compliance", name: "Policy" } }));
  assert.equal(policy.category, "Policy & Regulation");
  assert.equal(policy.severity, "Medium");

  const none = toNewsArticle(cmsArticle({ category: null }));
  assert.equal(none.category, "Policy & Regulation");
  assert.equal(none.severity, "Medium");

  const unknown = toNewsArticle(cmsArticle({ category: { slug: "something-new", name: "New" } }));
  assert.equal(unknown.category, "Policy & Regulation");
  assert.equal(unknown.severity, "Medium");
});

test("mapCategory files ransomware incidents under Ransomware", () => {
  assert.equal(mapCategory("threats-incidents", "Police dismantle Chaos ransomware infrastructure"), "Ransomware");
  assert.equal(mapCategory("threats-incidents", "Avant discloses data breach"), "Data Breach");
  assert.equal(mapCategory("vulnerabilities", "Ransomware gangs exploit a new flaw"), "Vulnerability");
  assert.equal(mapCategory(undefined, "Ransomware"), "Policy & Regulation");
});

// ---------------------------------------------------------------------------------------------
// Merging

test("mergeCmsArticles adds CMS stories and sorts everything newest first", () => {
  const feed = [
    feedItem({ id: "pub-old", title: "Old", publishedAt: "2026-12-01T00:00:00.000Z" }),
    feedItem({ id: "pub-new", title: "New", publishedAt: "2026-12-11T12:00:00.000Z" }),
  ];
  const cms = [
    toNewsArticle(cmsArticle({ slug: "a", title: "CMS A", publishedAt: "2026-12-11T13:00:00.000Z" })),
    toNewsArticle(cmsArticle({ slug: "b", title: "CMS B", publishedAt: "2026-12-05T00:00:00.000Z" })),
  ];
  const merged = mergeCmsArticles(feed, cms);
  assert.deepEqual(
    merged.map((a) => a.id),
    ["cms-a", "pub-new", "cms-b", "pub-old"]
  );
  assert.deepEqual(feed.map((a) => a.id), ["pub-old", "pub-new"], "the feed array is not changed");
});

test("mergeCmsArticles keeps the site's own story when a CMS story clashes with it", () => {
  const feed = [
    feedItem({ id: "pub-1", title: "GitHub says enterprise customer data was exposed!" }),
    feedItem({ id: "cms-same-id", title: "Something else" }),
  ];
  const cms = [
    toNewsArticle(cmsArticle({ slug: "github", title: "GitHub Says Enterprise Customer Data Was Exposed" })),
    toNewsArticle(cmsArticle({ slug: "same-id", title: "A different title" })),
    toNewsArticle(cmsArticle({ slug: "fresh", title: "A fresh story" })),
  ];
  const merged = mergeCmsArticles(feed, cms);
  assert.deepEqual(merged.map((a) => a.id).sort(), ["cms-fresh", "cms-same-id", "pub-1"]);
  assert.equal(merged.find((a) => a.id === "cms-same-id").title, "Something else");
});

test("mergeCmsArticles returns the feed untouched when there are no CMS stories", () => {
  const feed = [feedItem({ id: "b", publishedAt: "2026-01-01T00:00:00.000Z" }), feedItem({ id: "a" })];
  assert.equal(mergeCmsArticles(feed, []), feed);
});

// ---------------------------------------------------------------------------------------------
// Loading from the CMS

test("off when CENTRAL_CMS_URL is unset: no requests, no stories", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return jsonResponse({ articles: [] });
  };
  for (const baseUrl of [undefined, "", "   "]) {
    const news = createCmsNews({ baseUrl, fetchImpl, log: quiet });
    assert.equal(news.enabled, false);
    assert.deepEqual(await news.getCmsArticles(), []);
    assert.equal(await news.getCmsArticle("cms-github-breach"), null);
  }
  assert.equal(calls, 0);
});

test("getCmsArticles reads this site's published articles and maps them", async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, init });
    return jsonResponse({ articles: [apiRow(), { broken: true }] });
  };
  const news = createCmsNews({ baseUrl: "http://cms.test/", fetchImpl, log: quiet });
  assert.equal(CMS_SITE, "mena-cyberwire");
  assert.equal(news.enabled, true);

  const list = await news.getCmsArticles();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "http://cms.test/api/public/articles?website=mena-cyberwire&limit=50");
  assert.deepEqual(seen[0].init.next, { revalidate: 60 });

  assert.equal(list.length, 1);
  const [a] = list;
  assert.equal(a.id, "cms-chaos-ransomware-takedown");
  assert.equal(a.category, "Ransomware");
  assert.equal(a.sourceName, "SecurityWeek");
  assert.equal(a.sourceUrl, "https://www.securityweek.com/chaos/");
  assert.equal(a.publishedAt, "2026-12-11T13:48:18.451Z");
  assert.equal(a.blocks[0].type, "p");
  assert.equal(a.blocks[0].inlines[0].text, "German police have announced a takedown.");
});

test("getCmsArticle looks a story up by its cms- id", async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    if (url.includes("/missing")) return jsonResponse({ error: "not found" }, 404);
    return jsonResponse({ article: apiRow() });
  };
  const news = createCmsNews({ baseUrl: "http://cms.test", fetchImpl, log: quiet });

  const a = await news.getCmsArticle("cms-chaos-ransomware-takedown");
  assert.equal(a.id, "cms-chaos-ransomware-takedown");
  assert.equal(seen[0], "http://cms.test/api/public/articles/chaos-ransomware-takedown?website=mena-cyberwire");

  assert.equal(await news.getCmsArticle("cms-missing"), null);
  assert.equal(await news.getCmsArticle("pub-12345"), null);
  assert.equal(await news.getCmsArticle("mcw-desk-pan-os-3400"), null);
  assert.equal(seen.length, 2, "ids that are not CMS ids never reach the CMS");
});

test("a CMS that can't be reached gives no stories instead of an error", async () => {
  const fetchImpl = async () => {
    throw new TypeError("fetch failed");
  };
  const news = createCmsNews({ baseUrl: "http://127.0.0.1:9", fetchImpl, log: quiet });
  assert.deepEqual(await news.getCmsArticles(), []);
  assert.equal(await news.getCmsArticle("cms-anything"), null);
});
