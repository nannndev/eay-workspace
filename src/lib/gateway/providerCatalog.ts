export type ProviderCategory = 'chat' | 'media' | 'search';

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
  category?: ProviderCategory;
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
  { id: 'kilocode', alias: 'kc', name: 'Kilo Code', flow: 'device', quotaLabel: 'Credits & free models' },
  { id: 'cline', alias: 'cl', name: 'Cline', flow: 'redirect', quotaLabel: '5-hour, weekly & monthly' },
  { id: 'minimax-code', alias: 'mmc', name: 'MiniMax Code (China)', flow: 'device', quotaLabel: 'Coding Plan', experimental: true },
  { id: 'minimax-code-global', alias: 'mmcg', name: 'MiniMax Code (Global)', flow: 'device', quotaLabel: 'Coding Plan', experimental: true },
  { id: 'antigravity', alias: 'ag', name: 'Antigravity', flow: 'redirect', quotaLabel: 'Gemini, Claude & GPT windows', experimental: true },
  { id: 'grok-cli', alias: 'gcli', name: 'Grok CLI', flow: 'device', quotaLabel: 'Monthly & weekly credits', experimental: true },
  { id: 'codebuddy-cn', alias: 'cbcn', name: 'CodeBuddy China', flow: 'device', quotaLabel: 'CodeBuddy (Tencent)', experimental: true },
  { id: 'codebuddy-intl', alias: 'cbi', name: 'CodeBuddy', flow: 'device', quotaLabel: 'CodeBuddy Free / Pro', experimental: true },
  { id: 'glm-coding', alias: 'zc', name: 'Z.ai GLM Coding Plan', flow: 'device', quotaLabel: 'GLM Coding Lite / Pro / Max' },
  { id: 'trae', alias: 'trae', name: 'Trae SOLO', flow: 'redirect', quotaLabel: 'Trae Free / Pro (text chat)', experimental: true },
  { id: 'zed', alias: 'zed', name: 'Zed', flow: 'redirect', quotaLabel: 'Zed Pro / trial', experimental: true },
  { id: 'opencode', alias: 'oc', name: 'OpenCode (OAuth / CLI)', flow: 'redirect', quotaLabel: 'OpenCode Zen / Go', supportsImport: true, importHint: '~/.local/share/opencode/opencode.db' },
  { id: 'kiro', alias: 'kr', name: 'Kiro', flow: 'device', quotaLabel: 'Per resource', supportsImport: true, importHint: '~/.aws/sso/cache/', experimental: true },
];

export const API_PROVIDER_CATALOG: ApiProviderCatalogItem[] = [
  // --- Chat & LLM Providers ---
  { id: 'openai', alias: 'oa', name: 'OpenAI', category: 'chat' },
  { id: 'anthropic', alias: 'an', name: 'Anthropic Claude', category: 'chat', notes: 'Native Messages API' },
  { id: 'deepseek', alias: 'ds', name: 'DeepSeek', category: 'chat' },
  { id: 'gemini', alias: 'gm', name: 'Google Gemini', category: 'chat' },
  { id: 'openrouter', alias: 'or', name: 'OpenRouter', category: 'chat' },
  { id: 'groq', alias: 'gq', name: 'Groq', category: 'chat' },
  { id: 'mistral', alias: 'ms', name: 'Mistral AI', category: 'chat' },
  { id: 'together', alias: 'tg', name: 'Together AI', category: 'chat' },
  { id: 'xai', alias: 'xa', name: 'xAI (Grok)', category: 'chat' },
  { id: 'cohere', alias: 'co', name: 'Cohere', category: 'chat' },
  { id: 'fireworks', alias: 'fw', name: 'Fireworks AI', category: 'chat' },
  { id: 'perplexity', alias: 'pp', name: 'Perplexity', category: 'chat' },
  { id: 'perplexity-agent', alias: 'pa', name: 'Perplexity Agent', category: 'chat', notes: 'Responses API' },
  { id: 'cerebras', alias: 'cb', name: 'Cerebras', category: 'chat' },
  { id: 'hyperbolic', alias: 'hb', name: 'Hyperbolic', category: 'chat' },
  { id: 'sambanova', alias: 'sn', name: 'SambaNova', category: 'chat' },
  { id: 'novita', alias: 'nv', name: 'Novita AI', category: 'chat' },
  { id: 'siliconflow', alias: 'sf', name: 'SiliconFlow', category: 'chat' },
  { id: 'github', alias: 'gh_api', name: 'GitHub Models', category: 'chat', notes: 'GitHub token' },
  { id: 'ollama', alias: 'ol', name: 'Ollama (Local)', category: 'chat', noKeyRequired: true, baseUrlPlaceholder: 'http://127.0.0.1:11434/v1', notes: 'No key needed' },
  { id: 'azure-openai', alias: 'az', name: 'Azure OpenAI', category: 'chat', needsBaseUrl: true, baseUrlPlaceholder: 'https://<resource>.openai.azure.com/openai/v1' },
  { id: 'bedrock', alias: 'br', name: 'AWS Bedrock', category: 'chat', needsBaseUrl: true, baseUrlPlaceholder: 'https://bedrock-runtime.<region>.amazonaws.com/openai/v1', notes: 'OpenAI-compatible endpoint' },
  { id: 'moonshot', alias: 'moonshot', name: 'Moonshot Kimi', category: 'chat' },
  { id: 'dashscope', alias: 'dashscope', name: 'Alibaba Qwen (DashScope)', category: 'chat' },
  { id: 'alicode', alias: 'alicode', name: 'Alibaba', category: 'chat' },
  { id: 'alicode-intl', alias: 'alicode-intl', name: 'Alibaba Coding', category: 'chat' },
  { id: 'alims-intl', alias: 'alims-intl', name: 'Alibaba Studio', category: 'chat' },
  { id: 'alitp-intl', alias: 'alitp-intl', name: 'Alibaba Token Plan', category: 'chat' },
  { id: 'qwencloud', alias: 'qwencloud', name: 'QwenCloud', category: 'chat' },
  { id: 'zai', alias: 'zai', name: 'Z.ai GLM', category: 'chat' },
  { id: 'glm-cn', alias: 'glm-cn', name: 'GLM Coding (China)', category: 'chat' },
  { id: 'minimax', alias: 'minimax', name: 'MiniMax', category: 'chat' },
  { id: 'minimax-cn', alias: 'minimax-cn', name: 'MiniMax (China)', category: 'chat' },
  { id: 'nvidia', alias: 'nvidia', name: 'NVIDIA NIM', category: 'chat' },
  { id: 'deepinfra', alias: 'deepinfra', name: 'DeepInfra', category: 'chat' },
  { id: 'nebius', alias: 'nebius', name: 'Nebius AI Studio', category: 'chat' },
  { id: 'venice', alias: 'vn', name: 'Venice AI', category: 'chat' },
  { id: 'chutes', alias: 'ch', name: 'Chutes', category: 'chat' },
  { id: 'featherless', alias: 'fl', name: 'Featherless', category: 'chat' },
  { id: 'huggingface', alias: 'hf', name: 'Hugging Face Router', category: 'chat' },
  { id: 'vercel-ai-gateway', alias: 'vercel', name: 'Vercel AI Gateway', category: 'chat' },
  { id: 'blackbox', alias: 'bb', name: 'Blackbox AI', category: 'chat' },
  { id: 'poolside', alias: 'ps', name: 'Poolside', category: 'chat' },
  { id: 'runcrate', alias: 'rc', name: 'Runcrate', category: 'chat' },
  { id: 'tokenharbor', alias: 'th', name: 'TokenHarbor', category: 'chat' },
  { id: 'tokenrouter', alias: 'tokenrouter', name: 'TokenRouter', category: 'chat' },
  { id: 'agnes', alias: 'agnes', name: 'Agnes AI', category: 'chat' },
  { id: 'atria', alias: 'atria', name: 'Atria', category: 'chat' },
  { id: 'dahl', alias: 'dahl', name: 'Dahl Inference', category: 'chat' },
  { id: 'opencode-go', alias: 'ocg', name: 'OpenCode Go', category: 'chat' },
  { id: 'opencode-zen', alias: 'ocz', name: 'OpenCode Zen', category: 'chat' },
  { id: 'opendesign-go', alias: 'opendesign-go', name: 'OpenDesign Go', category: 'chat' },
  { id: 'kimchi', alias: 'kimchi', name: 'Kimchi', category: 'chat', notes: 'Free tier' },
  { id: 'volcengine-ark', alias: 'ark', name: 'Volcengine Ark (Coding)', category: 'chat' },
  { id: 'byteplus', alias: 'bpm', name: 'BytePlus ModelArk (Coding)', category: 'chat' },
  { id: 'xiaomi-mimo', alias: 'mimo', name: 'Xiaomi MiMo', category: 'chat', supportsImport: true },
  { id: 'xiaomi-tokenplan', alias: 'xmtp', name: 'Xiaomi MiMo Token Plan', category: 'chat' },
  { id: 'cloudflare-ai', alias: 'cf', name: 'Cloudflare Workers AI', category: 'chat', needsBaseUrl: true, baseUrlPlaceholder: 'https://api.cloudflare.com/client/v4/accounts/<id>/ai/v1' },
  { id: 'commandcode', alias: 'cmc', name: 'Command Code', category: 'chat', supportsImport: true },
  { id: 'api-airforce', alias: 'af', name: 'API.airforce', category: 'chat' },
  { id: 'bai', alias: 'bai', name: 'B.AI', category: 'chat' },
  { id: 'baidu', alias: 'qianfan', name: 'Baidu Qianfan', category: 'chat' },
  { id: 'bazaarlink', alias: 'bzl', name: 'Bazaarlink', category: 'chat' },
  { id: 'bluesminds', alias: 'bm', name: 'BluesMinds', category: 'chat' },
  { id: 'deeprelay', alias: 'deeprelay', name: 'DeepRelay', category: 'chat' },
  { id: 'kilo-gateway', alias: 'kgw', name: 'Kilo Gateway', category: 'chat' },
  { id: 'llm7', alias: 'llm7', name: 'LLM7', category: 'chat' },
  { id: 'morph', alias: 'morph', name: 'Morph', category: 'chat' },
  { id: 'sensenova', alias: 'sensenova', name: 'SenseNova', category: 'chat' },
  { id: 'sensenova-intl', alias: 'sensenova-intl', name: 'SenseNova (Intl)', category: 'chat' },
  { id: 'synthetic', alias: 'synthetic', name: 'Synthetic', category: 'chat' },
  { id: 'tencent', alias: 'hunyuan', name: 'Tencent Hunyuan', category: 'chat' },
  { id: 'custom', alias: 'custom', name: 'Custom OpenAI-Compatible', category: 'chat', needsBaseUrl: true, noKeyRequired: true, baseUrlPlaceholder: 'http://127.0.0.1:8080/v1' },

  // --- Media, Audio & Embeddings Providers (/v1/embeddings, /v1/audio/*, /v1/images/*) ---
  { id: 'voyage-ai', alias: 'voyage', name: 'Voyage AI', category: 'media', notes: 'Embeddings (/v1/embeddings)' },
  { id: 'jina-ai', alias: 'jina', name: 'Jina AI Embeddings', category: 'media', notes: 'Embeddings (/v1/embeddings)' },
  { id: 'selfhosted-embedding', alias: 'she', name: 'Self-hosted Embedding', category: 'media', needsBaseUrl: true, noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:8080/v1', notes: 'Local embeddings server' },
  { id: 'selfhosted-stt', alias: 'shs', name: 'Self-hosted STT', category: 'media', needsBaseUrl: true, noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:8000/v1', notes: 'Local Whisper / STT' },
  { id: 'selfhosted-tts', alias: 'sht', name: 'Self-hosted TTS', category: 'media', needsBaseUrl: true, noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:8880/v1', notes: 'Local Kokoro / TTS' },
  { id: 'elevenlabs', alias: 'el', name: 'ElevenLabs', category: 'media', notes: 'TTS & STT (/v1/audio/*)' },
  { id: 'cartesia', alias: 'cart', name: 'Cartesia', category: 'media', notes: 'TTS (/v1/audio/speech)' },
  { id: 'playht', alias: 'playht', name: 'PlayHT', category: 'media', notes: 'TTS (/v1/audio/speech)' },
  { id: 'fish-audio', alias: 'fish', name: 'Fish Audio', category: 'media', notes: 'TTS (/v1/audio/speech)' },
  { id: 'inworld', alias: 'inworld', name: 'Inworld TTS', category: 'media', notes: 'TTS (/v1/audio/speech)' },
  { id: 'deepgram', alias: 'dg', name: 'Deepgram', category: 'media', notes: 'STT & TTS (/v1/audio/*)' },
  { id: 'assemblyai', alias: 'aai', name: 'AssemblyAI', category: 'media', notes: 'STT (/v1/audio/transcriptions)' },
  { id: 'coqui', alias: 'coqui', name: 'Coqui TTS', category: 'media', noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:5002', notes: 'Local TTS server' },
  { id: 'tortoise', alias: 'tortoise', name: 'Tortoise TTS', category: 'media', noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:5000', notes: 'Local TTS server' },
  { id: 'black-forest-labs', alias: 'bfl', name: 'Black Forest Labs', category: 'media', notes: 'FLUX Image Gen (/v1/images)' },
  { id: 'stability-ai', alias: 'stab', name: 'Stability AI', category: 'media', notes: 'SD 3.5 Image Gen (/v1/images)' },
  { id: 'fal-ai', alias: 'fal', name: 'fal.ai', category: 'media', notes: 'Image Gen (/v1/images)' },
  { id: 'runwayml', alias: 'runway', name: 'Runway', category: 'media', notes: 'Gen-4 Image Gen (/v1/images)' },
  { id: 'sdwebui', alias: 'sdw', name: 'Stable Diffusion WebUI', category: 'media', noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:7860', notes: 'Local SD WebUI' },
  { id: 'nanobanana', alias: 'nb', name: 'NanoBanana API', category: 'media', notes: 'Image Gen (/v1/images)' },
  { id: 'recraft', alias: 'recraft', name: 'Recraft', category: 'media', notes: 'Image Gen (/v1/images)' },

  // --- Web Search & Page Fetch Providers (/v1/search, /v1/fetch) ---
  { id: 'tavily', alias: 'tvly', name: 'Tavily', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'exa', alias: 'exa', name: 'Exa', category: 'search', notes: 'Web Search & Fetch (/v1/search)' },
  { id: 'brave-search', alias: 'brave', name: 'Brave Search', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'serper', alias: 'serper', name: 'Serper', category: 'search', notes: 'Google Search (/v1/search)' },
  { id: 'searchapi', alias: 'searchapi', name: 'SearchAPI', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'google-pse', alias: 'gpse', name: 'Google Programmable Search', category: 'search', notes: 'Custom Search (/v1/search)' },
  { id: 'linkup', alias: 'linkup', name: 'Linkup', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'youcom', alias: 'you', name: 'You.com Search', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'searxng', alias: 'searxng', name: 'SearXNG', category: 'search', noKeyRequired: true, baseUrlPlaceholder: 'http://localhost:8888', notes: 'Self-hosted metasearch' },
  { id: 'tinyfish', alias: 'tinyfish', name: 'TinyFish', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'ollama-search', alias: 'ols', name: 'Ollama Web Search', category: 'search', notes: 'Web Search (/v1/search)' },
  { id: 'xquik', alias: 'xquik', name: 'Xquik (X Search)', category: 'search', notes: 'X / Twitter Search (/v1/search)' },
  { id: 'jina-reader', alias: 'jinar', name: 'Jina Reader', category: 'search', noKeyRequired: true, notes: 'Page Fetch (/v1/fetch)' },
  { id: 'firecrawl', alias: 'fc', name: 'Firecrawl', category: 'search', notes: 'Web Scrape & Fetch (/v1/fetch)' },
];
