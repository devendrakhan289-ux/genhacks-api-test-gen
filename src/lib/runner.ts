import type { AssertionCheck, TestCase, TestRunResult } from '../types';

export async function executeTestCase(tc: TestCase): Promise<TestRunResult> {
  const controller = new AbortController();
  const timeoutMs = Math.max(tc.maxLatencyMs ?? 5000, 10000);
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const start = performance.now();

  try {
    const fetchInit: RequestInit = {
      method: tc.method,
      headers: tc.headers,
      signal: controller.signal
    };

    if (tc.body !== undefined && ['POST', 'PUT', 'PATCH'].includes(tc.method)) {
      fetchInit.body = tc.body;
    }

    const res = await fetch(tc.url, fetchInit);
    const latencyMs = Math.round(performance.now() - start);
    window.clearTimeout(timer);

    const rawText = await res.text();
    let formattedBody = rawText;
    let parsedJson: unknown = undefined;
    let isJson = false;

    if (rawText.trim()) {
      try {
        parsedJson = JSON.parse(rawText);
        formattedBody = JSON.stringify(parsedJson, null, 2);
        isJson = true;
      } catch {
        formattedBody = rawText;
      }
    }

    const responseHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const assertions: AssertionCheck[] = [];

    // 1. Expected HTTP Status Check
    const statusMatched = tc.expectedStatuses.includes(res.status);
    assertions.push({
      label: `HTTP status in [${tc.expectedStatuses.join(', ')}]`,
      passed: statusMatched,
      detail: statusMatched
        ? `Received expected status ${res.status} ${res.statusText}`
        : `Expected [${tc.expectedStatuses.join(', ')}], but server returned ${res.status} ${res.statusText}`
    });

    // 2. Server Stability (No 5xx Internal Crash)
    const no5xx = res.status < 500;
    assertions.push({
      label: 'No 5xx server crash',
      passed: no5xx,
      detail: no5xx ? `Server responded cleanly (${res.status})` : `Server crashed with ${res.status}`
    });

    // 3. Latency SLA Check
    const maxLat = tc.maxLatencyMs ?? 5000;
    const latencyOk = latencyMs <= maxLat;
    assertions.push({
      label: `Response time <= ${maxLat} ms`,
      passed: latencyOk,
      detail: `${latencyMs} ms`
    });

    // 4. Optional JSON Schema Key Check (only evaluated when expecting & receiving 2xx)
    if (tc.expectJsonField && res.status >= 200 && res.status < 300) {
      let hasField = false;
      if (isJson && parsedJson && typeof parsedJson === 'object') {
        if (Array.isArray(parsedJson)) {
          hasField =
            parsedJson.length === 0 ||
            Boolean(parsedJson[0] && typeof parsedJson[0] === 'object' && tc.expectJsonField in parsedJson[0]);
        } else {
          hasField = tc.expectJsonField in (parsedJson as Record<string, unknown>);
        }
      }
      assertions.push({
        label: `JSON contains field "${tc.expectJsonField}"`,
        passed: hasField,
        detail: hasField
          ? `Verified key "${tc.expectJsonField}" in JSON payload`
          : `Missing expected JSON key "${tc.expectJsonField}"`
      });
    }

    const allPassed = assertions.every((a) => a.passed);

    return {
      testId: tc.id,
      status: allPassed ? 'passed' : 'failed',
      httpStatus: res.status,
      statusText: res.statusText,
      latencyMs,
      responseBody: formattedBody.slice(0, 8000),
      responseHeaders,
      assertions,
      executedAt: new Date().toISOString()
    };
  } catch (err) {
    window.clearTimeout(timer);
    const latencyMs = Math.round(performance.now() - start);
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    const message = isAbort
      ? `Request timed out after ${timeoutMs} ms.`
      : `Network or CORS error: ${(err as Error).message}. Tip: If the target server blocks browser CORS, export the runnable Node.js / Pytest / cURL suite to execute outside the browser.`;

    return {
      testId: tc.id,
      status: 'error',
      latencyMs,
      errorMessage: message,
      assertions: [
        {
          label: 'HTTP network reachability & CORS',
          passed: false,
          detail: message
        }
      ],
      executedAt: new Date().toISOString()
    };
  }
}
