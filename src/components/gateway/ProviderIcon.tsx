import React, { useState } from 'react';
import { Bot, Sparkles, Users } from 'lucide-react';

export type BrandKey =
  | 'auto'
  | 'agent'
  | 'team'
  | 'generic'
  | string;

/**
 * Map provider IDs and gateway short aliases to PNG/SVG icon filenames
 * located under `/providers/<filename>` (sourced from 9router).
 */
const ICON_FILE_MAP: Record<string, string> = {
  // OAuth & Subscription
  claude: 'claude.png',
  cc: 'claude.png',
  codex: 'codex.png',
  cx: 'codex.png',
  copilot: 'copilot.png',
  gh: 'copilot.png',
  'gemini-cli': 'gemini-cli.png',
  gc: 'gemini-cli.png',
  kimi: 'kimi.png',
  km: 'kimi.png',
  muse: 'muse.png',
  mu: 'muse.png',
  nous: 'nous.png',
  ns: 'nous.png',
  kilocode: 'kilocode.png',
  kc: 'kilocode.png',
  cline: 'cline.png',
  cl: 'cline.png',
  clinepass: 'clinepass.png',
  'minimax-code': 'minimax.png',
  mmc: 'minimax.png',
  'minimax-code-global': 'minimax.png',
  mmcg: 'minimax.png',
  antigravity: 'antigravity.png',
  ag: 'antigravity.png',
  'grok-cli': 'grok-cli.png',
  gcli: 'grok-cli.png',
  'codebuddy-cn': 'codebuddy-cn.png',
  cbcn: 'codebuddy-cn.png',
  'codebuddy-intl': 'codebuddy-intl.png',
  cbi: 'codebuddy-intl.png',
  'glm-coding': 'glm.png',
  zc: 'glm.png',
  trae: 'trae.png',
  zed: 'zed.png',
  kiro: 'kiro.png',
  kr: 'kiro.png',
  cursor: 'cursor.png',
  gitlab: 'gitlab.png',
  iflow: 'iflow.png',
  qoder: 'qoder.png',
  'qoder-cn': 'qoder-cn.png',

  // Chat / LLM API-key providers
  openai: 'openai.png',
  oa: 'openai.png',
  anthropic: 'anthropic.png',
  an: 'anthropic.png',
  deepseek: 'deepseek.png',
  ds: 'deepseek.png',
  gemini: 'gemini.png',
  gm: 'gemini.png',
  google: 'gemini.png',
  openrouter: 'openrouter.png',
  or: 'openrouter.png',
  groq: 'groq.png',
  gq: 'groq.png',
  mistral: 'mistral.png',
  ms: 'mistral.png',
  together: 'together.png',
  tg: 'together.png',
  xai: 'xai.png',
  xa: 'xai.png',
  grok: 'xai.png',
  cohere: 'cohere.png',
  co: 'cohere.png',
  fireworks: 'fireworks.png',
  fw: 'fireworks.png',
  perplexity: 'perplexity.png',
  pp: 'perplexity.png',
  'perplexity-agent': 'perplexity-agent.png',
  pa: 'perplexity-agent.png',
  cerebras: 'cerebras.png',
  cb: 'cerebras.png',
  hyperbolic: 'hyperbolic.png',
  hb: 'hyperbolic.png',
  sambanova: 'sambanova.png',
  sn: 'sambanova.png',
  novita: 'novita.png',
  nv: 'novita.png',
  siliconflow: 'siliconflow.png',
  sf: 'siliconflow.png',
  github: 'github.png',
  gh_api: 'github.png',
  ollama: 'ollama.png',
  'ollama-local': 'ollama-local.png',
  ol: 'ollama.png',
  'azure-openai': 'azure.png',
  azure: 'azure.png',
  az: 'azure.png',
  bedrock: 'bedrock.png',
  br: 'bedrock.png',
  moonshot: 'kimi.png',
  dashscope: 'qwen.png',
  qwen: 'qwen.png',
  alicode: 'alicode.png',
  'alicode-intl': 'alicode-intl.png',
  'alims-intl': 'alims-intl.png',
  'alitp-intl': 'alitp-intl.png',
  qwencloud: 'qwencloud.png',
  zai: 'glm.png',
  glm: 'glm.png',
  'glm-cn': 'glm-cn.png',
  minimax: 'minimax.png',
  'minimax-cn': 'minimax-cn.png',
  nvidia: 'nvidia.png',
  nim: 'nvidia.png',
  nebius: 'nebius.png',
  venice: 'venice.png',
  vn: 'venice.png',
  chutes: 'chutes.png',
  ch: 'chutes.png',
  featherless: 'featherless.png',
  fl: 'featherless.png',
  huggingface: 'huggingface.png',
  hf: 'huggingface.png',
  'vercel-ai-gateway': 'vercel-ai-gateway.png',
  vercel: 'vercel.png',
  blackbox: 'blackbox.png',
  bb: 'blackbox.png',
  poolside: 'poolside.png',
  ps: 'poolside.png',
  runcrate: 'runcrate.png',
  rc: 'runcrate.png',
  tokenharbor: 'tokenharbor.png',
  th: 'tokenharbor.png',
  tokenrouter: 'tokenrouter.png',
  agnes: 'agnes.png',
  atria: 'atria.png',
  dahl: 'dahl.png',
  'opencode-go': 'opencode-go.png',
  ocg: 'opencode-go.png',
  'opencode-zen': 'opencode.png',
  ocz: 'opencode.png',
  opencode: 'opencode.png',
  oc: 'opencode.png',
  'opendesign-go': 'opendesign-go.png',
  kimchi: 'kimchi.png',
  'volcengine-ark': 'volcengine-ark.png',
  ark: 'volcengine-ark.png',
  byteplus: 'byteplus.png',
  bpm: 'byteplus.png',
  'xiaomi-mimo': 'xiaomi-mimo.png',
  mimo: 'xiaomi-mimo.png',
  'xiaomi-tokenplan': 'xiaomi-tokenplan.png',
  xmtp: 'xiaomi-tokenplan.png',
  'cloudflare-ai': 'cloudflare-ai.png',
  cf: 'cloudflare-ai.png',
  cloudflare: 'cloudflare-ai.png',
  commandcode: 'commandcode.png',
  cmc: 'commandcode.png',
  'api-airforce': 'api-airforce.png',
  af: 'api-airforce.png',
  bai: 'bai.png',
  baidu: 'baidu.png',
  qianfan: 'baidu.png',
  bazaarlink: 'bazaarlink.png',
  bzl: 'bazaarlink.png',
  bluesminds: 'bluesminds.png',
  bm: 'bluesminds.png',
  deeprelay: 'deeprelay.png',
  'kilo-gateway': 'kilo-gateway.png',
  kgw: 'kilo-gateway.png',
  llm7: 'llm7.png',
  morph: 'morph.png',
  sensenova: 'sensenova.png',
  'sensenova-intl': 'sensenova-intl.png',
  synthetic: 'synthetic.png',
  tencent: 'tencent.png',
  hunyuan: 'tencent.png',
  vertex: 'vertex.png',
  'vertex-partner': 'vertex-partner.png',

  // Media, Audio & Embeddings
  'voyage-ai': 'voyage-ai.png',
  voyage: 'voyage-ai.png',
  'jina-ai': 'jina-ai.png',
  jina: 'jina-ai.png',
  'selfhosted-embedding': 'selfhosted-embedding.png',
  she: 'selfhosted-embedding.png',
  'selfhosted-stt': 'selfhosted-stt.png',
  shs: 'selfhosted-stt.png',
  'selfhosted-tts': 'selfhosted-tts.png',
  sht: 'selfhosted-tts.png',
  elevenlabs: 'elevenlabs.png',
  el: 'elevenlabs.png',
  cartesia: 'cartesia.png',
  cart: 'cartesia.png',
  playht: 'playht.png',
  'fish-audio': 'fish-audio.png',
  fish: 'fish-audio.png',
  inworld: 'inworld.png',
  deepgram: 'deepgram.png',
  dg: 'deepgram.png',
  assemblyai: 'assemblyai.png',
  aai: 'assemblyai.png',
  coqui: 'coqui.png',
  tortoise: 'tortoise.png',
  'black-forest-labs': 'black-forest-labs.png',
  bfl: 'black-forest-labs.png',
  'stability-ai': 'stability-ai.png',
  stab: 'stability-ai.png',
  'fal-ai': 'fal-ai.png',
  fal: 'fal-ai.png',
  runwayml: 'runwayml.png',
  runway: 'runwayml.png',
  sdwebui: 'sdwebui.png',
  sdw: 'sdwebui.png',
  nanobanana: 'nanobanana.png',
  nb: 'nanobanana.png',
  recraft: 'recraft.png',
  comfyui: 'comfyui.png',
  'edge-tts': 'edge-tts.png',
  'google-tts': 'google-tts.png',
  'aws-polly': 'aws-polly.png',

  // Web Search & Fetch
  tavily: 'tavily.png',
  tvly: 'tavily.png',
  exa: 'exa.png',
  'brave-search': 'brave-search.png',
  brave: 'brave-search.png',
  serper: 'serper.png',
  searchapi: 'searchapi.png',
  'google-pse': 'google-pse.png',
  gpse: 'google-pse.png',
  linkup: 'linkup.png',
  youcom: 'youcom.png',
  you: 'youcom.png',
  searxng: 'searxng.png',
  tinyfish: 'tinyfish.png',
  'ollama-search': 'ollama.png',
  ols: 'ollama.png',
  xquik: 'xquik.png',
  'jina-reader': 'jina-reader.png',
  jinar: 'jina-reader.png',
  firecrawl: 'firecrawl.png',
  fc: 'firecrawl.png',
};

/** Resolve any provider id, alias, or `alias/model` string into an icon filename or special key. */
export function resolveProviderBrand(raw?: string | null): {
  key: BrandKey;
  iconSrc?: string;
  monogram: string;
} {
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

  // Exact match on provider ID or alias
  if (ICON_FILE_MAP[clean]) {
    return {
      key: clean,
      iconSrc: `/providers/${ICON_FILE_MAP[clean]}`,
      monogram: clean.slice(0, 2).toUpperCase(),
    };
  }

  // Match prefix before `/` (e.g. `cc/claude-sonnet-4-6`, `ag/gemini-3-flash`, `oa/gpt-5`)
  const slashIdx = clean.indexOf('/');
  if (slashIdx > 0) {
    const prefix = clean.slice(0, slashIdx);
    if (ICON_FILE_MAP[prefix]) {
      return {
        key: prefix,
        iconSrc: `/providers/${ICON_FILE_MAP[prefix]}`,
        monogram: prefix.slice(0, 2).toUpperCase(),
      };
    }
  }

  // Heuristic fallback by model family name
  if (clean.includes('claude')) return { key: 'anthropic', iconSrc: '/providers/anthropic.png', monogram: 'AN' };
  if (clean.includes('gpt-') || clean.startsWith('o1') || clean.startsWith('o3') || clean.startsWith('o4')) {
    return { key: 'openai', iconSrc: '/providers/openai.png', monogram: 'OA' };
  }
  if (clean.includes('gemini')) return { key: 'gemini', iconSrc: '/providers/gemini.png', monogram: 'GM' };
  if (clean.includes('deepseek')) return { key: 'deepseek', iconSrc: '/providers/deepseek.png', monogram: 'DS' };
  if (clean.includes('grok')) return { key: 'xai', iconSrc: '/providers/xai.png', monogram: 'XA' };
  if (clean.includes('mistral') || clean.includes('codestral')) {
    return { key: 'mistral', iconSrc: '/providers/mistral.png', monogram: 'MS' };
  }
  if (clean.includes('qwen')) return { key: 'qwen', iconSrc: '/providers/qwen.png', monogram: 'QW' };
  if (clean.includes('kimi') || clean.includes('moonshot')) {
    return { key: 'kimi', iconSrc: '/providers/kimi.png', monogram: 'KM' };
  }
  if (clean.includes('minimax')) return { key: 'minimax', iconSrc: '/providers/minimax.png', monogram: 'MM' };
  if (clean.includes('sonar') || clean.includes('perplexity')) {
    return { key: 'perplexity', iconSrc: '/providers/perplexity.png', monogram: 'PP' };
  }
  if (clean.includes('glm')) return { key: 'glm', iconSrc: '/providers/glm.png', monogram: 'GL' };
  if (clean.includes('flux')) return { key: 'bfl', iconSrc: '/providers/black-forest-labs.png', monogram: 'FL' };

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
  const { key, iconSrc, monogram } = resolveProviderBrand(value);
  const [imgFailed, setImgFailed] = useState(false);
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

  if (iconSrc && !imgFailed) {
    return (
      <img
        src={iconSrc}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setImgFailed(true)}
        style={s}
        className={`shrink-0 rounded-[3px] object-contain select-none ${className}`}
        aria-hidden="true"
      />
    );
  }

  return (
    <span
      style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.56)) }}
      className={`inline-flex items-center justify-center rounded-[3px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono font-bold text-[var(--text-secondary)] leading-none shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {monogram}
    </span>
  );
};
