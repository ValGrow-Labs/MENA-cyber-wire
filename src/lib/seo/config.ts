export const PRODUCTION_DOMAIN = "https://menacyberwire.com";

/**
 * Returns a normalized canonical base URL without trailing slash.
 * Falls back to the production domain if undefined, empty, or still pointing at the old
 * Vercel address (mena-cyber-wire.vercel.app), which saved SEO settings may still hold.
 */
export function getBaseUrl(configuredUrl?: string): string {
  if (
    configuredUrl &&
    typeof configuredUrl === "string" &&
    configuredUrl.trim() !== "" &&
    !configuredUrl.includes("vercel.app")
  ) {
    return configuredUrl.trim().replace(/\/$/, "");
  }
  return PRODUCTION_DOMAIN;
}
