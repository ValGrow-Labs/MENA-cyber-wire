export const PRODUCTION_DOMAIN = "https://menacyberwire.com";

const PRODUCTION_HOST = "menacyberwire.com";

/**
 * Returns a normalized canonical base URL without trailing slash.
 * A configured address is used only when it is on menacyberwire.com (or one of its subdomains);
 * anything else, such as an old hosting address still saved in the SEO settings, falls back to
 * the production domain.
 */
export function getBaseUrl(configuredUrl?: string): string {
  if (typeof configuredUrl === "string" && configuredUrl.trim() !== "") {
    const trimmed = configuredUrl.trim();
    try {
      const host = new URL(trimmed).hostname;
      if (host === PRODUCTION_HOST || host.endsWith(`.${PRODUCTION_HOST}`)) {
        return trimmed.replace(/\/$/, "");
      }
    } catch {
      // Not a web address: use the production domain.
    }
  }
  return PRODUCTION_DOMAIN;
}
