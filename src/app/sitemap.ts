import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site";

/** Only the pages a signed-out visitor can open. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/credits`, changeFrequency: "monthly", priority: 0.3 },
  ];
}
