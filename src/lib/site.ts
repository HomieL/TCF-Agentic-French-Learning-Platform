/** Names and links shown across the site. One place, so a rename is one edit. */
export const SITE_NAME = "TCF French Learning Platform";
export const SITE_DESCRIPTION =
  "Free adaptive French practice for TCF Canada, from zero to B2: lessons, writing feedback, spaced reviews and a learner model that remembers your mistakes.";
export const REPO_URL = "https://github.com/HomieL/TCF-Agentic-French-Learning-Platform";

/** The public origin, from the same variable Better Auth uses. Server-only. */
export function siteUrl(): string {
  return (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
