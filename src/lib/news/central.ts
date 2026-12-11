/**
 * Maps Central CMS articles (see ../central-cms.ts) to this site's NewsArticle shape.
 * Server-side only. Returns [] / null when CENTRAL_CMS_API_URL is not set.
 *
 * Severity and verification badges are this site's own editorial labels; the central platform
 * does not set them. Until the owner decides a mapping, central articles use the neutral defaults
 * below (documented in AI-News-Automation docs/IMPLEMENTATION_STATUS.md, decision W-MCW-1).
 */
import type { NewsArticle, NewsCategory } from "@/types/news";
import { fetchCentralArticle, fetchCentralArticles, type CentralArticle } from "@/lib/central-cms";

const DEFAULT_SEVERITY: NewsArticle["severity"] = "Medium";
const DEFAULT_VERIFICATION: NewsArticle["verificationStatus"] = "WATCH";
const DEFAULT_CATEGORY: NewsCategory = "Vulnerability";

const CATEGORY_RULES: [RegExp, NewsCategory][] = [
  [/ransomware/, "Ransomware"],
  [/breach|leak/, "Data Breach"],
  [/infrastructure|ics|scada/, "Critical Infrastructure"],
  [/apt|espionage|state/, "Espionage & APT"],
  [/vulnerab|cve|patch/, "Vulnerability"],
  [/policy|regulat|law|compliance/, "Policy & Regulation"],
  [/fintech|bank|payment/, "Fintech & Banking"],
  [/cloud|ai\b|artificial/, "Cloud & AI"],
];

function categoryFor(a: CentralArticle): NewsCategory {
  const key = `${a.category?.slug ?? ""} ${a.category?.name ?? ""}`.toLowerCase();
  return CATEGORY_RULES.find(([re]) => re.test(key))?.[1] ?? DEFAULT_CATEGORY;
}

export function centralToNewsArticle(a: CentralArticle): NewsArticle {
  const words = a.paragraphs.join(" ").split(/\s+/).filter(Boolean).length;
  return {
    id: `central-${a.id}`,
    slug: a.slug,
    title: a.title,
    description: a.excerpt ?? a.paragraphs[0] ?? "",
    content: a.paragraphs.join("\n\n"),
    sourceName: "MENA Cyber Wire Desk",
    sourceUrl: `/article/${a.slug}`,
    imageUrl: a.featuredImage ?? undefined,
    publishedAt: a.publishedAt,
    region: "MENA General",
    category: categoryFor(a),
    severity: DEFAULT_SEVERITY,
    verificationStatus: DEFAULT_VERIFICATION,
    tags: a.tags.map((t) => t.name),
    upvotes: 0,
    commentCount: 0,
    readTime: `${Math.max(1, Math.round(words / 200))} min`,
    author: a.author ?? undefined,
    updatedAt: a.updatedAt ?? undefined,
    isDemo: false,
  };
}

export async function getCentralNews(): Promise<NewsArticle[]> {
  return (await fetchCentralArticles()).map(centralToNewsArticle);
}

export async function getCentralNewsArticle(slug: string): Promise<NewsArticle | null> {
  const a = await fetchCentralArticle(slug);
  return a ? centralToNewsArticle(a) : null;
}
