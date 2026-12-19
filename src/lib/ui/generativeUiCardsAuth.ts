export interface DetectedAuthAction {
  url: string;
  provider: string;
  host: string;
}

const AUTH_URL_PATTERNS = [
  /\/sso\/session-requests\//i,
  /\/oauth2?\/authorize/i,
  /\/login\/device/i,
  /\/device\/activate/i,
  /\/authorize\?/i,
  /\/consent\?/i,
  /\/mcp\/auth/i,
];

function inferProviderName(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, '');
  if (h.includes('vercel.com')) return 'Vercel';
  if (h.includes('github.com')) return 'GitHub';
  if (h.includes('notion.so') || h.includes('notion.com')) return 'Notion';
  if (h.includes('linear.app')) return 'Linear';
  if (h.includes('figma.com')) return 'Figma';
  if (h.includes('slack.com')) return 'Slack';
  if (h.includes('supabase.com')) return 'Supabase';
  if (h.includes('stripe.com')) return 'Stripe';
  if (h.includes('sentry.io')) return 'Sentry';
  if (h.includes('atlassian.com')) return 'Atlassian';
  if (h.includes('cloudflare.com')) return 'Cloudflare';
  if (h.includes('google.com') || h.includes('accounts.google')) return 'Google';
  const root = h.split('.').slice(-2, -1)[0] || h;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

/** Extracts MCP step-up / SSO / OAuth authorization URLs from assistant markdown. */
export function extractAuthActions(content: string): DetectedAuthAction[] {
  const matches = content.match(/https?:\/\/[^\s<>()\]"']+/g);
  if (!matches) return [];
  const seen = new Set<string>();
  const out: DetectedAuthAction[] = [];

  for (const raw of matches) {
    const url = raw.replace(/[.,;:!?*`]+$/, '');
    if (seen.has(url)) continue;
    if (!AUTH_URL_PATTERNS.some((re) => re.test(url))) continue;
    try {
      const parsed = new URL(url);
      seen.add(url);
      out.push({
        url,
        provider: inferProviderName(parsed.hostname),
        host: parsed.hostname,
      });
    } catch {
      // Ignore malformed URLs.
    }
  }
  return out;
}
