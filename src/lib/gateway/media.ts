import {
  GatewayConfig,
} from '../../types/gateway';
import { cleanBaseUrl, buildV1Headers } from './http';

export async function generateImage(
  config: GatewayConfig,
  payload: { model: string; prompt: string; size?: string; n?: number }
): Promise<{ data?: Array<{ url?: string; b64_json?: string; revised_prompt?: string }> }> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/images/generations`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `Image generation failed (${res.status})`);
  }
  return res.json();
}

export async function textToSpeech(
  config: GatewayConfig,
  payload: { model: string; input: string; voice: string; response_format?: string }
): Promise<Blob> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/audio/speech`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify({ response_format: 'mp3', ...payload }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `TTS failed (${res.status})`);
  }
  return res.blob();
}

export async function transcribeAudio(
  config: GatewayConfig,
  file: File,
  model: string,
  translate = false
): Promise<{ text: string }> {
  const base = cleanBaseUrl(config.baseUrl);
  const form = new FormData();
  form.append('file', file);
  form.append('model', model || 'auto');
  const endpoint = translate ? '/v1/audio/translations' : '/v1/audio/transcriptions';
  const res = await fetch(`${base}${endpoint}`, {
    method: 'POST',
    headers: buildV1Headers(config, false),
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `Audio request failed (${res.status})`);
  }
  return res.json();
}

export async function createEmbeddings(
  config: GatewayConfig,
  model: string,
  input: string | string[]
): Promise<{ data?: Array<{ embedding: number[]; index: number }>; model?: string; usage?: Record<string, number> }> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/embeddings`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify({ model, input }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `Embeddings failed (${res.status})`);
  }
  return res.json();
}

export async function callAnthropicMessages(
  config: GatewayConfig,
  payload: { model: string; system?: string; max_tokens: number; messages: Array<{ role: string; content: string }> }
): Promise<Record<string, unknown>> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/messages`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `/v1/messages failed (${res.status})`);
  }
  return res.json();
}

export async function callOpenAIResponses(
  config: GatewayConfig,
  payload: { model: string; instructions?: string; input: string; reasoning?: { effort: string } }
): Promise<Record<string, unknown>> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/responses`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `/v1/responses failed (${res.status})`);
  }
  return res.json();
}
