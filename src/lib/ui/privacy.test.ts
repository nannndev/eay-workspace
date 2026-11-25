import { describe, expect, it } from 'vitest';
import { emailPrivacyClass, isEmail, maskEmail } from './privacy';

describe('privacy helpers', () => {
  it('only treats real emails as emails', () => {
    expect(isEmail('yubi.dev@gmail.com')).toBe(true);
    expect(isEmail('Work account')).toBe(false);
    expect(isEmail('key:abc')).toBe(false);
    expect(emailPrivacyClass('acc_123')).toBe('');
    expect(emailPrivacyClass('a@b.io')).toBe('privacy-email');
  });
  it('masks the local part and keeps the domain', () => {
    expect(maskEmail('Signed in as yubidev@gmail.com')).toBe('Signed in as yu*****@gmail.com');
    expect(maskEmail('ab@x.co')).toBe('ab**@x.co');
  });
});
