import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  FileJson,
  FileText,
  FlaskConical,
  Loader2,
  Play,
  Settings2,
  ShieldAlert,
  Sparkles,
  Terminal,
  Zap
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AiSettingsModal } from './components/AiSettingsModal';
import { TestCaseCard } from './components/TestCaseCard';
import { SAMPLE_PRESETS } from './data/presets';
import {
  downloadTextFile,
  exportCurlScript,
  exportJsonReport,
  exportMarkdownReport,
  exportNodeTestFile,
  exportPytestFile
} from './lib/exporters';
import { generateTestSuite } from './lib/generator';
import { executeTestCase } from './lib/runner';
import { parseNaturalSpec, parseOpenApiSpec } from './lib/specParser';
import type { AiConfig, InputMode, ParsedEndpoint, TestCase, TestCategory, TestRunResult } from './types';

const STORAGE_KEY = 'specprobe_ai_config_v1';

function loadInitialAiConfig(): AiConfig {
  const envGemini = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ?? '';
  const envDeepSeek = (import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined) ?? '';

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<AiConfig>;
      return {
        provider: parsed.provider ?? (envGemini ? 'gemini' : envDeepSeek ? 'deepseek' : 'schema-engine'),
        geminiKey: parsed.geminiKey ?? envGemini,
        geminiModel: parsed.geminiModel || 'gemini-2.5-flash',
        deepseekKey: parsed.deepseekKey ?? envDeepSeek,
        deepseekModel: parsed.deepseekModel || 'deepseek-chat'
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    provider: envGemini ? 'gemini' : envDeepSeek ? 'deepseek' : 'schema-engine',
    geminiKey: envGemini,
    geminiModel: 'gemini-2.5-flash',
    deepseekKey: envDeepSeek,
    deepseekModel: 'deepseek-chat'
  };
}

export function App() {
  const [activePresetId, setActivePresetId] = useState<string>(SAMPLE_PRESETS[0].id);
  const [inputMode, setInputMode] = useState<InputMode>(SAMPLE_PRESETS[0].mode);
  const [specText, setSpecText] = useState<string>(SAMPLE_PRESETS[0].content);

  const [aiConfig, setAiConfig] = useState<AiConfig>(loadInitialAiConfig);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [engineUsed, setEngineUsed] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [results, setResults] = useState<Record<string, TestRunResult>>({});
  const [runningAll, setRunningAll] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<'all' | TestCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'passed' | 'failed'>('all');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(aiConfig));
    } catch {
      // ignore storage errors
    }
  }, [aiConfig]);

  // Live preview of detected endpoints from current spec input
  const previewParse = useMemo((): { endpoints: ParsedEndpoint[]; error: string | null } => {
    try {
      const eps = inputMode === 'openapi' ? parseOpenApiSpec(specText) : parseNaturalSpec(specText);
      return { endpoints: eps, error: null };
    } catch (err) {
      return { endpoints: [], error: (err as Error).message };
    }
  }, [specText, inputMode]);

  // Auto-generate initial suite on first mount so judges immediately see an actionable workbench
  useEffect(() => {
    void handleGenerate(SAMPLE_PRESETS[0].content, SAMPLE_PRESETS[0].mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleGenerate(overrideSpec?: string, overrideMode?: InputMode) {
    const targetSpec = overrideSpec ?? specText;
    const targetMode = overrideMode ?? inputMode;
    setGenerating(true);
    setGenError(null);

    try {
      const { cases, engineLabel } = await generateTestSuite(targetSpec, targetMode, aiConfig);
      setTestCases(cases);
      setEngineUsed(engineLabel);
      setResults({});
      setCategoryFilter('all');
      setStatusFilter('all');
    } catch (err) {
      setGenError((err as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  function handleSelectPreset(presetId: string) {
    const found = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setInputMode(found.mode);
    setSpecText(found.content);
    void handleGenerate(found.content, found.mode);
  }

  async function handleRunSingle(tc: TestCase) {
    setResults((prev) => ({
      ...prev,
      [tc.id]: { testId: tc.id, status: 'running', assertions: [] }
    }));
    const outcome = await executeTestCase(tc);
    setResults((prev) => ({
      ...prev,
      [tc.id]: outcome
    }));
  }

  async function handleRunAll() {
    if (testCases.length === 0 || runningAll) return;
    setRunningAll(true);

    // Mark all queued tests as running
    setResults((prev) => {
      const next = { ...prev };
      for (const tc of testCases) {
        next[tc.id] = { testId: tc.id, status: 'running', assertions: [] };
      }
      return next;
    });

    // Run in controlled batches of 4 for crisp real-time visual feedback without saturating public APIs
    const batchSize = 4;
    for (let i = 0; i < testCases.length; i += batchSize) {
      const slice = testCases.slice(i, i + batchSize);
      const outcomes = await Promise.all(slice.map((tc) => executeTestCase(tc)));
      setResults((prev) => {
        const next = { ...prev };
        for (const out of outcomes) {
          next[out.testId] = out;
        }
        return next;
      });
    }

    setRunningAll(false);
  }

  function handleUpdateCase(updated: TestCase) {
    setTestCases((prev) => prev.map((tc) => (tc.id === updated.id ? updated : tc)));
  }

  const metrics = useMemo(() => {
    const total = testCases.length;
    let executed = 0;
    let passed = 0;
    let failed = 0;
    const latencies: number[] = [];

    for (const tc of testCases) {
      const r = results[tc.id];
      if (!r || r.status === 'idle' || r.status === 'running') continue;
      executed++;
      if (r.status === 'passed') passed++;
      else failed++;
      if (typeof r.latencyMs === 'number') latencies.push(r.latencyMs);
    }

    const avgLatency =
      latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
    const maxLatency = latencies.length > 0 ? Math.max(...latencies) : 0;
    const passRate = executed > 0 ? Math.round((passed / executed) * 100) : 0;

    return { total, executed, passed, failed, avgLatency, maxLatency, passRate };
  }, [testCases, results]);

  const filteredCases = useMemo(() => {
    return testCases.filter((tc) => {
      if (categoryFilter !== 'all' && tc.category !== categoryFilter) return false;
      if (statusFilter !== 'all') {
        const st = results[tc.id]?.status;
        if (statusFilter === 'passed' && st !== 'passed') return false;
        if (statusFilter === 'failed' && st !== 'failed' && st !== 'error') return false;
      }
      return true;
    });
  }, [testCases, results, categoryFilter, statusFilter]);

  const activeEngineChip =
    aiConfig.provider === 'gemini'
      ? `Gemini (${aiConfig.geminiModel || 'gemini-2.5-flash'})`
      : aiConfig.provider === 'deepseek'
        ? `DeepSeek (${aiConfig.deepseekModel || 'deepseek-chat'})`
        : 'Schema Fuzzing Engine (Zero-Key)';

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
              <FlaskConical className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">SpecProbe AI</h1>
                <span className="hidden rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300 sm:inline-block">
                  AI · Cybersecurity · Dev Tools
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Paste OpenAPI/Swagger or plain-text API specs → Generate happy, boundary & negative tests → Run live
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-slate-800"
            >
              <Settings2 className="h-3.5 w-3.5 text-indigo-400" />
              <span>Engine:</span>
              <span className="font-semibold text-indigo-300">{activeEngineChip}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Workbench */}
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* LEFT COLUMN: 1. Spec Input & Presets */}
        <section className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <FileCode2 className="h-4 w-4 text-indigo-400" />
                1. API Specification Input
              </h2>
              <span className="text-[11px] text-slate-400">Try a live CORS-ready demo API:</span>
            </div>

            {/* 3 Built-in Demo Presets */}
            <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {SAMPLE_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-500/15 shadow-sm shadow-indigo-500/10'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                      {preset.badge}
                    </span>
                    <span className="mt-1 text-xs font-semibold text-white">{preset.title}</span>
                  </button>
                );
              })}
            </div>

            {/* Input Mode Tabs */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap rounded-xl border border-slate-800 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setInputMode('openapi')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    inputMode === 'openapi'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  OpenAPI / Swagger (YAML · JSON)
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('natural')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    inputMode === 'natural'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Plain-Text Description
                </button>
              </div>
            </div>

            {/* Specification Code Editor */}
            <div className="mt-3">
              <textarea
                value={specText}
                onChange={(e) => {
                  setSpecText(e.target.value);
                  setActivePresetId('');
                }}
                rows={18}
                spellCheck={false}
                placeholder={
                  inputMode === 'openapi'
                    ? 'Paste OpenAPI 3.0 / Swagger 2.0 YAML or JSON here...'
                    : 'Example:\nGET https://jsonplaceholder.typicode.com/posts/1\nExpected: 200 OK with JSON field "title"'
                }
                className="font-mono w-full rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs leading-relaxed text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Live Spec Validation & Detected Endpoints Bar */}
            <div className="mt-2.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
              {previewParse.error ? (
                <div className="flex items-start gap-2 text-xs text-amber-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{previewParse.error}</span>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-emerald-300">
                      {previewParse.endpoints.length} endpoint{previewParse.endpoints.length === 1 ? '' : 's'} detected
                    </span>
                    <span className="text-[11px] text-slate-400">Ready to synthesize tests</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {previewParse.endpoints.map((ep) => (
                      <span
                        key={ep.id}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                      >
                        <strong className="text-indigo-300">{ep.method}</strong> {ep.pathTemplate}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {genError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div>
                  <p className="font-semibold">Generation Error</p>
                  <p className="mt-0.5 text-rose-300/90">{genError}</p>
                </div>
              </div>
            )}

            {/* Primary Generate Button */}
            <button
              type="button"
              disabled={generating || Boolean(previewParse.error)}
              onClick={() => void handleGenerate()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Synthesizing Test Suite...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate Executable Test Cases
                </>
              )}
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN: 2. Suite Runner, Code Export & Visual Report */}
        <section className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          {/* Metrics & Execution Report Banner */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  2. Live Execution & Pass/Fail Report
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Generated by <span className="text-slate-200">{engineUsed || activeEngineChip}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={testCases.length === 0 || runningAll}
                  onClick={() => void handleRunAll()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {runningAll ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Executing Requests...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Run All Tests ({testCases.length})
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <span className="text-[11px] font-medium text-slate-400">Pass Rate</span>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-xl font-bold text-white">
                    {metrics.executed > 0 ? `${metrics.passRate}%` : '—'}
                  </span>
                  <span className="text-xs text-slate-400">
                    {metrics.executed}/{metrics.total} run
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${metrics.executed > 0 ? metrics.passRate : 0}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Passed
                </span>
                <div className="mt-1 text-xl font-bold text-emerald-300">{metrics.passed}</div>
                <span className="text-[11px] text-slate-500">Assertions satisfied</span>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <span className="flex items-center gap-1 text-[11px] font-medium text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Failed / Findings
                </span>
                <div className="mt-1 text-xl font-bold text-rose-300">{metrics.failed}</div>
                <span className="text-[11px] text-slate-500">Schema or status mismatch</span>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <span className="flex items-center gap-1 text-[11px] font-medium text-sky-400">
                  <Zap className="h-3.5 w-3.5" />
                  Avg / Max Latency
                </span>
                <div className="mt-1 text-xl font-bold text-sky-300">
                  {metrics.executed > 0 ? `${metrics.avgLatency} ms` : '—'}
                </div>
                <span className="text-[11px] text-slate-500">
                  {metrics.executed > 0 ? `Peak: ${metrics.maxLatency} ms` : 'Awaiting run'}
                </span>
              </div>
            </div>

            {/* Export Runnable Test Suite & Export QA Reports Toolbar */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-slate-400">Export Runnable Tests:</span>
                <button
                  type="button"
                  disabled={testCases.length === 0}
                  onClick={() =>
                    downloadTextFile('api-tests.test.mjs', exportNodeTestFile(testCases), 'text/javascript')
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-indigo-500 hover:text-white disabled:opacity-40"
                >
                  <Code2 className="h-3 w-3 text-emerald-400" />
                  Node.js (`node --test`)
                </button>
                <button
                  type="button"
                  disabled={testCases.length === 0}
                  onClick={() => downloadTextFile('test_api.py', exportPytestFile(testCases), 'text/x-python')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-indigo-500 hover:text-white disabled:opacity-40"
                >
                  <FileCode2 className="h-3 w-3 text-sky-400" />
                  Python (`pytest`)
                </button>
                <button
                  type="button"
                  disabled={testCases.length === 0}
                  onClick={() => downloadTextFile('run-api-tests.sh', exportCurlScript(testCases), 'text/x-shellscript')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-indigo-500 hover:text-white disabled:opacity-40"
                >
                  <Terminal className="h-3 w-3 text-amber-400" />
                  cURL (`.sh`)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-slate-400">Export Report:</span>
                <button
                  type="button"
                  disabled={metrics.executed === 0}
                  onClick={() =>
                    downloadTextFile(
                      'api-test-report.md',
                      exportMarkdownReport(testCases, results, engineUsed || activeEngineChip),
                      'text/markdown'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-emerald-500 hover:text-white disabled:opacity-40"
                >
                  <FileText className="h-3 w-3 text-indigo-400" />
                  Markdown (`.md`)
                </button>
                <button
                  type="button"
                  disabled={metrics.executed === 0}
                  onClick={() =>
                    downloadTextFile(
                      'api-test-report.json',
                      exportJsonReport(testCases, results, engineUsed || activeEngineChip),
                      'application/json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-emerald-500 hover:text-white disabled:opacity-40"
                >
                  <FileJson className="h-3 w-3 text-violet-400" />
                  JSON (`.json`)
                </button>
              </div>
            </div>
          </div>

          {/* Filter Bar & Test Case List */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'happy', 'boundary', 'negative'] as const).map((cat) => {
                  const count =
                    cat === 'all' ? testCases.length : testCases.filter((t) => t.category === cat).length;
                  const labels = {
                    all: 'All Cases',
                    happy: 'Happy Path',
                    boundary: 'Boundary',
                    negative: 'Negative & Security'
                  };
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        categoryFilter === cat
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {labels[cat]} ({count})
                    </button>
                  );
                })}
              </div>

              {metrics.executed > 0 && (
                <div className="flex items-center gap-1">
                  {(['all', 'passed', 'failed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                        statusFilter === st
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredCases.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 py-12 text-center">
                <Download className="h-8 w-8 text-slate-600" />
                <p className="mt-2 text-sm font-medium text-slate-300">No matching test cases</p>
                <p className="mt-1 text-xs text-slate-500">
                  Adjust category/status filters or click "Generate Executable Test Cases".
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredCases.map((tc) => (
                  <TestCaseCard
                    key={tc.id}
                    testCase={tc}
                    result={results[tc.id]}
                    onRunSingle={(c) => void handleRunSingle(c)}
                    onUpdateCase={handleUpdateCase}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <AiSettingsModal
        open={settingsOpen}
        config={aiConfig}
        onChange={setAiConfig}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
