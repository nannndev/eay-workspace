import { describe, expect, it } from 'vitest';
import { sanitizeAssistantOutput } from './sanitizeAssistantOutput';

describe('sanitizeAssistantOutput', () => {
  it('strips leaked Codex tool_uses, read_file, edit_file, and run_command JSON blobs from prose', () => {
    const raw =
      'Sekarang aku cek struktur app.{"path":"apps/macos/Sources/OpenNotchi/Notch/NotchScreenManager.swift","limit":260}' +
      '{"tool_uses":[{"recipient_name":"functions.mcp__eay_project__read_file","parameters":{"path":"a.swift"}}]}' +
      '{"command":"swift build","cwd":"apps/macos","timeout_ms":120000}' +
      '**Quick Capture + OCR** sudah selesai.';

    const clean = sanitizeAssistantOutput(raw);
    expect(clean).not.toContain('"limit":260');
    expect(clean).not.toContain('tool_uses');
    expect(clean).not.toContain('swift build');
    expect(clean).toContain('Sekarang aku cek struktur app.');
    expect(clean).toContain('**Quick Capture + OCR** sudah selesai.');
  });

  it('preserves JSON inside fenced code blocks', () => {
    const raw = 'Example:\n```json\n{"path":"src/app.ts","limit":260}\n```';
    expect(sanitizeAssistantOutput(raw)).toBe(raw);
  });

  it('preserves normal non-tool JSON in prose', () => {
    const raw = 'Response payload: {"status":"ok","count":3}';
    expect(sanitizeAssistantOutput(raw)).toBe(raw);
  });
});
