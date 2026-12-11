/**
 * Central CMS articles as MENA Cyber Wire news stories. Server code only.
 *
 * The Central CMS is our separate CMS that serves the five websites. It is not this site's own
 * CMS Admin panel (src/lib/cms, /cms-admin): Central CMS stories are read from its public API and
 * are never stored in, listed by or editable from the CMS Admin panel.
 *
 * The address comes from CENTRAL_CMS_URL (server-only). When it is unset the site works as before:
 * no requests are made and no Central CMS stories appear. They get the id "cms-<slug>", open at
 * /article/cms-<slug>, and carry the article body as `blocks`, which the article page renders with
 * React elements.
 *
 * This file has no "@/" or framework imports so that `node --test` can load it (see tests/cms.test.mjs).
 */
import { createCmsClient } from "./cms-client.ts";
import type { CmsArticle, CmsFetch } from "./cms-client.ts";
import type { NewsArticle, NewsCategory, ThreatSeverity } from "../../types/news";

/** This website's slug in the Central CMS. */
export const CENTRAL_CMS_SITE = "mena-cyberwire";
/** Every Central CMS story's id starts with this, followed by the article's slug. */
export const CENTRAL_CMS_ID_PREFIX = "cms-";
const SITE_NAME = "MENA Cyber Wire";
/** How many Central CMS stories the feed lists. Older ones are still found by id (getStory). */
const LIST_LIMIT = 50;

const CATEGORIES: Record<string, NewsCategory> = {
  "threats-incidents": "Data Breach",
  vulnerabilities: "Vulnerability",
  "policy-compliance": "Policy & Regulation",
};
/** Same fallback the live feed uses for stories it can't place. */
const DEFAULT_CATEGORY: NewsCategory = "Policy & Regulation";

const SEVERITIES: Record<string, ThreatSeverity> = {
  "threats-incidents": "High",
  vulnerabilities: "High",
  "policy-compliance": "Medium",
};
const DEFAULT_SEVERITY: ThreatSeverity = "Medium";

/** The site's category for a Central CMS category slug. `text` (title and excerpt) separates ransomware from other incidents. */
export function mapCategory(slug: string | undefined, text = ""): NewsCategory {
  const category = (slug && CATEGORIES[slug]) || DEFAULT_CATEGORY;
  if (slug === "threats-incidents" && /ransomware/i.test(text)) return "Ransomware";
  return category;
}

export function toNewsArticle(article: CmsArticle): NewsArticle {
  const id = `${CENTRAL_CMS_ID_PREFIX}${article.slug}`;
  const slug = article.category?.slug;
  const category = mapCategory(slug, `${article.title} ${article.excerpt}`);
  const source = article.source?.name && article.source.url ? article.source : null;
  return {
    // No `slug`: the site builds article links and canonical URLs from `slug || id`, and these
    // stories must stay at /article/cms-<slug>.
    id,
    title: article.title,
    description: article.excerpt,
    // The original publisher when the article credits one; otherwise the site published it itself.
    sourceName: source ? source.name : SITE_NAME,
    sourceUrl: source ? source.url : `/article/${id}`,
    imageUrl: article.imageUrl ?? undefined,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt ?? undefined,
    author: article.author || undefined,
    region: "MENA General",
    category,
    severity: (slug && SEVERITIES[slug]) || DEFAULT_SEVERITY,
    // Written from a publisher's report and approved by an editor, but not independently checked by the desk.
    verificationStatus: "WATCH",
    tags: Array.from(new Set([...article.tags, category])),
    upvotes: 0,
    commentCount: 0,
    readTime: `${article.readMinutes} min read`,
    isDemo: false,
    blocks: article.blocks,
  };
}

/** The live feed's duplicate key: lower case, letters, digits and single spaces, first 80 characters. */
const titleKey = (title: string) =>
  title.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);

/**
 * The Central CMS stories that don't repeat one of the site's own: a story whose id or title
 * matches one of `own` (or an earlier Central CMS story) is dropped.
 */
export function withoutClashes(own: { id: string; title: string }[], cms: NewsArticle[]): NewsArticle[] {
  const ids = new Set(own.map((a) => a.id));
  const titles = new Set(own.map((a) => titleKey(a.title)));
  return cms.filter((a) => {
    const key = titleKey(a.title);
    if (ids.has(a.id) || titles.has(key)) return false;
    ids.add(a.id);
    titles.add(key);
    return true;
  });
}

/**
 * The site's stories plus the Central CMS stories, newest first. The site's own story wins when
 * one clashes (see withoutClashes). With nothing to add, `own` is returned as it is.
 */
export function mergeCentralCmsArticles(own: NewsArticle[], cms: NewsArticle[]): NewsArticle[] {
  const added = withoutClashes(own, cms);
  if (added.length === 0) return own;
  return [...own, ...added].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

/** One Central CMS story with what its page's metadata needs. */
export interface CentralCmsStory {
  article: NewsArticle;
  /** The CMS's SEO title; the article title when the CMS has none. */
  seoTitle: string;
  /** The CMS's meta description; the excerpt when the CMS has none. */
  seoDescription: string;
}

export interface CentralCmsNewsOptions {
  /** The Central CMS address (CENTRAL_CMS_URL). Empty or missing turns Central CMS stories off. */
  baseUrl: string | undefined;
  fetchImpl?: CmsFetch;
  log?: (message: string) => void;
}

export interface CentralCmsNews {
  enabled: boolean;
  /** Published stories, newest first; [] when off or when the CMS can't be reached. Never throws. */
  getArticles(): Promise<NewsArticle[]>;
  /** One story by its "cms-<slug>" id; null for other ids, unknown slugs or an unreachable CMS. Never throws. */
  getStory(id: string): Promise<CentralCmsStory | null>;
}

export function createCentralCmsNews(options: CentralCmsNewsOptions): CentralCmsNews {
  const client = createCmsClient({
    baseUrl: options.baseUrl,
    site: CENTRAL_CMS_SITE,
    fetchImpl: options.fetchImpl,
    log: options.log,
    // Not Next's data cache: every page that reads the CMS renders per request (force-dynamic),
    // and on Next 14 a failed background refresh of a cached fetch (CMS down) hangs that page.
    // The client already keeps answers for 60 s and serves the last good ones for an hour.
    fetchInit: { cache: "no-store" },
  });
  return {
    enabled: client.enabled,
    async getArticles() {
      return (await client.listArticles(LIST_LIMIT)).map(toNewsArticle);
    },
    async getStory(id) {
      if (typeof id !== "string" || !id.startsWith(CENTRAL_CMS_ID_PREFIX)) return null;
      const article = await client.getArticle(id.slice(CENTRAL_CMS_ID_PREFIX.length));
      if (!article) return null;
      return { article: toNewsArticle(article), seoTitle: article.seoTitle, seoDescription: article.metaDescription };
    },
  };
}

let shared: CentralCmsNews | undefined;
/** Created on first use, so CENTRAL_CMS_URL is read when the server runs, not when it is built. */
const sharedCentralCmsNews = () => (shared ??= createCentralCmsNews({ baseUrl: process.env.CENTRAL_CMS_URL }));

export const getCentralCmsArticles = () => sharedCentralCmsNews().getArticles();
export const getCentralCmsStory = (id: string) => sharedCentralCmsNews().getStory(id);
