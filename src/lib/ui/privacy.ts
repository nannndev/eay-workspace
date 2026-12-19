// Privacy mode: blur emails and project/session names for screen sharing. Driven by
// `html[data-privacy-emails|names="on"]` (set in themeEngine) plus the CSS in styles/privacy.css.

const EMAIL_RE = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;

export function isEmail(value: string | null | undefined): boolean {
  return Boolean(value && EMAIL_RE.test(value));
}

/** Class for a value that may be an email: blurred only when it actually is one. */
export function emailPrivacyClass(value: string | null | undefined): string {
  return isEmail(value) ? 'privacy-email' : '';
}

/** Class for project names and session titles. */
export const NAME_PRIVACY_CLASS = 'privacy-name';

/** `ab****@gmail.com`, for plain-text places CSS cannot blur (toasts). */
export function maskEmail(value: string): string {
  return value.replace(new RegExp(EMAIL_RE.source, 'gi'), (m) => {
    const [user, domain] = m.split('@');
    return `${user.slice(0, 2)}${'*'.repeat(Math.max(2, user.length - 2))}@${domain}`;
  });
}

/** Masks emails in `text` when email privacy is on. */
export function privacyText(text: string): string {
  if (typeof document === 'undefined') return text;
  return document.documentElement.dataset.privacyEmails === 'on' ? maskEmail(text) : text;
}

