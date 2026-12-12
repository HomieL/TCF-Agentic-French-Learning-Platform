import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site";

/** Public pages may be indexed; learner pages sit behind sign-in and the API is never useful to a crawler. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
