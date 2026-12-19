import { WorkspaceMode } from '../../types/gateway';
import type { InteractiveQuestionItem } from '../../components/ui/InteractiveQuestionCard';

export type ResearchIntentKind =
  | 'comparison'
  | 'architecture'
  | 'market'
  | 'troubleshooting'
  | 'general';

export interface ResearchClarifyPlan {
  intent: ResearchIntentKind;
  isIndonesian: boolean;
  title: string;
  subtitle: string;
  questions: InteractiveQuestionItem[];
}

const INDONESIAN_HINT_RE =
  /\b(yang|untuk|dengan|apa|bagaimana|bandingkan|banding|riset|tentang|terbaik|kenapa|gimana|rekomendasi|kelebihan|kekurangan|buat|tolong|cariin|analisa|analisis)\b/i;

export function detectIndonesianPrompt(text: string): boolean {
  return INDONESIAN_HINT_RE.test(text);
}

export function classifyResearchIntent(prompt: string): ResearchIntentKind {
  const p = prompt.toLowerCase();
  if (/\b(vs|versus|compare|comparison|banding|bandingkan|atau|better than|mana yang lebih)\b/.test(p)) {
    return 'comparison';
  }
  if (/\b(architecture|arsitektur|system design|database|backend|frontend|api|framework|stack|infra|deploy|scale|security)\b/.test(p)) {
    return 'architecture';
  }
  if (/\b(market|pasar|competitor|kompetitor|pricing|harga|bisnis|business|saas|startup|trend|tren|strategi|strategy)\b/.test(p)) {
    return 'market';
  }
  if (/\b(error|bug|crash|slow|lambat|latency|memory leak|debug|kenapa gagal|fix|benchmark|optimasi|optimize)\b/.test(p)) {
    return 'troubleshooting';
  }
  return 'general';
}

/**
 * Decides whether a new prompt in Research mode is broad enough to benefit from a
 * quick interactive scoping card before running full synthesis.
 */
export function shouldPromptResearchClarification(prompt: string, existingMessageCount: number): boolean {
  const trimmed = prompt.trim();
  if (existingMessageCount > 0) return false;
  if (trimmed.length < 6 || trimmed.length > 260) return false;
  // Skip if user already provided structured multi-line constraints or explicit answers
  if (trimmed.includes('\n- ') || trimmed.includes('```')) return false;
  return true;
}

/**
 * Builds context-aware clarifying questions tailored to the user's research topic and language.
 */
export function buildResearchClarifyPlan(prompt: string): ResearchClarifyPlan {
  const intent = classifyResearchIntent(prompt);
  const isId = detectIndonesianPrompt(prompt);

  if (intent === 'comparison') {
    return {
      intent,
      isIndonesian: isId,
      title: isId ? 'Fokuskan Riset Perbandingan' : 'Scope Your Comparison Research',
      subtitle: isId
        ? 'Pilih sudut pandang & format visual yang paling cocok'
        : 'Pick your focus criteria and interactive visual output',
      questions: [
        {
          question: isId
            ? 'Kriteria apa yang paling penting untuk dibandingkan?'
            : 'Which evaluation criteria matter most?',
          multi_select: true,
          options: isId
            ? [
                'Performa & skalabilitas',
                'Developer experience & ekosistem',
                'Biaya & maintenance jangka panjang',
                'Keamanan & kesiapan produksi',
              ]
            : [
                'Performance & scalability',
                'Developer experience & ecosystem',
                'Cost & long-term maintenance',
                'Security & production readiness',
              ],
        },
        {
          question: isId
            ? 'Bentuk output interaktif apa yang diinginkan?'
            : 'Preferred interactive output format?',
          options: isId
            ? [
                'Comparison Matrix interaktif + Rekomendasi',
                'Kartu Trade-off (Pro/Kontra) + Keputusan',
                'Benchmark Metrics + Ringkasan Eksekutif',
              ]
            : [
                'Interactive Comparison Matrix + Recommendation',
                'Decision & Trade-offs Cards (Pros/Cons)',
                'Benchmark Metrics + Executive Summary',
              ],
        },
        {
          question: isId ? 'Konteks skala atau use-case kamu?' : 'Target scale or use-case?',
          options: isId
            ? [
                'MVP / Solo dev (cepat & simpel)',
                'Tim kecil / startup bertumbuh',
                'Skala produksi / enterprise',
              ]
            : [
                'MVP / Solo builder (fast & simple)',
                'Growing startup team',
                'Production / enterprise scale',
              ],
        },
      ],
    };
  }

  if (intent === 'architecture') {
    return {
      intent,
      isIndonesian: isId,
      title: isId ? 'Klarifikasi Riset Arsitektur' : 'Clarify Technical Research Scope',
      subtitle: isId
        ? 'Supaya rekomendasi teknis & komponen visualnya tepat sasaran'
        : 'Tailor the technical depth and generative visual blocks',
      questions: [
        {
          question: isId
            ? 'Fokus utama riset teknis ini apa?'
            : 'What is the primary angle for this investigation?',
          multi_select: true,
          options: isId
            ? [
                'Desain arsitektur & pola terbaik',
                'Trade-off antar opsi & bottleneck',
                'Roadmap implementasi bertahap',
                'Benchmark performa & risiko keamanan',
              ]
            : [
                'Architecture patterns & best practices',
                'Option trade-offs & bottlenecks',
                'Phased implementation roadmap',
                'Performance benchmarks & security risks',
              ],
        },
        {
          question: isId
            ? 'Format Generative UI yang paling membantu?'
            : 'Most useful Generative UI view?',
          options: isId
            ? [
                'Decision & Trade-off Cards + Roadmap',
                'Comparison Matrix + Benchmark Chart',
                'Technical RFC lengkap dengan sitasi',
              ]
            : [
                'Decision & Trade-off Cards + Roadmap',
                'Comparison Matrix + Benchmark Chart',
                'Complete Technical RFC with sources',
              ],
        },
      ],
    };
  }

  if (intent === 'market') {
    return {
      intent,
      isIndonesian: isId,
      title: isId ? 'Fokuskan Riset Pasar & Produk' : 'Scope Market & Product Research',
      subtitle: isId
        ? 'Tentukan dimensi riset sebelum menggali sumber'
        : 'Focus the research dimensions before gathering findings',
      questions: [
        {
          question: isId ? 'Aspek apa yang ingin didalami?' : 'Which dimensions should we cover?',
          multi_select: true,
          options: isId
            ? [
                'Pemetaan kompetitor & fitur kunci',
                'Model harga (pricing) & monetisasi',
                'Peluang celah pasar & diferensiasi',
                'Risiko & tren terbaru',
              ]
            : [
                'Competitor landscape & key features',
                'Pricing models & monetization',
                'Market gaps & differentiation',
                'Risks & latest trends',
              ],
        },
        {
          question: isId ? 'Format penyajian hasil?' : 'Preferred report format?',
          options: isId
            ? [
                'Matriks Kompetitor + Rekomendasi Strategi',
                'Ringkasan Eksekutif + Metrik Utama',
                'Action Plan / Roadmap Go-to-Market',
              ]
            : [
                'Competitor Matrix + Strategy Recommendation',
                'Executive Brief + Key Metrics',
                'Go-to-Market Roadmap & Next Steps',
              ],
        },
      ],
    };
  }

  return {
    intent,
    isIndonesian: isId,
    title: isId ? 'Arahkan Riset Biar Lebih Tajam' : 'Focus Your Research Scope',
    subtitle: isId
      ? 'Jawab singkat biar hasil & visualnya langsung sesuai konteks'
      : 'Quick preferences so findings and interactive cards match your goal',
    questions: [
      {
        question: isId ? 'Tujuan utama riset ini untuk apa?' : 'What is your primary goal?',
        options: isId
          ? [
              'Ambil keputusan (bandingkan opsi & trade-off)',
              'Pahami konsep secara mendalam dari dasar',
              'Cari angka/fakta terbaru beserta sumber',
              'Susun rencana eksekusi / roadmap',
            ]
          : [
              'Make a decision (compare options & trade-offs)',
              'Understand deeply from first principles',
              'Gather latest facts & cited sources',
              'Build an actionable execution roadmap',
            ],
      },
      {
        question: isId ? 'Seberapa mendalam pembahasannya?' : 'Preferred depth?',
        options: isId
          ? [
              'Ringkas & langsung ke inti (2 menit baca)',
              'Mendalam dengan tabel perbandingan & sitasi',
              'Komprehensif + langkah implementasi detail',
            ]
          : [
              'Concise executive brief (2 min read)',
              'Deep synthesis with comparison & citations',
              'Comprehensive + detailed action steps',
            ],
      },
    ],
  };
}

/**
 * Formats the user's original prompt + clarifying selections into a clean, context-rich prompt.
 */
export function buildEnrichedResearchPrompt(
  originalPrompt: string,
  formattedAnswers: string,
  intent: ResearchIntentKind
): string {
  const recommendedBlocks =
    intent === 'comparison'
      ? '`comparison`, `decision`, `sources`, and `next-steps`'
      : intent === 'architecture'
        ? '`decision`, `timeline`, `metrics`, and `next-steps`'
        : intent === 'market'
          ? '`comparison`, `metrics`, `sources`, and `next-steps`'
          : '`comparison` or `metrics` or `timeline` (whichever fits best), plus `sources` and `next-steps`';

  return `${originalPrompt}

Research scope & preferences:
${formattedAnswers}

Please synthesize clearly with concrete evidence and include context-appropriate interactive blocks (${recommendedBlocks}) where helpful.`;
}

/**
 * Compact system-level Generative UI & Research formatting guidance appended only when
 * no explicit system prompt is present, enabling rich native UI cards in workspace chat.
 */
export function getWorkspaceModeGuidance(mode: WorkspaceMode): string | null {
  if (mode === 'research') {
    return [
      'You are running inside EAY Workspace in Research mode.',
      'When a user topic is ambiguous or broad, you may ask 2-3 focused clarifying questions using a ```questions JSON block: [{"question":"...","options":["..."],"multi_select":false}].',
      'For research synthesis, include native interactive Generative UI fenced JSON blocks whenever they fit the context:',
      '- ```comparison {"title":"...","columns":["A","B"],"recommendation":"...","rows":[{"criterion":"...","values":["...","..."],"winner":"A"}]}``` for comparisons.',
      '- ```metrics {"title":"...","unit":"ms","items":[{"label":"...","value":42,"delta":"...","highlight":true}]}``` for benchmarks or quantitative stats.',
      '- ```decision {"title":"...","options":[{"name":"...","summary":"...","pros":["..."],"cons":["..."],"recommended":true}]}``` for architecture/product trade-offs.',
      '- ```timeline {"title":"...","steps":[{"phase":"Phase 1","title":"...","timeframe":"Week 1","status":"planned","description":"..."}]}``` for roadmaps.',
      '- ```sources {"items":[{"title":"...","url":"https://...","snippet":"..."}]}``` for cited web references.',
      '- ```next-steps ["Follow-up question 1","Follow-up question 2"]``` at the end for 1-click drill-downs.',
      'Always keep prose crisp, cite real clickable URLs as [Title](https://...), and reference workspace files as `path/to/file.ext:line`.',
    ].join('\n');
  }

  if (mode === 'vibe' || mode === 'writing') {
    return [
      `You are running inside EAY Workspace (${mode} mode).`,
      'Reference workspace files with inline code like `src/file.ts:42` so users can click to open them directly.',
      'When presenting structured comparisons, trade-offs, roadmaps, or suggested next steps, you may use native JSON fenced blocks (`comparison`, `decision`, `metrics`, `timeline`, `next-steps`, or `questions`).',
    ].join('\n');
  }

  return null;
}
