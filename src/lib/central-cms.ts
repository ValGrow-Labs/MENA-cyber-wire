/**
 * Central CMS adapter (server-side only). Reads this website's published articles from the
 * Central CMS public API:  GET {CENTRAL_CMS_API_URL}/api/public/articles?website={slug}
 *
 * - OFF unless CENTRAL_CMS_API_URL is set: with no configuration the site behaves exactly as before.
 * - No credentials: the public API returns only published, unexpired articles of one website.
 * - Defence in depth: articles outside the 7-day window from their original published_at, from
 *   another website, or malformed are dropped here too.
 * - HTML is stripped; image URLs must be https. Failures return [] so existing content still renders.
 * Do not import this file from client components.
 */

export const DEFAULT_WEBSITE_SLUG = "mena-cyberwire";

export interface CentralCategory { id: string; name: string; slug: string }
export interface CentralTag { id: string; name: string; slug: string }
export interface CentralArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  paragraphs: string[];
  featuredImage: string | null;
  imageAlt: string | null;
  author: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  publishedAt: string;
  updatedAt: string | null;
  category: CentralCategory | null;
  tags: CentralTag[];
}

export const VISIBILITY_MS = 7 * 24 * 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 5000;
export const REVALIDATE_SECONDS = 60;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Env = Record<string, string | undefined>;
type FetchLike = (url: string, init?: Record<string, unknown>) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export function centralConfig(env: Env = process.env): { base: string; site: string } | null {
  const raw = env.CENTRAL_CMS_API_URL?.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  const site = (env.CENTRAL_CMS_WEBSITE_SLUG?.trim() || DEFAULT_WEBSITE_SLUG).toLowerCase();
  if (!SLUG_RE.test(site)) return null;
  return { base: url.toString().replace(/\/+$/, ""), site };
}

export function stripHtml(value: string): string {
  return value
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ");
}

export function toParagraphs(text: string): string[] {
  return stripHtml(text)
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);
}

export function isWithinWindow(publishedAt: string | null | undefined, now: Date): boolean {
  if (!publishedAt) return false;
  const t = Date.parse(publishedAt);
  if (Number.isNaN(t)) return false;
  return t <= now.getTime() && now.getTime() < t + VISIBILITY_MS;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function httpsUrl(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  try {
    return new URL(s).protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

function named(v: unknown): CentralCategory | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const id = str(r.id), name = str(r.name), slug = str(r.slug);
  return id && name && slug ? { id, name, slug } : null;
}

export function sanitizeArticle(raw: unknown, websiteId: string | null, now: Date): CentralArticle | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id), slug = str(r.slug), title = str(r.title), publishedAt = str(r.published_at);
  if (!id || !slug || !SLUG_RE.test(slug) || !title || !publishedAt) return null;
  if (websiteId && r.website_id !== websiteId) return null;
  if (!isWithinWindow(publishedAt, now)) return null;
  const content = typeof r.content === "string" ? r.content : "";
  const tags = Array.isArray(r.tags) ? r.tags.map(named).filter((t): t is CentralTag => t !== null) : [];
  return {
    id,
    slug,
    title: stripHtml(title).trim(),
    excerpt: str(r.excerpt) ? stripHtml(str(r.excerpt)!).trim() : null,
    content: stripHtml(content).trim(),
    paragraphs: toParagraphs(content),
    featuredImage: httpsUrl(r.featured_image),
    imageAlt: str(r.image_alt),
    author: str(r.author),
    seoTitle: str(r.seo_title),
    metaDescription: str(r.meta_description),
    canonicalUrl: httpsUrl(r.canonical_url),
    publishedAt,
    updatedAt: str(r.updated_at),
    category: named(r.category),
    tags,
  };
}

async function getJson(url: string, fetchImpl: FetchLike): Promise<unknown> {
  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: "application/json" },
    next: { revalidate: REVALIDATE_SECONDS },
  });
  return res.ok ? res.json() : null;
}

function websiteOf(body: unknown, site: string): { id: string | null } | null {
  if (!body || typeof body !== "object") return null;
  const w = (body as Record<string, unknown>).website as Record<string, unknown> | undefined;
  if (!w || w.slug !== site) return null; // never accept another website's content
  return { id: typeof w.id === "string" ? w.id : null };
}

export interface FetchOptions { fetchImpl?: FetchLike; now?: Date; env?: Env; limit?: number }

export async function fetchCentralArticles(opts: FetchOptions = {}): Promise<CentralArticle[]> {
  const cfg = centralConfig(opts.env);
  if (!cfg) return [];
  const now = opts.now ?? new Date();
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  try {
    const body = await getJson(`${cfg.base}/api/public/articles?website=${encodeURIComponent(cfg.site)}&limit=${limit}`,
      opts.fetchImpl ?? (fetch as unknown as FetchLike));
    const website = websiteOf(body, cfg.site);
    const list = (body as Record<string, unknown> | null)?.articles;
    if (!website || !Array.isArray(list)) return [];
    const seen = new Set<string>();
    return list
      .map((a) => sanitizeArticle(a, website.id, now))
      .filter((a): a is CentralArticle => a !== null && !seen.has(a.slug) && Boolean(seen.add(a.slug)));
  } catch {
    return [];
  }
}

export async function fetchCentralArticle(slug: string, opts: FetchOptions = {}): Promise<CentralArticle | null> {
  const cfg = centralConfig(opts.env);
  if (!cfg || !SLUG_RE.test(slug)) return null;
  try {
    const body = await getJson(
      `${cfg.base}/api/public/articles/${encodeURIComponent(slug)}?website=${encodeURIComponent(cfg.site)}`,
      opts.fetchImpl ?? (fetch as unknown as FetchLike));
    const website = websiteOf(body, cfg.site);
    if (!website) return null;
    return sanitizeArticle((body as Record<string, unknown>).article, website.id, opts.now ?? new Date());
  } catch {
    return null;
  }
}

/** Local content wins on a slug collision, so existing URLs never change meaning. */
export function mergeBySlug<T extends { slug: string }>(local: T[], central: T[]): T[] {
  const taken = new Set(local.map((a) => a.slug));
  return [...local, ...central.filter((a) => !taken.has(a.slug))];
}
