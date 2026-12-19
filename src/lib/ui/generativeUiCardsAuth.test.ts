import { describe, expect, it } from 'vitest';
import { extractAuthActions } from './generativeUiCardsAuth';

describe('extractAuthActions', () => {
  it('finds auth URLs, strips trailing punctuation, dedupes and names the provider', () => {
    const text =
      'Open https://vercel.com/sso/session-requests/abc. Again: https://vercel.com/sso/session-requests/abc and https://example.com/docs';
    expect(extractAuthActions(text)).toEqual([
      { url: 'https://vercel.com/sso/session-requests/abc', provider: 'Vercel', host: 'vercel.com' },
    ]);
  });

  it('falls back to the capitalized second-level domain', () => {
    expect(extractAuthActions('https://auth.acme.io/oauth/authorize?x=1')[0].provider).toBe('Acme');
  });

  it('returns [] without URLs', () => {
    expect(extractAuthActions('no links here')).toEqual([]);
  });
});
