export function posthogRegion(host: string | undefined) {
  if (host === "https://us.posthog.com" || host === "https://us.i.posthog.com") return "us";
  if (host === "https://eu.posthog.com" || host === "https://eu.i.posthog.com") return "eu";
  return null;
}
