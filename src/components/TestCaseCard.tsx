import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  Play,
  XCircle
} from 'lucide-react';
import { useState } from 'react';
import type { HttpMethod, TestCase, TestCategory, TestRunResult } from '../types';

interface Props {
  testCase: TestCase;
  result?: TestRunResult;
  onRunSingle: (tc: TestCase) => void;
  onUpdateCase: (updated: TestCase) => void;
}

const METHOD_STYLES: Record<HttpMethod, string> = {
  GET: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  POST: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  PUT: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PATCH: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  DELETE: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
};

const CATEGORY_META: Record<TestCategory, { label: string; style: string }> = {
  happy: {
    label: 'Happy Path',
    style: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
  },
  boundary: {
    label: 'Boundary',
    style: 'bg-amber-500/10 text-amber-300 border-amber-500/20'
  },
  negative: {
    label: 'Negative / Security',
    style: 'bg-rose-500/10 text-rose-300 border-rose-500/20'
  }
};

export function TestCaseCard({ testCase, result, onRunSingle, onUpdateCase }: Props) {
  const [expanded, setExpanded] = useState(false);
  const status = result?.status ?? 'idle';
  const cat = CATEGORY_META[testCase.category];

  return (
    <div
      className={`rounded-xl border transition ${
        status === 'passed'
          ? 'border-emerald-500/30 bg-slate-900/90'
          : status === 'failed' || status === 'error'
            ? 'border-rose-500/35 bg-slate-900/95'
            : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg text-left focus:outline-none"
        >
          <span className="mt-0.5 text-slate-400">
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${METHOD_STYLES[testCase.method]}`}
              >
                {testCase.method}
              </span>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${cat.style}`}>
                {cat.label}
              </span>
              <span className="truncate text-sm font-medium text-slate-100">{testCase.name}</span>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-slate-400">{testCase.url}</p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {status === 'running' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Running
            </span>
          )}

          {status === 'passed' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              PASS · {result?.httpStatus}
            </span>
          )}

          {status === 'failed' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300">
              <XCircle className="h-3.5 w-3.5" />
              FAIL · {result?.httpStatus}
            </span>
          )}

          {status === 'error' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              NET/CORS
            </span>
          )}

          {result?.latencyMs !== undefined && status !== 'running' && (
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-300">
              <Clock className="h-3 w-3 text-slate-400" />
              {result.latencyMs} ms
            </span>
          )}

          <button
            type="button"
            disabled={status === 'running'}
            onClick={() => onRunSingle(testCase)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500 hover:bg-indigo-600 hover:text-white disabled:opacity-50"
            title="Run this test case"
          >
            <Play className="h-3.5 w-3.5" />
            Run
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 border-t border-slate-800/80 bg-slate-950/60 p-4 text-xs">
          <p className="text-slate-300">
            <span className="font-semibold text-slate-200">Rationale: </span>
            {testCase.rationale}
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-slate-400">Target URL (Editable)</label>
              <input
                type="text"
                value={testCase.url}
                onChange={(e) => onUpdateCase({ ...testCase, url: e.target.value })}
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Expected HTTP Codes (comma-sep)
              </label>
              <input
                type="text"
                value={testCase.expectedStatuses.join(', ')}
                onChange={(e) => {
                  const nums = e.target.value
                    .split(',')
                    .map((s) => Number(s.trim()))
                    .filter((n) => !Number.isNaN(n) && n >= 100 && n < 600);
                  if (nums.length > 0) {
                    onUpdateCase({ ...testCase, expectedStatuses: nums });
                  }
                }}
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {['POST', 'PUT', 'PATCH'].includes(testCase.method) && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">Request JSON Payload (Editable)</label>
              <textarea
                rows={4}
                value={testCase.body ?? ''}
                onChange={(e) => onUpdateCase({ ...testCase, body: e.target.value })}
                className="font-mono w-full rounded-lg border border-slate-800 bg-slate-900 p-2.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {result && result.assertions.length > 0 && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Assertions ({result.assertions.filter((a) => a.passed).length}/{result.assertions.length} Passed)
              </div>
              <ul className="space-y-1.5">
                {result.assertions.map((a, i) => (
                  <li key={i} className="flex items-start gap-2">
                    {a.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    )}
                    <div>
                      <span className={a.passed ? 'font-medium text-emerald-300' : 'font-medium text-rose-300'}>
                        {a.label}
                      </span>
                      <span className="ml-2 text-slate-400">— {a.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result?.responseBody !== undefined && (
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Live Response Body ({result.httpStatus} {result.statusText})</span>
                <span>{result.latencyMs} ms</span>
              </div>
              <pre className="max-h-52 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-slate-300">
                {result.responseBody || '(empty response body)'}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
