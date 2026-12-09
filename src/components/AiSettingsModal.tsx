import { Cpu, KeyRound, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { AiConfig, AiProvider } from '../types';

interface Props {
  open: boolean;
  config: AiConfig;
  onChange: (next: AiConfig) => void;
  onClose: () => void;
}

export function AiSettingsModal({ open, config, onChange, onClose }: Props) {
  if (!open) return null;

  const setProvider = (provider: AiProvider) => {
    onChange({ ...config, provider });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Test Generation Engine</h2>
              <p className="text-xs text-slate-400">Choose Cloud LLM (Gemini / DeepSeek) or Instant Schema Fuzzing</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => setProvider('schema-engine')}
            className={`w-full rounded-xl border p-3.5 text-left transition ${
              config.provider === 'schema-engine'
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-medium text-white">
                <Cpu className="h-4 w-4 text-emerald-400" />
                OpenAPI Schema & Fuzzing Engine
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                Zero Key · Instant
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Deterministically parses OpenAPI 3.0 / Swagger 2.0 & plain-text specs in-browser to synthesize happy, boundary, and security probes without external API keys.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setProvider('gemini')}
            className={`w-full rounded-xl border p-3.5 text-left transition ${
              config.provider === 'gemini'
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-medium text-white">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                Google Gemini API
              </span>
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
                Free Tier Recommended
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Uses Gemini Structured JSON generation (`gemini-2.5-flash`) for context-aware semantic edge cases.
            </p>
          </button>

          {config.provider === 'gemini' && (
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                  Gemini API Key
                </label>
                <input
                  type="password"
                  value={config.geminiKey}
                  onChange={(e) => onChange({ ...config, geminiKey: e.target.value })}
                  placeholder="AIzaSy..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Model</label>
                <input
                  type="text"
                  value={config.geminiModel}
                  onChange={(e) => onChange({ ...config, geminiModel: e.target.value })}
                  placeholder="gemini-2.5-flash"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setProvider('deepseek')}
            className={`w-full rounded-xl border p-3.5 text-left transition ${
              config.provider === 'deepseek'
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-medium text-white">
                <Sparkles className="h-4 w-4 text-sky-400" />
                DeepSeek API
              </span>
              <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
                OpenAI-Compatible
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Calls `deepseek-chat` directly via HTTPS JSON mode to craft negative & boundary test payloads.
            </p>
          </button>

          {config.provider === 'deepseek' && (
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                  DeepSeek API Key
                </label>
                <input
                  type="password"
                  value={config.deepseekKey}
                  onChange={(e) => onChange({ ...config, deepseekKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Model</label>
                <input
                  type="text"
                  value={config.deepseekModel}
                  onChange={(e) => onChange({ ...config, deepseekModel: e.target.value })}
                  placeholder="deepseek-chat"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Keys stay locally in your browser (`localStorage`).
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
}
