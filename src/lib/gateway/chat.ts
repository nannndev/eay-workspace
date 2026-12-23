import {
  ExecutionMode,
  GatewayConfig,
  InferenceProtocol,
  MessageAttachment,
  ReasoningEffort,
} from '../../types/gateway';
import { APP_HEADER, cleanBaseUrl } from './http';

// Streaming Chat Completions (/v1/chat/completions, /v1/responses, /v1/messages)
export interface StreamChatOptions {
  config: GatewayConfig;
  model: string;
  protocol?: InferenceProtocol;
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
    attachments?: MessageAttachment[];
  }>;
  sessionId: string;
  runId: string;
  projectId?: string | null;
  teamId?: string | null;
  skills?: string[];
  mcpServers?: string[];
  reasoningEffort?: ReasoningEffort;
  executionMode?: ExecutionMode;
  webSearch?: boolean;
  /** Deep research mode; implies web search. */
  deepResearch?: boolean;
  /** Skip Project Cortex for this request (`x-eay-cortex: off`). */
  cortexOff?: boolean;
  redactSecrets?: boolean;
  maxContextChars?: number;
  temperature?: number;
  signal?: AbortSignal;
  onToken: (delta: { content?: string; reasoning?: string; model?: string }) => void;
  onUsage?: (usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }) => void;
}

export function buildChatRequestSpec(opts: Omit<StreamChatOptions, 'onToken' | 'onUsage' | 'signal'>) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...APP_HEADER,
    'x-eay-session-id': opts.sessionId,
    'x-eay-run-id': opts.runId,
  };
  if (opts.config.virtualKey.trim()) {
    headers['authorization'] = `Bearer ${opts.config.virtualKey.trim()}`;
  }
  if (opts.projectId) headers['x-eay-project'] = opts.projectId;
  if (opts.teamId) headers['x-eay-team'] = opts.teamId;
  if (opts.executionMode !== 'no_tools') {
    const rawSkills = opts.skills || [];
    const disabledAll = rawSkills.includes('none') || rawSkills.includes('-');
    // Also detect inline @skill-name or /skill-name mentions in the latest user prompt
    const lastUserText =
      [...opts.messages].reverse().find((m) => m.role === 'user')?.content || '';
    const inlineSkillMatches = Array.from(
      lastUserText.matchAll(/(?:^|\s)[@/$]([a-z0-9][a-z0-9-_]{1,48})(?=\s|$)/gi)
    ).map((m) => m[1].toLowerCase());
    const mergedSkills = Array.from(
      new Set([
        ...rawSkills.filter((s) => s !== 'none' && s !== '-'),
        ...inlineSkillMatches,
        ...(disabledAll ? [] : ['*']),
      ])
    );
    if (mergedSkills.length > 0) {
      headers['x-eay-skills'] = mergedSkills.join(',');
    }
  } else if (opts.skills && opts.skills.length > 0) {
    headers['x-eay-skills'] = opts.skills.join(',');
  }
  if (opts.mcpServers && opts.mcpServers.length > 0) headers['x-eay-mcp'] = opts.mcpServers.join(',');
  if (opts.deepResearch) headers['x-eay-web-search'] = 'deep';
  else if (opts.webSearch) headers['x-eay-web-search'] = 'true';
  if (opts.redactSecrets) headers['x-eay-redact'] = 'true';
  if (opts.cortexOff && opts.projectId) headers['x-eay-cortex'] = 'off';
  if (opts.executionMode === 'ask_writes') {
    headers['x-eay-tool-mode'] = 'all';
    headers['x-eay-approval'] = 'manual_for_writes';
  } else if (opts.executionMode === 'manual') {
    headers['x-eay-tool-mode'] = 'all';
    headers['x-eay-approval'] = 'manual';
  } else if (opts.executionMode === 'read_only') {
    headers['x-eay-tool-mode'] = 'read_only';
    headers['x-eay-approval'] = 'auto';
  } else if (opts.executionMode === 'no_tools') {
    headers['x-eay-tool-mode'] = 'none';
  }
  if (opts.maxContextChars && opts.maxContextChars > 0) {
    headers['x-eay-max-context-chars'] = String(opts.maxContextChars);
  }

  const formattedMessages = opts.messages.map((m) => {
    if (!m.attachments || m.attachments.length === 0) {
      return { role: m.role, content: m.content };
    }
    const parts: Array<Record<string, unknown>> = [];
    if (m.content.trim()) {
      parts.push({ type: 'text', text: m.content });
    }
    for (const att of m.attachments) {
      if (att.kind === 'image' && att.dataUrl) {
        parts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
      } else if (att.kind === 'pdf' && att.dataUrl) {
        parts.push({
          type: 'file',
          file: { filename: att.name, file_data: att.dataUrl },
        });
      } else if (att.textContent) {
        parts.push({
          type: 'text',
          text: `\n--- File: ${att.name} ---\n${att.textContent}\n--- End ${att.name} ---`,
        });
      }
    }
    return { role: m.role, content: parts };
  });

  const protocol = opts.protocol || 'chat_completions';

  if (protocol === 'responses') {
    const sys = opts.messages.find((m) => m.role === 'system')?.content;
    const nonSys = opts.messages.filter((m) => m.role !== 'system');
    const lastUser = nonSys[nonSys.length - 1]?.content || '';
    const input =
      nonSys.length <= 1
        ? lastUser
        : nonSys.map((m) => ({
            role: m.role,
            content: m.content,
          }));
    const body: Record<string, unknown> = {
      model: opts.model || 'auto',
      input,
      stream: true,
    };
    if (sys) body.instructions = sys;
    if (opts.reasoningEffort && opts.reasoningEffort !== 'off') {
      body.reasoning = { effort: opts.reasoningEffort };
    } else if (typeof opts.temperature === 'number') {
      body.temperature = opts.temperature;
    }
    return {
      url: `${cleanBaseUrl(opts.config.baseUrl)}/v1/responses`,
      headers,
      body,
    };
  }

  if (protocol === 'messages') {
    const sys = opts.messages.find((m) => m.role === 'system')?.content;
    const nonSys = opts.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }));
    const body: Record<string, unknown> = {
      model: opts.model || 'auto',
      max_tokens: 4096,
      messages: nonSys.length > 0 ? nonSys : [{ role: 'user', content: 'Hello' }],
      stream: true,
    };
    if (sys) body.system = sys;
    if (typeof opts.temperature === 'number') {
      body.temperature = opts.temperature;
    }
    return {
      url: `${cleanBaseUrl(opts.config.baseUrl)}/v1/messages`,
      headers,
      body,
    };
  }

  const body: Record<string, unknown> = {
    model: opts.model || 'auto',
    messages: formattedMessages,
    stream: true,
    stream_options: { include_usage: true },
  };
  if (opts.reasoningEffort && opts.reasoningEffort !== 'off') {
    body.reasoning_effort = opts.reasoningEffort;
  } else if (typeof opts.temperature === 'number') {
    body.temperature = opts.temperature;
  }

  return {
    url: `${cleanBaseUrl(opts.config.baseUrl)}/v1/chat/completions`,
    headers,
    body,
  };
}

export async function streamChatCompletion(opts: StreamChatOptions): Promise<void> {
  const spec = buildChatRequestSpec(opts);
  const res = await fetch(spec.url, {
    method: 'POST',
    headers: spec.headers,
    body: JSON.stringify(spec.body),
    signal: opts.signal,
  });

  if (!res.ok) {
    let message = `Gateway error (${res.status})`;
    try {
      const errJson = await res.json();
      message = errJson?.error?.message || errJson?.detail || message;
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) message = txt.slice(0, 300);
    }
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    const json = await res.json();
    const choice = json?.choices?.[0]?.message;
    const nonStreamReasoning = choice?.reasoning_content || choice?.reasoning;
    if (nonStreamReasoning) opts.onToken({ reasoning: nonStreamReasoning, model: json.model });
    if (choice?.content) opts.onToken({ content: choice.content, model: json.model });
    // Responses API non-stream fallback
    if (typeof json?.output_text === 'string') {
      opts.onToken({ content: json.output_text, model: json.model });
    }
    // Anthropic Messages API non-stream fallback
    if (Array.isArray(json?.content)) {
      for (const block of json.content) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          opts.onToken({ content: block.text, model: json.model });
        } else if (block?.type === 'thinking' && typeof block.thinking === 'string') {
          opts.onToken({ reasoning: block.thinking, model: json.model });
        }
      }
    }
    if (json?.usage && opts.onUsage) opts.onUsage(json.usage);
    return;
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Readable stream unavailable');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;

      let streamError: string | undefined;
      try {
        const parsed = JSON.parse(payload);
        // The gateway streams while tools still run, so a failure can follow text already shown.
        if (parsed?.error || parsed?.type === 'error') {
          streamError = parsed.error?.message || parsed.message || 'The response was interrupted';
        }
        if (parsed.usage && opts.onUsage) {
          opts.onUsage(parsed.usage);
        }
        const delta = parsed?.choices?.[0]?.delta;
        if (delta) {
          const content = typeof delta.content === 'string' ? delta.content : undefined;
          const reasoning =
            typeof delta.reasoning_content === 'string'
              ? delta.reasoning_content
              : typeof delta.reasoning === 'string'
              ? delta.reasoning
              : typeof delta.thinking === 'string'
              ? delta.thinking
              : undefined;
          if (content || reasoning) {
            opts.onToken({ content, reasoning, model: parsed.model });
          }
        } else if (parsed?.type === 'response.output_text.delta' && typeof parsed.delta === 'string') {
          opts.onToken({ content: parsed.delta, model: parsed.model });
        } else if (parsed?.type === 'response.reasoning_summary_text.delta' && typeof parsed.delta === 'string') {
          opts.onToken({ reasoning: parsed.delta, model: parsed.model });
        } else if (parsed?.type === 'content_block_delta' && parsed?.delta) {
          if (typeof parsed.delta.text === 'string') {
            opts.onToken({ content: parsed.delta.text });
          } else if (typeof parsed.delta.thinking === 'string') {
            opts.onToken({ reasoning: parsed.delta.thinking });
          }
        }
      } catch {
        // Ignore partial or heartbeat SSE chunks
      }
      if (streamError) {
        await reader.cancel().catch(() => {});
        throw new Error(streamError);
      }
    }
  }
}
