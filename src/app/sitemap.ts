import { MetadataRoute } from "next";
import { CMS_DB } from "@/lib/cms/db";
import { getBaseUrl } from "@/lib/seo/config";
import { fetchCentralArticles } from "@/lib/central-cms";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const seoSettings = CMS_DB.getSEOSettings();
  const baseUrl = getBaseUrl(seoSettings.canonicalBaseUrl);

  const now = new Date();

  // Core public static sections
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/breaking`,
      lastModified: now,
      changeFrequency: "always",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/threats`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/daily-brief`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/mena`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/research`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/community`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/editorial-policy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];

  // Country desks for all 13 MENA nations
  const countries = CMS_DB.getCountries();
  const countryRoutes: MetadataRoute.Sitemap = countries.map((c) => ({
    url: `${baseUrl}/country/${c.slug || c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  // Categories
  const categories = CMS_DB.getCategories().filter((c) => c.isEnabled);
  const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${baseUrl}/category/${cat.slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  // Published articles only (excluding drafts, archived, and noindex)
  const articles = CMS_DB.getArticlesForSitemap();
  const articleRoutes: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${baseUrl}/article/${article.slug || article.id}`,
    lastModified: new Date(article.updatedAt || article.publishedAt || now),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  // Central CMS articles (published, within 7 days; [] when not configured). Local slugs win.
  const localUrls = new Set(articleRoutes.map((r) => r.url));
  const centralRoutes: MetadataRoute.Sitemap = (await fetchCentralArticles())
    .map((article) => ({
      url: `${baseUrl}/article/${article.slug}`,
      lastModified: new Date(article.updatedAt ?? article.publishedAt),
      changeFrequency: "daily" as const,
      priority: 0.8,
    }))
    .filter((r) => !localUrls.has(r.url));

  return [...staticRoutes, ...countryRoutes, ...categoryRoutes, ...articleRoutes, ...centralRoutes];
}
