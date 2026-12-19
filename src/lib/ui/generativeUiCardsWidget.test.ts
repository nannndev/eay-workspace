import { describe, expect, it } from 'vitest';
import { buildWidgetSrcDoc, isGenerativeWidgetLang } from './generativeUiCardsWidget';

describe('generativeUiCardsWidget', () => {
  it('recognizes widget languages', () => {
    expect(isGenerativeWidgetLang(' SVG ')).toBe(true);
    expect(isGenerativeWidgetLang('python')).toBe(false);
  });

  it('wraps fragments in a document with the resize script', () => {
    const doc = buildWidgetSrcDoc('<b>hi</b>', 'w1');
    expect(doc.startsWith('<!doctype html>')).toBe(true);
    expect(doc).toContain('<body><b>hi</b><script>');
    expect(doc).toContain('var id="w1"');
  });

  it('injects the resize script before </body> of a full document', () => {
    const doc = buildWidgetSrcDoc('<html><body>x</body></html>', 'w2');
    expect(doc).toMatch(/^<html><body>x<script>[\s\S]*<\/script><\/body><\/html>$/);
  });
});
