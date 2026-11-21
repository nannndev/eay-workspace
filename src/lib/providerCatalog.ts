export interface OAuthProviderCatalogItem {
  id: string;
  alias: string;
  name: string;
  flow: 'redirect' | 'device';
  quotaLabel: string;
  supportsImport?: boolean;
  importHint?: string;
  experimental?: boolean;
  needsGoogleOAuthClient?: boolean;
}

export interface ApiProviderCatalogItem {
  id: string;
  alias: string;
  name: string;
  needsBaseUrl?: boolean;
  baseUrlPlaceholder?: string;
  noKeyRequired?: boolean;
  supportsImport?: boolean;
  notes?: string;
}

export const OAUTH_PROVIDER_CATALOG: OAuthProviderCatalogItem[] = [
  { id: 'claude', alias: 'cc', name: 'Claude (Pro / Max)', flow: 'redirect', quotaLabel: '5-hour & weekly windows' },
  { id: 'codex', alias: 'cx', name: 'ChatGPT / Codex (Plus / Pro)', flow: 'redirect', quotaLabel: 'Session & weekly windows', supportsImport: true, importHint: '~/.codex/auth.json' },
  { id: 'copilot', alias: 'gh', name: 'GitHub Copilot', flow: 'device', quotaLabel: 'Chat, completions & premium' },
  { id: 'gemini-cli', alias: 'gc', name: 'Gemini CLI (Google)', flow: 'redirect', quotaLabel: 'Per model', needsGoogleOAuthClient: true },
  { id: 'kimi', alias: 'km', name: 'Kimi Code', flow: 'device', quotaLabel: 'Weekly & rate limit' },
  { id: 'muse', alias: 'mu', name: 'Muse Code (Meta)', flow: 'device', quotaLabel: 'Subscription' },
  { id: 'nous', alias: 'ns', name: 'Nous Research', flow: 'device', quotaLabel: 'Subscription' },
  { id: 'kilocode', alias: 'kc', name: 'Kilo Code', flow: 'device', quotaLabel: 'Subscription' },
  { id: 'cline', alias: 'cl', name: 'Cline', flow: 'redirect', quotaLabel: '5-hour, weekly & monthly' },
  { id: 'minimax-code', alias: 'mmc', name: 'MiniMax Code (China)', flow: 'device', quotaLabel: 'Subscription', experimental: true },
  { id: 'minimax-code-global', alias: 'mmcg', name: 'MiniMax Code (Global)', flow: 'device', quotaLabel: 'Subscription', experimental: true },
  { id: 'antigravity', alias: 'ag', name: 'Antigravity', flow: 'redirect', quotaLabel: 'Gemini, Claude & GPT windows', experimental: true },
  { id: 'grok-cli', alias: 'gcli', name: 'Grok CLI', flow: 'device', quotaLabel: 'Monthly & weekly credits', experimental: true },
  { id: 'kiro', alias: 'kr', name: 'Kiro', flow: 'device', quotaLabel: 'Per resource', supportsImport: true, importHint: '~/.aws/sso/cache/', experimental: true },
];

export const API_PROVIDER_CATALOG: ApiProviderCatalogItem[] = [
  { id: 'openai', alias: 'oa', name: 'OpenAI' },
  { id: 'anthropic', alias: 'an', name: 'Anthropic', notes: 'Native Messages API' },
  { id: 'deepseek', alias: 'ds', name: 'DeepSeek' },
  { id: 'gemini', alias: 'gm', name: 'Google Gemini' },
  { id: 'openrouter', alias: 'or', name: 'OpenRouter' },
  { id: 'groq', alias: 'gq', name: 'Groq' },
  { id: 'mistral', alias: 'ms', name: 'Mistral AI' },
  { id: 'together', alias: 'tg', name: 'Together AI' },
  { id: 'xai', alias: 'xa', name: 'xAI (Grok)' },
  { id: 'cohere', alias: 'co', name: 'Cohere' },
  { id: 'fireworks', alias: 'fw', name: 'Fireworks AI' },
  { id: 'perplexity', alias: 'pp', name: 'Perplexity' },
  { id: 'perplexity-agent', alias: 'pa', name: 'Perplexity Agent', notes: 'Responses API' },
  { id: 'cerebras', alias: 'cb', name: 'Cerebras' },
  { id: 'hyperbolic', alias: 'hb', name: 'Hyperbolic' },
  { id: 'sambanova', alias: 'sn', name: 'SambaNova' },
  { id: 'novita', alias: 'nv', name: 'Novita AI' },
  { id: 'siliconflow', alias: 'sf', name: 'SiliconFlow' },
  { id: 'github', alias: 'gh_api', name: 'GitHub Models', notes: 'GitHub token' },
  { id: 'ollama', alias: 'ol', name: 'Ollama (Local)', noKeyRequired: true, baseUrlPlaceholder: 'http://127.0.0.1:11434/v1', notes: 'No key needed' },
  { id: 'azure-openai', alias: 'az', name: 'Azure OpenAI', needsBaseUrl: true, baseUrlPlaceholder: 'https://<resource>.openai.azure.com/openai/v1' },
  { id: 'moonshot', alias: 'moonshot', name: 'Moonshot Kimi' },
  { id: 'dashscope', alias: 'dashscope', name: 'Alibaba Qwen (DashScope)' },
  { id: 'zai', alias: 'zai', name: 'Z.ai GLM' },
  { id: 'glm-cn', alias: 'glm-cn', name: 'GLM Coding (China)' },
  { id: 'minimax', alias: 'minimax', name: 'MiniMax' },
  { id: 'minimax-cn', alias: 'minimax-cn', name: 'MiniMax (China)' },
  { id: 'nvidia', alias: 'nvidia', name: 'NVIDIA NIM' },
  { id: 'deepinfra', alias: 'deepinfra', name: 'DeepInfra' },
  { id: 'nebius', alias: 'nebius', name: 'Nebius AI Studio' },
  { id: 'venice', alias: 'vn', name: 'Venice AI' },
  { id: 'chutes', alias: 'ch', name: 'Chutes' },
  { id: 'featherless', alias: 'fl', name: 'Featherless' },
  { id: 'huggingface', alias: 'hf', name: 'Hugging Face Router' },
  { id: 'vercel-ai-gateway', alias: 'vercel', name: 'Vercel AI Gateway' },
  { id: 'blackbox', alias: 'bb', name: 'Blackbox AI' },
  { id: 'poolside', alias: 'ps', name: 'Poolside' },
  { id: 'runcrate', alias: 'rc', name: 'Runcrate' },
  { id: 'tokenharbor', alias: 'th', name: 'TokenHarbor' },
  { id: 'agnes', alias: 'agnes', name: 'Agnes AI' },
  { id: 'atria', alias: 'atria', name: 'Atria' },
  { id: 'dahl', alias: 'dahl', name: 'Dahl Inference' },
  { id: 'opencode-go', alias: 'ocg', name: 'OpenCode Go' },
  { id: 'opencode-zen', alias: 'ocz', name: 'OpenCode Zen' },
  { id: 'kimchi', alias: 'kimchi', name: 'Kimchi', notes: 'Free tier' },
  { id: 'volcengine-ark', alias: 'ark', name: 'Volcengine Ark (Coding)' },
  { id: 'byteplus', alias: 'bpm', name: 'BytePlus ModelArk (Coding)' },
  { id: 'xiaomi-mimo', alias: 'mimo', name: 'Xiaomi MiMo', supportsImport: true },
  { id: 'xiaomi-tokenplan', alias: 'xmtp', name: 'Xiaomi MiMo Token Plan' },
  { id: 'cloudflare-ai', alias: 'cf', name: 'Cloudflare Workers AI', needsBaseUrl: true, baseUrlPlaceholder: 'https://api.cloudflare.com/client/v4/accounts/<id>/ai/v1' },
  { id: 'commandcode', alias: 'cmc', name: 'Command Code', supportsImport: true },
  { id: 'custom', alias: 'custom', name: 'Custom OpenAI-Compatible', needsBaseUrl: true, baseUrlPlaceholder: 'http://127.0.0.1:8080/v1' },
];
