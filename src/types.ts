export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type TestCategory = 'happy' | 'boundary' | 'negative';

export type InputMode = 'openapi' | 'natural';

export type AiProvider = 'gemini' | 'deepseek' | 'schema-engine';

export interface AiConfig {
  provider: AiProvider;
  geminiKey: string;
  geminiModel: string;
  deepseekKey: string;
  deepseekModel: string;
}

export interface ParsedParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'body';
  type: string;
  required: boolean;
  description?: string;
  example?: unknown;
  enumValues?: unknown[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
}

export interface ParsedEndpoint {
  id: string;
  method: HttpMethod;
  url: string;
  pathTemplate: string;
  summary: string;
  parameters: ParsedParameter[];
  requestBodySchema?: Record<string, unknown>;
  requestBodyExample?: Record<string, unknown>;
  expectedStatuses: number[];
}

export interface TestCase {
  id: string;
  name: string;
  endpointSummary: string;
  category: TestCategory;
  rationale: string;
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body?: string;
  expectedStatuses: number[];
  expectJsonField?: string;
  maxLatencyMs?: number;
}

export interface AssertionCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface TestRunResult {
  testId: string;
  status: 'idle' | 'running' | 'passed' | 'failed' | 'error';
  httpStatus?: number;
  statusText?: string;
  latencyMs?: number;
  responseBody?: string;
  responseHeaders?: Record<string, string>;
  errorMessage?: string;
  assertions: AssertionCheck[];
  executedAt?: string;
}

export interface SamplePreset {
  id: string;
  title: string;
  badge: string;
  mode: InputMode;
  description: string;
  content: string;
}
