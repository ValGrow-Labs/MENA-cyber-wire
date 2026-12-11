/**
 * Central CMS articles as MENA Cyber Wire news stories. Server code only.
 *
 * The CMS address comes from CENTRAL_CMS_URL (server-only). When it is unset the site works as
 * before: no requests are made and no CMS stories appear. CMS stories get the id "cms-<slug>" and
 * carry the article body as `blocks`, which the article page renders with React elements.
 *
 * This file has no "@/" or framework imports so that `node --test` can load it (see tests/cms.test.mjs).
 */
import { createCmsClient } from "./cms-client.ts";
import type { CmsArticle, CmsFetch } from "./cms-client.ts";
import type { NewsArticle, NewsCategory, ThreatSeverity } from "../../types/news";

/** This website's slug in the Central CMS. */
export const CMS_SITE = "mena-cyberwire";
/** Every CMS story's id starts with this, followed by the article's slug. */
export const CMS_ID_PREFIX = "cms-";
const SITE_NAME = "MENA Cyber Wire";
/** How many CMS stories the feed lists. Older ones are still found by id (getCmsArticle). */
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

/** The site's category for a CMS category slug. `text` (title and excerpt) separates ransomware from other incidents. */
export function mapCategory(slug: string | undefined, text = ""): NewsCategory {
  const category = (slug && CATEGORIES[slug]) || DEFAULT_CATEGORY;
  if (slug === "threats-incidents" && /ransomware/i.test(text)) return "Ransomware";
  return category;
}

export function toNewsArticle(article: CmsArticle): NewsArticle {
  const id = `${CMS_ID_PREFIX}${article.slug}`;
  const slug = article.category?.slug;
  const category = mapCategory(slug, `${article.title} ${article.excerpt}`);
  const source = article.source?.name && article.source.url ? article.source : null;
  return {
    id,
    title: article.title,
    description: article.excerpt,
    // The original publisher when the article credits one; otherwise the site published it itself.
    sourceName: source ? source.name : SITE_NAME,
    sourceUrl: source ? source.url : `/article/${id}`,
    imageUrl: article.imageUrl ?? undefined,
    publishedAt: article.publishedAt,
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
 * The feed plus the CMS stories, newest first. A CMS story whose id or title matches one of the
 * site's own stories is dropped. With nothing to add, the feed is returned as it is.
 */
export function mergeCmsArticles(feed: NewsArticle[], cms: NewsArticle[]): NewsArticle[] {
  const ids = new Set(feed.map((a) => a.id));
  const titles = new Set(feed.map((a) => titleKey(a.title)));
  const added = cms.filter((a) => {
    const key = titleKey(a.title);
    if (ids.has(a.id) || titles.has(key)) return false;
    ids.add(a.id);
    titles.add(key);
    return true;
  });
  if (added.length === 0) return feed;
  return [...feed, ...added].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export interface CmsNewsOptions {
  /** The CMS address (CENTRAL_CMS_URL). Empty or missing turns CMS stories off. */
  baseUrl: string | undefined;
  fetchImpl?: CmsFetch;
  log?: (message: string) => void;
}

export interface CmsNews {
  enabled: boolean;
  /** Published CMS stories, newest first; [] when off or when the CMS can't be reached. Never throws. */
  getCmsArticles(): Promise<NewsArticle[]>;
  /** One CMS story by its "cms-<slug>" id; null for other ids, unknown slugs or an unreachable CMS. Never throws. */
  getCmsArticle(id: string): Promise<NewsArticle | null>;
}

export function createCmsNews(options: CmsNewsOptions): CmsNews {
  const client = createCmsClient({
    baseUrl: options.baseUrl,
    site: CMS_SITE,
    fetchImpl: options.fetchImpl,
    log: options.log,
    fetchInit: { next: { revalidate: 60 } },
  });
  return {
    enabled: client.enabled,
    async getCmsArticles() {
      return (await client.listArticles(LIST_LIMIT)).map(toNewsArticle);
    },
    async getCmsArticle(id) {
      if (typeof id !== "string" || !id.startsWith(CMS_ID_PREFIX)) return null;
      const article = await client.getArticle(id.slice(CMS_ID_PREFIX.length));
      return article ? toNewsArticle(article) : null;
    },
  };
}

let shared: CmsNews | undefined;
/** Created on first use, so CENTRAL_CMS_URL is read when the server runs, not when it is built. */
const sharedCmsNews = () => (shared ??= createCmsNews({ baseUrl: process.env.CENTRAL_CMS_URL }));

export const getCmsArticles = () => sharedCmsNews().getCmsArticles();
export const getCmsArticle = (id: string) => sharedCmsNews().getCmsArticle(id);
