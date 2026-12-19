import { describe, expect, it } from 'vitest';
import { extractMarkdownQuestions, parseQuestionsBlock } from './interactiveQuestionCardParse';

describe('parseQuestionsBlock', () => {
  it('parses a questions object and normalizes fields', () => {
    expect(
      parseQuestionsBlock('{"questions":[{"question":" Color? ","options":["red"," blue ",""],"is_multi_select":true},{"question":""}]}')
    ).toEqual([{ question: 'Color?', options: ['red', 'blue'], multi_select: true, placeholder: undefined }]);
  });

  it('returns null for invalid JSON or no valid questions', () => {
    expect(parseQuestionsBlock('nope')).toBeNull();
    expect(parseQuestionsBlock('[]')).toBeNull();
  });
});

describe('extractMarkdownQuestions', () => {
  it('detects multiple-choice prompts', () => {
    const md = 'Q1: Pilih gaya desain?\n- A) Minimalis\n- B) Modern Bold\n';
    expect(extractMarkdownQuestions(md)).toEqual([
      { question: 'Pilih gaya desain?', options: ['A) Minimalis', 'B) Modern Bold'], multi_select: false },
    ]);
  });

  it('turns field bullets into one question each', () => {
    const md = 'Q1 - Data asli kedai:\n- nama kedai\n- alamat lengkap\n';
    expect(extractMarkdownQuestions(md).map((q) => q.question)).toEqual(['nama kedai', 'alamat lengkap']);
  });

  it('ignores short content and explicit question blocks', () => {
    expect(extractMarkdownQuestions('Q1: hi?')).toEqual([]);
    expect(extractMarkdownQuestions('```questions\n[]\n```\nQ1: Pilih gaya desain yang mana?')).toEqual([]);
  });
});
