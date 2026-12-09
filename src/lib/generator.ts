import type { AiConfig, HttpMethod, InputMode, ParsedEndpoint, TestCase, TestCategory } from '../types';
import { parseNaturalSpec, parseOpenApiSpec } from './specParser';

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildUrlWithParams(
  templateUrl: string,
  pathValues: Record<string, string | number>,
  queryValues: Record<string, string | number | boolean>
): string {
  let resolved = templateUrl;
  for (const [k, v] of Object.entries(pathValues)) {
    resolved = resolved
      .replace(new RegExp(`\\{${k}\\}`, 'g'), encodeURIComponent(String(v)))
      .replace(new RegExp(`:${k}\\b`, 'g'), encodeURIComponent(String(v)));
  }
  const queryEntries = Object.entries(queryValues).filter(([, v]) => v !== undefined && v !== '');
  if (queryEntries.length > 0) {
    const sp = new URLSearchParams();
    for (const [k, v] of queryEntries) {
      sp.set(k, String(v));
    }
    resolved += (resolved.includes('?') ? '&' : '?') + sp.toString();
  }
  return resolved;
}

export function generateWithSchemaEngine(endpoints: ParsedEndpoint[]): TestCase[] {
  const cases: TestCase[] = [];
  let counter = 0;

  for (const ep of endpoints) {
    const pathParams = ep.parameters.filter((p) => p.in === 'path');
    const queryParams = ep.parameters.filter((p) => p.in === 'query');
    const bodyParams = ep.parameters.filter((p) => p.in === 'body');
    const hasBody = ['POST', 'PUT', 'PATCH'].includes(ep.method);

    const validPathValues: Record<string, string | number> = {};
    for (const p of pathParams) {
      validPathValues[p.name] =
        p.example !== undefined ? (p.example as string | number) : p.type === 'integer' ? 1 : 'sample';
    }

    const validQueryValues: Record<string, string | number | boolean> = {};
    for (const p of queryParams) {
      validQueryValues[p.name] =
        p.example !== undefined
          ? (p.example as string | number | boolean)
          : p.type === 'integer'
            ? p.minimum ?? 5
            : p.type === 'boolean'
              ? false
              : 'test';
    }

    const defaultHeaders: Record<string, string> = hasBody
      ? { 'Content-Type': 'application/json', Accept: 'application/json' }
      : { Accept: 'application/json' };

    // 1. HAPPY PATH
    const happyBodyObj = hasBody ? (ep.requestBodyExample ?? {}) : undefined;
    const inferredField =
      happyBodyObj && Object.keys(happyBodyObj).length > 0
        ? ep.pathTemplate.includes('login')
          ? 'accessToken'
          : Object.keys(happyBodyObj)[0]
        : pathParams.some((p) => p.name.toLowerCase() === 'id')
          ? 'id'
          : undefined;

    cases.push({
      id: makeId('tc', counter++),
      name: `${ep.method} ${ep.pathTemplate} — Valid request (Happy Path)`,
      endpointSummary: ep.summary,
      category: 'happy',
      rationale: `Sends valid ${hasBody ? 'schema-compliant JSON payload' : 'parameters'} and verifies documented 2xx status & JSON structure.`,
      method: ep.method,
      url: buildUrlWithParams(ep.url, validPathValues, validQueryValues),
      headers: { ...defaultHeaders },
      body: happyBodyObj ? JSON.stringify(happyBodyObj, null, 2) : undefined,
      expectedStatuses: ep.expectedStatuses,
      expectJsonField: inferredField,
      maxLatencyMs: 5000
    });

    // 2. BOUNDARY CASE
    if (queryParams.length > 0) {
      const boundaryQuery: Record<string, string | number | boolean> = { ...validQueryValues };
      for (const qp of queryParams) {
        if (qp.type === 'integer' || qp.type === 'number') {
          boundaryQuery[qp.name] = qp.minimum ?? 1;
        } else if (qp.type === 'string') {
          const targetLen = Math.min(qp.maxLength ?? 48, 60);
          boundaryQuery[qp.name] = 'a'.repeat(Math.max(1, targetLen));
        }
      }
      cases.push({
        id: makeId('tc', counter++),
        name: `${ep.method} ${ep.pathTemplate} — Query min/max length boundary`,
        endpointSummary: ep.summary,
        category: 'boundary',
        rationale: 'Tests upper string length and minimum numeric pagination bounds on query parameters.',
        method: ep.method,
        url: buildUrlWithParams(ep.url, validPathValues, boundaryQuery),
        headers: { ...defaultHeaders },
        expectedStatuses: [...ep.expectedStatuses, 400],
        maxLatencyMs: 5000
      });
    } else if (hasBody && happyBodyObj) {
      const boundaryBody: Record<string, unknown> = { ...happyBodyObj };
      for (const bp of bodyParams) {
        if (bp.type === 'string' && bp.name.toLowerCase() !== 'username' && bp.name.toLowerCase() !== 'password') {
          const maxLen = Math.min(bp.maxLength ?? 96, 120);
          const prefix = 'Boundary_Unicode_🚀_';
          boundaryBody[bp.name] = (prefix + 'X'.repeat(maxLen)).slice(0, maxLen);
        } else if (bp.type === 'integer' || bp.type === 'number') {
          boundaryBody[bp.name] = bp.minimum ?? 1;
        }
      }
      // For auth login boundary, test whitespace / long string boundary safely
      if (ep.pathTemplate.includes('login')) {
        boundaryBody.username = 'a'.repeat(128);
        boundaryBody.password = 'b'.repeat(128);
      }
      cases.push({
        id: makeId('tc', counter++),
        name: `${ep.method} ${ep.pathTemplate} — Max-length & Unicode boundary payload`,
        endpointSummary: ep.summary,
        category: 'boundary',
        rationale:
          'Stresses payload string length limits, minimum numeric boundaries, and UTF-8 handling without triggering a 500 server crash.',
        method: ep.method,
        url: buildUrlWithParams(ep.url, validPathValues, validQueryValues),
        headers: { ...defaultHeaders },
        body: JSON.stringify(boundaryBody, null, 2),
        expectedStatuses: ep.pathTemplate.includes('login') ? [400, 401, 422] : [...ep.expectedStatuses, 200, 400, 422],
        maxLatencyMs: 5000
      });
    } else if (pathParams.length > 0) {
      const minPathValues = { ...validPathValues };
      const firstParam = pathParams[0];
      minPathValues[firstParam.name] = firstParam.minimum ?? 1;
      cases.push({
        id: makeId('tc', counter++),
        name: `${ep.method} ${ep.pathTemplate} — Lower-bound resource identifier`,
        endpointSummary: ep.summary,
        category: 'boundary',
        rationale: `Checks exact lower-bound identifier (${firstParam.name}=${minPathValues[firstParam.name]}) handling.`,
        method: ep.method,
        url: buildUrlWithParams(ep.url, minPathValues, validQueryValues),
        headers: { ...defaultHeaders },
        expectedStatuses: [...ep.expectedStatuses, 404],
        maxLatencyMs: 5000
      });
    }

    // 3. NEGATIVE / SECURITY EDGE CASES
    if (pathParams.length > 0) {
      const missingPathValues = { ...validPathValues };
      missingPathValues[pathParams[0].name] = 99999;
      cases.push({
        id: makeId('tc', counter++),
        name: `${ep.method} ${ep.pathTemplate} — Non-existent resource ID (404 check)`,
        endpointSummary: ep.summary,
        category: 'negative',
        rationale: 'Requests an out-of-range resource ID (99999) to verify proper 404 Not Found error handling.',
        method: ep.method,
        url: buildUrlWithParams(ep.url, missingPathValues, validQueryValues),
        headers: { ...defaultHeaders },
        expectedStatuses: [404],
        maxLatencyMs: 5000
      });
    }

    if (hasBody) {
      const requiredBodyParams = bodyParams.filter((p) => p.required);
      const incompleteBody: Record<string, unknown> = {};
      if (happyBodyObj && requiredBodyParams.length > 1) {
        // Keep only first field, omit remaining required fields (e.g. omit password on login)
        const firstKey = requiredBodyParams[0].name;
        incompleteBody[firstKey] = happyBodyObj[firstKey];
      }
      const omittedNames =
        requiredBodyParams.length > 1
          ? requiredBodyParams
              .slice(1)
              .map((p) => p.name)
              .join(', ')
          : requiredBodyParams.map((p) => p.name).join(', ') || 'all fields';

      cases.push({
        id: makeId('tc', counter++),
        name: `${ep.method} ${ep.pathTemplate} — Missing required field (${omittedNames})`,
        endpointSummary: ep.summary,
        category: 'negative',
        rationale: `Omits required body field (${omittedNames}) to verify server enforces schema validation with 400/422 rather than silently accepting invalid input.`,
        method: ep.method,
        url: buildUrlWithParams(ep.url, validPathValues, validQueryValues),
        headers: { ...defaultHeaders },
        body: JSON.stringify(incompleteBody, null, 2),
        expectedStatuses: [400, 401, 422],
        maxLatencyMs: 5000
      });
    } else if (queryParams.length > 0) {
      const injectionQuery: Record<string, string | number | boolean> = { ...validQueryValues };
      injectionQuery[queryParams[0].name] = "' OR '1'='1' --";
      cases.push({
        id: makeId('tc', counter++),
        name: `${ep.method} ${ep.pathTemplate} — Malformed / SQLi query probe`,
        endpointSummary: ep.summary,
        category: 'negative',
        rationale:
          'Injects SQL meta-characters into query parameter to ensure input sanitization and confirm no 500 Internal Server Error occurs.',
        method: ep.method,
        url: buildUrlWithParams(ep.url, validPathValues, injectionQuery),
        headers: { ...defaultHeaders },
        expectedStatuses: [200, 400, 403, 422],
        maxLatencyMs: 5000
      });
    }
  }

  return cases;
}

const SYSTEM_PROMPT = `You are an expert API QA & Application Security Engineer.
Given an OpenAPI/Swagger specification or plain-text API endpoint description, generate a comprehensive, directly executable HTTP test suite.

Requirements:
1. For EVERY endpoint, generate at least:
   - 1 "happy" test case (valid parameters/body expecting documented 2xx status)
   - 1 "boundary" test case (min/max string lengths, pagination limits, Unicode/special chars, boundary numbers)
   - 1 "negative" test case (missing required fields expecting 400/422, non-existent ID 99999 expecting 404, wrong data types, or safe SQLi/XSS query probes ensuring no 500 server crash)
2. Every "url" MUST be a concrete, fully-qualified https:// or http:// URL with path placeholders (like {id}) replaced by concrete test values (e.g. 1 or 99999). Never leave "{id}" unreplaced in "url".
3. For POST/PUT/PATCH requests, provide "body" as a valid JSON string and include "Content-Type": "application/json" in "headers". For GET/DELETE, omit "body".
4. Return ONLY valid JSON matching this object structure:
{
  "testCases": [
    {
      "name": "string",
      "endpointSummary": "string",
      "category": "happy" | "boundary" | "negative",
      "rationale": "string",
      "method": "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
      "url": "https://...",
      "headers": { "Accept": "application/json" },
      "body": "optional JSON string",
      "expectedStatuses": [200],
      "expectJsonField": "optional top-level JSON field name",
      "maxLatencyMs": 5000
    }
  ]
}`;

function sanitizeLlmCases(rawList: unknown[]): TestCase[] {
  const validMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
  const validCategories = new Set(['happy', 'boundary', 'negative']);

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const methodRaw = String(item.method ?? 'GET').toUpperCase();
      const method: HttpMethod = validMethods.has(methodRaw) ? (methodRaw as HttpMethod) : 'GET';
      const catRaw = String(item.category ?? 'happy').toLowerCase();
      const category: TestCategory = validCategories.has(catRaw) ? (catRaw as TestCategory) : 'happy';

      const headers: Record<string, string> = { Accept: 'application/json' };
      if (item.headers && typeof item.headers === 'object') {
        for (const [k, v] of Object.entries(item.headers as Record<string, unknown>)) {
          if (typeof v === 'string') headers[k] = v;
        }
      }
      let bodyStr: string | undefined;
      if (item.body !== undefined && item.body !== null && ['POST', 'PUT', 'PATCH'].includes(method)) {
        bodyStr = typeof item.body === 'string' ? item.body : JSON.stringify(item.body, null, 2);
        if (!headers['Content-Type'] && !headers['content-type']) {
          headers['Content-Type'] = 'application/json';
        }
      }

      const statuses = Array.isArray(item.expectedStatuses)
        ? item.expectedStatuses.map((n) => Number(n)).filter((n) => !Number.isNaN(n) && n >= 100 && n < 600)
        : [200];

      return {
        id: makeId('ai', idx),
        name: String(item.name ?? `${method} Test Case #${idx + 1}`),
        endpointSummary: String(item.endpointSummary ?? method),
        category,
        rationale: String(item.rationale ?? 'AI-generated API verification case.'),
        method,
        url: String(item.url ?? '').trim(),
        headers,
        body: bodyStr,
        expectedStatuses: statuses.length > 0 ? statuses : [200],
        expectJsonField:
          typeof item.expectJsonField === 'string' && item.expectJsonField.trim()
            ? item.expectJsonField.trim()
            : undefined,
        maxLatencyMs: typeof item.maxLatencyMs === 'number' ? item.maxLatencyMs : 5000
      };
    })
    .filter((tc) => /^https?:\/\//i.test(tc.url));
}

async function generateWithGemini(specText: string, apiKey: string, model: string): Promise<TestCase[]> {
  const targetModel = model.trim() || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [{ text: `Generate executable API test cases for this specification:\n\n${specText}` }]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error('Gemini API returned an empty candidate response.');
  }

  const parsed = JSON.parse(rawJson) as { testCases?: unknown[] } | unknown[];
  const list = Array.isArray(parsed) ? parsed : (parsed.testCases ?? []);
  const cases = sanitizeLlmCases(list);
  if (cases.length === 0) {
    throw new Error('Gemini response did not contain any valid HTTP test URLs.');
  }
  return cases;
}

async function generateWithDeepSeek(specText: string, apiKey: string, model: string): Promise<TestCase[]> {
  const targetModel = model.trim() || 'deepseek-chat';
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`
    },
    body: JSON.stringify({
      model: targetModel,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Generate executable API test cases for this specification:\n\n${specText}` }
      ]
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`DeepSeek API HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawJson = data.choices?.[0]?.message?.content;
  if (!rawJson) {
    throw new Error('DeepSeek API returned an empty response.');
  }

  const parsed = JSON.parse(rawJson) as { testCases?: unknown[] } | unknown[];
  const list = Array.isArray(parsed) ? parsed : (parsed.testCases ?? []);
  const cases = sanitizeLlmCases(list);
  if (cases.length === 0) {
    throw new Error('DeepSeek response did not contain any valid HTTP test URLs.');
  }
  return cases;
}

export async function generateTestSuite(
  specText: string,
  mode: InputMode,
  aiConfig: AiConfig
): Promise<{ endpoints: ParsedEndpoint[]; cases: TestCase[]; engineLabel: string }> {
  const endpoints = mode === 'openapi' ? parseOpenApiSpec(specText) : parseNaturalSpec(specText);

  if (aiConfig.provider === 'gemini') {
    if (!aiConfig.geminiKey.trim()) {
      throw new Error('Please enter your Gemini API Key in AI Engine Settings, or switch to Built-in Schema Fuzzing Engine.');
    }
    const cases = await generateWithGemini(specText, aiConfig.geminiKey, aiConfig.geminiModel);
    return {
      endpoints,
      cases,
      engineLabel: `Google Gemini (${aiConfig.geminiModel || 'gemini-2.5-flash'})`
    };
  }

  if (aiConfig.provider === 'deepseek') {
    if (!aiConfig.deepseekKey.trim()) {
      throw new Error('Please enter your DeepSeek API Key in AI Engine Settings, or switch to Built-in Schema Fuzzing Engine.');
    }
    const cases = await generateWithDeepSeek(specText, aiConfig.deepseekKey, aiConfig.deepseekModel);
    return {
      endpoints,
      cases,
      engineLabel: `DeepSeek (${aiConfig.deepseekModel || 'deepseek-chat'})`
    };
  }

  const cases = generateWithSchemaEngine(endpoints);
  return {
    endpoints,
    cases,
    engineLabel: 'OpenAPI Schema & Fuzzing Engine (Instant Zero-Key)'
  };
}
