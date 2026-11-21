import React from 'react';
import { Bot, Cpu, Sparkles, Users } from 'lucide-react';

export type BrandKey =
  | 'auto'
  | 'agent'
  | 'team'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'antigravity'
  | 'deepseek'
  | 'github'
  | 'xai'
  | 'mistral'
  | 'groq'
  | 'ollama'
  | 'openrouter'
  | 'perplexity'
  | 'nvidia'
  | 'cloudflare'
  | 'huggingface'
  | 'vercel'
  | 'meta'
  | 'kimi'
  | 'minimax'
  | 'qwen'
  | 'cohere'
  | 'together'
  | 'fireworks'
  | 'cerebras'
  | 'azure'
  | 'aws'
  | 'cline'
  | 'generic';

const ALIAS_OR_ID_MAP: Record<string, BrandKey> = {
  auto: 'auto',
  agent: 'agent',
  team: 'team',
  // OpenAI / Codex
  openai: 'openai',
  oa: 'openai',
  codex: 'openai',
  cx: 'openai',
  // Anthropic / Claude
  anthropic: 'anthropic',
  an: 'anthropic',
  claude: 'anthropic',
  cc: 'anthropic',
  // Google Gemini / Antigravity
  gemini: 'gemini',
  gm: 'gemini',
  'gemini-cli': 'gemini',
  gc: 'gemini',
  google: 'gemini',
  antigravity: 'antigravity',
  ag: 'antigravity',
  // DeepSeek
  deepseek: 'deepseek',
  ds: 'deepseek',
  // GitHub / Copilot
  copilot: 'github',
  gh: 'github',
  github: 'github',
  gh_api: 'github',
  // xAI / Grok
  xai: 'xai',
  xa: 'xai',
  'grok-cli': 'xai',
  gcli: 'xai',
  grok: 'xai',
  // Mistral
  mistral: 'mistral',
  ms: 'mistral',
  // Groq
  groq: 'groq',
  gq: 'groq',
  // Ollama
  ollama: 'ollama',
  ol: 'ollama',
  // OpenRouter
  openrouter: 'openrouter',
  or: 'openrouter',
  // Perplexity
  perplexity: 'perplexity',
  pp: 'perplexity',
  'perplexity-agent': 'perplexity',
  pa: 'perplexity',
  // NVIDIA
  nvidia: 'nvidia',
  // Cloudflare
  'cloudflare-ai': 'cloudflare',
  cf: 'cloudflare',
  cloudflare: 'cloudflare',
  // Hugging Face
  huggingface: 'huggingface',
  hf: 'huggingface',
  // Vercel
  'vercel-ai-gateway': 'vercel',
  vercel: 'vercel',
  // Meta / Muse
  muse: 'meta',
  mu: 'meta',
  meta: 'meta',
  // Moonshot / Kimi
  kimi: 'kimi',
  km: 'kimi',
  moonshot: 'kimi',
  // MiniMax
  minimax: 'minimax',
  'minimax-cn': 'minimax',
  'minimax-code': 'minimax',
  'minimax-code-global': 'minimax',
  mmc: 'minimax',
  mmcg: 'minimax',
  // Alibaba Qwen / DashScope
  dashscope: 'qwen',
  qwen: 'qwen',
  // Cohere
  cohere: 'cohere',
  co: 'cohere',
  // Together
  together: 'together',
  tg: 'together',
  // Fireworks
  fireworks: 'fireworks',
  fw: 'fireworks',
  // Cerebras
  cerebras: 'cerebras',
  cb: 'cerebras',
  // Azure
  'azure-openai': 'azure',
  az: 'azure',
  // AWS / Kiro
  kiro: 'aws',
  kr: 'aws',
  // Cline / Kilo
  cline: 'cline',
  cl: 'cline',
  kilocode: 'cline',
  kc: 'cline',
};

/** Resolve any provider id, alias, or `alias/model` string into a canonical brand key. */
export function resolveProviderBrand(raw?: string | null): { key: BrandKey; monogram: string } {
  if (!raw) return { key: 'generic', monogram: 'AI' };
  const clean = raw.trim().toLowerCase();
  if (!clean) return { key: 'generic', monogram: 'AI' };

  if (clean === 'auto' || clean.startsWith('auto/')) {
    return { key: 'auto', monogram: 'AU' };
  }
  if (clean.startsWith('agent/')) {
    return { key: 'agent', monogram: 'AG' };
  }
  if (clean.startsWith('team/')) {
    return { key: 'team', monogram: 'TM' };
  }

  // Exact match on full string
  if (ALIAS_OR_ID_MAP[clean]) {
    return { key: ALIAS_OR_ID_MAP[clean], monogram: clean.slice(0, 2).toUpperCase() };
  }

  // Match prefix before `/` (e.g. `cc/claude-sonnet-4-6`, `ag/gemini-3-flash`, `oa/gpt-5`)
  const slashIdx = clean.indexOf('/');
  if (slashIdx > 0) {
    const prefix = clean.slice(0, slashIdx);
    if (ALIAS_OR_ID_MAP[prefix]) {
      return { key: ALIAS_OR_ID_MAP[prefix], monogram: prefix.slice(0, 2).toUpperCase() };
    }
  }

  // Heuristic fallback by model family name
  if (clean.includes('claude')) return { key: 'anthropic', monogram: 'AN' };
  if (clean.includes('gpt-') || clean.startsWith('o1') || clean.startsWith('o3') || clean.startsWith('o4'))
    return { key: 'openai', monogram: 'OA' };
  if (clean.includes('gemini')) return { key: 'gemini', monogram: 'GM' };
  if (clean.includes('deepseek')) return { key: 'deepseek', monogram: 'DS' };
  if (clean.includes('grok')) return { key: 'xai', monogram: 'XA' };
  if (clean.includes('mistral') || clean.includes('codestral')) return { key: 'mistral', monogram: 'MS' };
  if (clean.includes('llama')) return { key: 'meta', monogram: 'MT' };
  if (clean.includes('qwen')) return { key: 'qwen', monogram: 'QW' };
  if (clean.includes('kimi') || clean.includes('moonshot')) return { key: 'kimi', monogram: 'KM' };
  if (clean.includes('minimax')) return { key: 'minimax', monogram: 'MM' };
  if (clean.includes('sonar') || clean.includes('perplexity')) return { key: 'perplexity', monogram: 'PP' };

  const letters = clean.replace(/[^a-z0-9]/g, '').slice(0, 2).toUpperCase() || 'AI';
  return { key: 'generic', monogram: letters };
}

interface ProviderIconProps {
  /** Provider id (`openai`), alias (`cc`), or model string (`ag/gemini-3-flash`, `auto/coding`). */
  value?: string | null;
  size?: number;
  className?: string;
}

export const ProviderIcon: React.FC<ProviderIconProps> = ({
  value,
  size = 14,
  className = '',
}) => {
  const { key, monogram } = resolveProviderBrand(value);
  const s = { width: size, height: size };

  if (key === 'auto') {
    return <Sparkles style={s} className={`shrink-0 text-[var(--accent)] ${className}`} />;
  }
  if (key === 'agent') {
    return <Bot style={s} className={`shrink-0 text-[var(--accent)] ${className}`} />;
  }
  if (key === 'team') {
    return <Users style={s} className={`shrink-0 text-[var(--accent)] ${className}`} />;
  }

  switch (key) {
    case 'openai':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-emerald-400 ${className}`} aria-hidden="true">
          <path
            d="M21.5 10.2a5.4 5.4 0 0 0-.46-4.46 5.5 5.5 0 0 0-5.92-2.64A5.45 5.45 0 0 0 11.02 1a5.5 5.5 0 0 0-5.24 3.81 5.45 5.45 0 0 0-3.64 2.64 5.5 5.5 0 0 0 .68 6.45 5.4 5.4 0 0 0 .46 4.46 5.5 5.5 0 0 0 5.92 2.64A5.45 5.45 0 0 0 13.3 23a5.5 5.5 0 0 0 5.24-3.81 5.45 5.45 0 0 0 3.64-2.64 5.5 5.5 0 0 0-.68-6.35Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polygon points="12,7.2 16.2,9.6 16.2,14.4 12,16.8 7.8,14.4 7.8,9.6" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'anthropic':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-[#d97757] ${className}`} aria-hidden="true">
          <path d="M13.82 4.5h3.22L22.5 19.5h-3.32l-1.12-3.28h-5.58L11.35 19.5H8.12L13.82 4.5Zm1.45 4.24-1.88 5.42h3.75l-1.87-5.42ZM6.82 4.5h3.24L4.62 19.5H1.5L6.82 4.5Z" />
        </svg>
      );

    case 'gemini':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-sky-400 ${className}`} aria-hidden="true">
          <path d="M12 2C12 7.52 16.48 12 22 12C16.48 12 12 16.48 12 22C12 16.48 7.52 12 2 12C7.52 12 12 7.52 12 2Z" />
        </svg>
      );

    case 'antigravity':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-indigo-400 ${className}`} aria-hidden="true">
          <path d="M12 3L20 19H16.2L14.4 15.2H9.6L7.8 19H4L12 3Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="12" cy="11.5" r="1.8" fill="currentColor" />
        </svg>
      );

    case 'deepseek':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-blue-400 ${className}`} aria-hidden="true">
          <path
            d="M3.5 13.5c1.8-4.5 6.2-7 11.2-6.2 3.2.5 5.8 2.8 6.3 5.7-.8.3-2.1.2-3.2-.4-.7 3.5-3.9 6.2-7.8 6.4-3.7.2-7.1-1.9-8.5-5.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="14.5" cy="11" r="1.3" fill="currentColor" />
        </svg>
      );

    case 'github':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-[var(--text-primary)] ${className}`} aria-hidden="true">
          <path d="M12 2A10 10 0 0 0 8.84 21.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5A10 10 0 0 0 12 2Z" />
        </svg>
      );

    case 'xai':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-[var(--text-primary)] ${className}`} aria-hidden="true">
          <path d="M4.2 4h3.6l4.4 6.2L16.8 4H20l-6.3 8.4L20.4 20h-3.6l-4.9-6.8L6.8 20H3.6l6.7-8.8L4.2 4Z" />
        </svg>
      );

    case 'mistral':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-amber-400 ${className}`} aria-hidden="true">
          <path d="M3 4h4v4h3v4h4V8h3V4h4v16h-4v-6h-3v3h-4v-3H7v6H3V4Z" />
        </svg>
      );

    case 'groq':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-orange-400 ${className}`} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.1" />
          <path d="M12 8.5a3.5 3.5 0 1 0 3.5 3.5H12" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'ollama':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-[var(--text-primary)] ${className}`} aria-hidden="true">
          <path
            d="M7 9.5V5.5a1.8 1.8 0 0 1 3.4-.8l.5 1.1h2.2l.5-1.1a1.8 1.8 0 0 1 3.4.8v4a5.5 5.5 0 0 1 1.5 3.8v4.2A2.5 2.5 0 0 1 16 20H8a2.5 2.5 0 0 1-2.5-2.5v-4.2A5.5 5.5 0 0 1 7 9.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="9.8" cy="12.5" r="1" fill="currentColor" />
          <circle cx="14.2" cy="12.5" r="1" fill="currentColor" />
        </svg>
      );

    case 'openrouter':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-violet-400 ${className}`} aria-hidden="true">
          <path d="M4 12h5l4-5h7M13 17h7M9 12l4 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="17 4 20 7 17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="17 14 20 17 17 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'perplexity':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-teal-400 ${className}`} aria-hidden="true">
          <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M7 4.5l5 4.5 5-4.5M7 19.5l5-4.5 5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'nvidia':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-lime-400 ${className}`} aria-hidden="true">
          <path d="M3.5 12c2.5-4.5 6.8-6.5 11.5-5.5 3.2.7 5.5 2.9 6 5.5-1.8 3.8-5.9 6-10.5 5.8-3.4-.2-5.8-2.2-7-5.8Z" stroke="currentColor" strokeWidth="1.85" />
          <circle cx="12.5" cy="12" r="2.3" fill="currentColor" />
        </svg>
      );

    case 'cloudflare':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-orange-400 ${className}`} aria-hidden="true">
          <path d="M17.5 18H7a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17.2 8.7 3.5 3.5 0 0 1 17.5 18Z" />
        </svg>
      );

    case 'huggingface':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-yellow-400 ${className}`} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="9.2" cy="10.2" r="1.1" fill="currentColor" />
          <circle cx="14.8" cy="10.2" r="1.1" fill="currentColor" />
          <path d="M8.8 14.2c.9 1.3 2 1.9 3.2 1.9s2.3-.6 3.2-1.9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'vercel':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-[var(--text-primary)] ${className}`} aria-hidden="true">
          <polygon points="12,4 22,20 2,20" />
        </svg>
      );

    case 'meta':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-blue-400 ${className}`} aria-hidden="true">
          <path
            d="M3.5 14.5c0-3.5 2.2-6.5 4.8-6.5 2 0 3.7 2 5.7 5.2 2-3.2 3.7-5.2 5.7-5.2 1.6 0 2.8 1.5 2.8 3.5 0 2.8-1.6 5-3.5 5-1.5 0-2.8-1.2-4.3-3.5l-.7-1.1-.7 1.1c-1.5 2.3-2.8 3.5-4.3 3.5-3 0-5.5-2-5.5-2Z"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'kimi':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" style={s} className={`shrink-0 text-cyan-400 ${className}`} aria-hidden="true">
          <path d="M15.5 3.5a8.5 8.5 0 1 0 5 15.3A7.2 7.2 0 0 1 15.5 3.5Z" />
        </svg>
      );

    case 'minimax':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-rose-400 ${className}`} aria-hidden="true">
          <path d="M3.5 17V7l4.3 5.5L12 7l4.2 5.5L20.5 7v10" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'qwen':
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} className={`shrink-0 text-purple-400 ${className}`} aria-hidden="true">
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" stroke="currentColor" strokeWidth="1.85" />
          <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm2.5 5.5 2.5 2.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );

    case 'cohere':
    case 'together':
    case 'fireworks':
    case 'cerebras':
    case 'azure':
    case 'aws':
    case 'cline':
      return <Cpu style={s} className={`shrink-0 text-[var(--accent)] ${className}`} />;

    default:
      return (
        <span
          style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.56)) }}
          className={`inline-flex items-center justify-center rounded-[3px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono font-bold text-[var(--text-secondary)] leading-none shrink-0 select-none ${className}`}
          aria-hidden="true"
        >
          {monogram}
        </span>
      );
  }
};
