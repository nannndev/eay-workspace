import React, { useEffect, useRef, useState } from 'react';
import { GatewayConfig } from '../../types/gateway';
import {
  callAnthropicMessages,
  callOpenAIResponses,
  createEmbeddings,
  generateImage,
  textToSpeech,
  transcribeAudio,
} from '../../lib/gateway';

export function useMediaStudioModalState({
  isOpen,
  initialTab,
  initialText,
  config,
}: {
  isOpen: boolean;
  initialTab: 'images' | 'tts' | 'transcribe' | 'protocols';
  initialText: string;
  config: GatewayConfig;
}) {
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

  return {
    audioUrl,
    busy,
    copiedProto,
    error,
    generatedImages,
    handleGenerateImage,
    handleRunProtocol,
    handleRunTranscribe,
    handleRunTts,
    handleToggleRecording,
    imgModel,
    imgPrompt,
    imgSize,
    protoKind,
    protoModel,
    protoOutput,
    protoPrompt,
    recording,
    setCopiedProto,
    setError,
    setImgModel,
    setImgPrompt,
    setImgSize,
    setProtoKind,
    setProtoModel,
    setProtoPrompt,
    setSttFile,
    setSttModel,
    setSttTranslate,
    setTab,
    setTtsInput,
    setTtsModel,
    setTtsVoice,
    sttFile,
    sttModel,
    sttResult,
    sttTranslate,
    tab,
    ttsInput,
    ttsModel,
    ttsVoice,
  };
}
