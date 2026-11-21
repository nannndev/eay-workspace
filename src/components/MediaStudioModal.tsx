import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  SendHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { GatewayConfig } from '../types/gateway';
import {
  callAnthropicMessages,
  callOpenAIResponses,
  createEmbeddings,
  generateImage,
  textToSpeech,
  transcribeAudio,
} from '../lib/gatewayClient';

interface MediaStudioModalProps {
  isOpen: boolean;
  initialTab?: 'images' | 'tts' | 'transcribe' | 'protocols';
  initialText?: string;
  config: GatewayConfig;
  isConnected: boolean;
  onClose: () => void;
  onInsertText?: (text: string) => void;
}

export const MediaStudioModal: React.FC<MediaStudioModalProps> = ({
  isOpen,
  initialTab = 'images',
  initialText = '',
  config,
  isConnected,
  onClose,
  onInsertText,
}) => {
  const [tab, setTab] = useState<'images' | 'tts' | 'transcribe' | 'protocols'>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Image generation state
  const [imgModel, setImgModel] = useState('oa/gpt-image-1');
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgSize, setImgSize] = useState('1024x1024');
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);

  // TTS state
  const [ttsModel, setTtsModel] = useState('oa/tts-1');
  const [ttsVoice, setTtsVoice] = useState('alloy');
  const [ttsInput, setTtsInput] = useState(initialText);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Transcribe / Translate state
  const [sttModel, setSttModel] = useState('oa/whisper-1');
  const [sttTranslate, setSttTranslate] = useState(false);
  const [sttFile, setSttFile] = useState<File | null>(null);
  const [sttResult, setSttResult] = useState('');
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Protocol & Embeddings tester state
  const [protoKind, setProtoKind] = useState<'messages' | 'responses' | 'embeddings'>('messages');
  const [protoModel, setProtoModel] = useState('auto');
  const [protoPrompt, setProtoPrompt] = useState('Explain eay-gateway failover in two concise sentences.');
  const [protoOutput, setProtoOutput] = useState('');
  const [copiedProto, setCopiedProto] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    if (initialText) {
      setTtsInput(initialText);
    }
    setError('');
  }, [isOpen, initialTab, initialText]);

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imgPrompt.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await generateImage(config, {
        model: imgModel.trim() || 'auto',
        prompt: imgPrompt.trim(),
        size: imgSize,
        n: 1,
      });
      const urls = (res.data || [])
        .map((item) =>
          item.url ? item.url : item.b64_json ? `data:image/png;base64,${item.b64_json}` : ''
        )
        .filter(Boolean);
      setGeneratedImages(urls);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image generation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunTts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ttsInput.trim()) return;
    setBusy(true);
    setError('');
    try {
      const blob = await textToSpeech(config, {
        model: ttsModel.trim() || 'oa/tts-1',
        input: ttsInput.trim(),
        voice: ttsVoice,
      });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TTS synthesis failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setSttFile(new File([blob], `recording-${Date.now()}.webm`, { type: 'audio/webm' }));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      setError('Microphone permission denied or unavailable. You can upload an audio file instead.');
    }
  };

  const handleRunTranscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sttFile) return;
    setBusy(true);
    setError('');
    try {
      const res = await transcribeAudio(config, sttFile, sttModel.trim() || 'oa/whisper-1', sttTranslate);
      setSttResult(res.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio transcription failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunProtocol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!protoPrompt.trim()) return;
    setBusy(true);
    setError('');
    setProtoOutput('');
    try {
      if (protoKind === 'messages') {
        const res = await callAnthropicMessages(config, {
          model: protoModel.trim() || 'auto',
          max_tokens: 1024,
          messages: [{ role: 'user', content: protoPrompt.trim() }],
        });
        setProtoOutput(JSON.stringify(res, null, 2));
      } else if (protoKind === 'responses') {
        const res = await callOpenAIResponses(config, {
          model: protoModel.trim() || 'auto',
          input: protoPrompt.trim(),
          reasoning: { effort: 'low' },
        });
        setProtoOutput(JSON.stringify(res, null, 2));
      } else {
        const res = await createEmbeddings(config, protoModel.trim() || 'oa/text-embedding-3-small', protoPrompt.trim());
        const vec = res.data?.[0]?.embedding || [];
        setProtoOutput(
          JSON.stringify(
            {
              model: res.model,
              dimensions: vec.length,
              preview_first_8: vec.slice(0, 8),
              usage: res.usage,
            },
            null,
            2
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Protocol call failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
          >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="text-sm font-semibold">Media & Protocol Studio (/v1)</div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              {(
                [
                  { id: 'images', label: 'Images', icon: ImageIcon },
                  { id: 'tts', label: 'Speech', icon: Volume2 },
                  { id: 'transcribe', label: 'Audio', icon: Mic },
                  { id: 'protocols', label: 'Protocols', icon: Code2 },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                      tab === item.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close studio"
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {!isConnected && (
            <div className="p-3 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 text-amber-200">
              eay-gateway is offline. Start your local gateway daemon to run /v1 media and protocol endpoints.
            </div>
          )}

          {error && (
            <div className="p-3 rounded-[var(--radius-sm)] border border-red-500/40 bg-red-500/10 text-red-300 font-mono">
              {error}
            </div>
          )}

          {/* IMAGE GENERATION */}
          {tab === 'images' && (
            <form onSubmit={handleGenerateImage} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">Model (POST /v1/images/generations)</label>
                  <input
                    type="text"
                    value={imgModel}
                    onChange={(e) => setImgModel(e.target.value)}
                    placeholder="oa/gpt-image-1 or dall-e-3"
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">Size</label>
                  <select
                    value={imgSize}
                    onChange={(e) => setImgSize(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    <option value="1024x1024">1024x1024</option>
                    <option value="1792x1024">1792x1024</option>
                    <option value="1024x1792">1024x1792</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">Prompt</label>
                <textarea
                  value={imgPrompt}
                  onChange={(e) => setImgPrompt(e.target.value)}
                  rows={3}
                  placeholder="Describe the image or diagram to generate..."
                  className="w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!isConnected || busy || !imgPrompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Generate Image</span>
              </button>

              {generatedImages.length > 0 && (
                <div className="grid grid-cols-1 gap-3 pt-2">
                  {generatedImages.map((src, i) => (
                    <div
                      key={i}
                      className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden"
                    >
                      <img
                        src={src}
                        alt={`Generated ${i + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-80 object-contain"
                      />
                      <div className="px-3 py-2 border-t border-[var(--border-subtle)] flex justify-end">
                        <a
                          href={src}
                          download={`eay-image-${i + 1}.png`}
                          className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PNG</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}

          {/* TEXT TO SPEECH */}
          {tab === 'tts' && (
            <form onSubmit={handleRunTts} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">Model (POST /v1/audio/speech)</label>
                  <input
                    type="text"
                    value={ttsModel}
                    onChange={(e) => setTtsModel(e.target.value)}
                    placeholder="oa/tts-1"
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">Voice</label>
                  <select
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    {['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">Text to Speak</label>
                <textarea
                  value={ttsInput}
                  onChange={(e) => setTtsInput(e.target.value)}
                  rows={4}
                  placeholder="Paste research summary, draft, or notes to listen..."
                  className="w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!isConnected || busy || !ttsInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Synthesize Speech</span>
              </button>

              {audioUrl && (
                <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2">
                  <audio controls src={audioUrl} className="w-full" />
                  <div className="flex justify-end">
                    <a
                      href={audioUrl}
                      download="eay-speech.mp3"
                      className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download MP3</span>
                    </a>
                  </div>
                </div>
              )}
            </form>
          )}

          {/* AUDIO TRANSCRIBE / TRANSLATE */}
          {tab === 'transcribe' && (
            <form onSubmit={handleRunTranscribe} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">
                    Model (/v1/audio/{sttTranslate ? 'translations' : 'transcriptions'})
                  </label>
                  <input
                    type="text"
                    value={sttModel}
                    onChange={(e) => setSttModel(e.target.value)}
                    placeholder="oa/whisper-1"
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={sttTranslate}
                      onChange={(e) => setSttTranslate(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Translate to English (/translations)</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 p-4 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                <button
                  type="button"
                  onClick={handleToggleRecording}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border font-medium ${
                    recording
                      ? 'border-red-500/60 bg-red-500/15 text-red-300'
                      : 'border-[var(--border-strong)] text-[var(--text-primary)]'
                  }`}
                >
                  {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{recording ? 'Stop Recording' : 'Record Mic'}</span>
                </button>
                <span className="text-[var(--text-muted)]">or</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setSttFile(e.target.files?.[0] || null)}
                  className="text-xs text-[var(--text-secondary)]"
                />
                {sttFile && (
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    Selected: {sttFile.name}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={!isConnected || busy || !sttFile}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{sttTranslate ? 'Translate Audio' : 'Transcribe Audio'}</span>
              </button>

              {sttResult && (
                <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
                  <div className="text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {sttResult}
                  </div>
                  {onInsertText && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onInsertText(sttResult);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold"
                      >
                        <SendHorizontal className="w-3.5 h-3.5" />
                        <span>Insert into Composer</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {/* PROTOCOLS & EMBEDDINGS */}
          {tab === 'protocols' && (
            <form onSubmit={handleRunProtocol} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">Endpoint</label>
                  <select
                    value={protoKind}
                    onChange={(e) => {
                      const next = e.target.value as 'messages' | 'responses' | 'embeddings';
                      setProtoKind(next);
                      setProtoModel(next === 'embeddings' ? 'oa/text-embedding-3-small' : 'auto');
                    }}
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    <option value="messages">POST /v1/messages (Anthropic Native)</option>
                    <option value="responses">POST /v1/responses (OpenAI Responses)</option>
                    <option value="embeddings">POST /v1/embeddings (Vectors)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">Model ID</label>
                  <input
                    type="text"
                    value={protoModel}
                    onChange={(e) => setProtoModel(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">Input / Prompt</label>
                <textarea
                  value={protoPrompt}
                  onChange={(e) => setProtoPrompt(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={!isConnected || busy || !protoPrompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Send Request</span>
              </button>

              {protoOutput && (
                <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-hidden">
                  <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
                    <span>Response JSON</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(protoOutput);
                        setCopiedProto(true);
                        window.setTimeout(() => setCopiedProto(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {copiedProto ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedProto ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="p-3 font-mono text-[11px] text-[var(--text-secondary)] overflow-x-auto max-h-60 m-0">
                    {protoOutput}
                  </pre>
                </div>
              )}
            </form>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
