import { load as loadYaml } from 'js-yaml';
import type { HttpMethod, ParsedEndpoint, ParsedParameter } from '../types';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

function resolveRef(root: Record<string, unknown>, node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object') return {};
  const obj = node as Record<string, unknown>;
  if (typeof obj.$ref === 'string' && obj.$ref.startsWith('#/')) {
    const parts = obj.$ref.slice(2).split('/');
    let cur: unknown = root;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[part];
      } else {
        return obj;
      }
    }
    return (cur as Record<string, unknown>) ?? obj;
  }
  return obj;
}

function buildExampleFromSchema(
  root: Record<string, unknown>,
  rawSchema: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!rawSchema) return undefined;
  const schema = resolveRef(root, rawSchema);
  if (schema.example && typeof schema.example === 'object') {
    return schema.example as Record<string, unknown>;
  }
  const properties = (schema.properties as Record<string, unknown>) ?? {};
  const result: Record<string, unknown> = {};
  for (const [key, propRaw] of Object.entries(properties)) {
    const prop = resolveRef(root, propRaw);
    if (prop.example !== undefined) {
      result[key] = prop.example;
    } else if (prop.default !== undefined) {
      result[key] = prop.default;
    } else if (Array.isArray(prop.enum) && prop.enum.length > 0) {
      result[key] = prop.enum[0];
    } else if (prop.type === 'integer' || prop.type === 'number') {
      result[key] = typeof prop.minimum === 'number' ? prop.minimum : 1;
    } else if (prop.type === 'boolean') {
      result[key] = true;
    } else {
      result[key] = `sample_${key}`;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function parseOpenApiSpec(rawText: string): ParsedEndpoint[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Specification input is empty.');
  }

  let doc: unknown;
  try {
    doc = trimmed.startsWith('{') ? JSON.parse(trimmed) : loadYaml(trimmed);
  } catch (err) {
    throw new Error(`Invalid JSON/YAML syntax: ${(err as Error).message}`);
  }

  if (!doc || typeof doc !== 'object') {
    throw new Error('Parsed specification is not an OpenAPI/Swagger object.');
  }

  const root = doc as Record<string, unknown>;
  const paths = root.paths as Record<string, unknown> | undefined;
  if (!paths || typeof paths !== 'object') {
    throw new Error('No "paths" object found. Switch to Plain-Text Spec mode if pasting free-form notes.');
  }

  // Determine base URL (OpenAPI 3 servers[] or Swagger 2 host+basePath)
  let baseUrl = 'https://jsonplaceholder.typicode.com';
  if (Array.isArray(root.servers) && root.servers.length > 0) {
    const firstServer = root.servers[0] as Record<string, unknown>;
    if (typeof firstServer?.url === 'string' && firstServer.url.trim()) {
      baseUrl = firstServer.url.trim().replace(/\/+$/, '');
    }
  } else if (typeof root.host === 'string') {
    const schemes = Array.isArray(root.schemes) && root.schemes.length > 0 ? String(root.schemes[0]) : 'https';
    const basePath = typeof root.basePath === 'string' ? root.basePath.replace(/\/+$/, '') : '';
    baseUrl = `${schemes}://${root.host}${basePath}`;
  }

  const endpoints: ParsedEndpoint[] = [];

  for (const [pathKey, pathItemRaw] of Object.entries(paths)) {
    if (!pathItemRaw || typeof pathItemRaw !== 'object') continue;
    const pathItem = pathItemRaw as Record<string, unknown>;
    const pathLevelParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];

    for (const methodLower of ['get', 'post', 'put', 'patch', 'delete']) {
      const opRaw = pathItem[methodLower];
      if (!opRaw || typeof opRaw !== 'object') continue;
      const op = opRaw as Record<string, unknown>;
      const method = methodLower.toUpperCase() as HttpMethod;

      const parameters: ParsedParameter[] = [];
      const combinedParams = [...pathLevelParams, ...(Array.isArray(op.parameters) ? op.parameters : [])];

      let requestBodySchema: Record<string, unknown> | undefined;
      let requestBodyExample: Record<string, unknown> | undefined;

      for (const pRaw of combinedParams) {
        const p = resolveRef(root, pRaw);
        if (p.in === 'body' && p.schema) {
          // Swagger 2.0 body parameter
          requestBodySchema = resolveRef(root, p.schema);
          requestBodyExample = buildExampleFromSchema(root, requestBodySchema);
          continue;
        }
        const schema = resolveRef(root, p.schema ?? p);
        parameters.push({
          name: String(p.name ?? 'param'),
          in: (p.in as ParsedParameter['in']) ?? 'query',
          type: String(schema.type ?? 'string'),
          required: Boolean(p.required || p.in === 'path'),
          description: typeof p.description === 'string' ? p.description : undefined,
          example: p.example ?? schema.example ?? schema.default,
          enumValues: Array.isArray(schema.enum) ? schema.enum : undefined,
          minLength: typeof schema.minLength === 'number' ? schema.minLength : undefined,
          maxLength: typeof schema.maxLength === 'number' ? schema.maxLength : undefined,
          minimum: typeof schema.minimum === 'number' ? schema.minimum : undefined,
          maximum: typeof schema.maximum === 'number' ? schema.maximum : undefined
        });
      }

      // OpenAPI 3.0 requestBody
      if (op.requestBody && typeof op.requestBody === 'object') {
        const rb = resolveRef(root, op.requestBody);
        const content = (rb.content as Record<string, unknown>) ?? {};
        const jsonMedia =
          (content['application/json'] as Record<string, unknown>) ??
          (Object.values(content)[0] as Record<string, unknown> | undefined);
        if (jsonMedia?.schema) {
          requestBodySchema = resolveRef(root, jsonMedia.schema);
          requestBodyExample =
            (jsonMedia.example as Record<string, unknown> | undefined) ??
            buildExampleFromSchema(root, requestBodySchema);

          const requiredList = Array.isArray(requestBodySchema.required)
            ? (requestBodySchema.required as string[])
            : [];
          const props = (requestBodySchema.properties as Record<string, unknown>) ?? {};
          for (const [propName, propRaw] of Object.entries(props)) {
            const prop = resolveRef(root, propRaw);
            parameters.push({
              name: propName,
              in: 'body',
              type: String(prop.type ?? 'string'),
              required: requiredList.includes(propName),
              example: prop.example ?? prop.default,
              enumValues: Array.isArray(prop.enum) ? prop.enum : undefined,
              minLength: typeof prop.minLength === 'number' ? prop.minLength : undefined,
              maxLength: typeof prop.maxLength === 'number' ? prop.maxLength : undefined,
              minimum: typeof prop.minimum === 'number' ? prop.minimum : undefined,
              maximum: typeof prop.maximum === 'number' ? prop.maximum : undefined
            });
          }
        }
      }

      const responses = (op.responses as Record<string, unknown>) ?? {};
      const expectedStatuses = Object.keys(responses)
        .map((code) => Number(code))
        .filter((n) => !Number.isNaN(n) && n >= 200 && n < 300);

      if (expectedStatuses.length === 0) {
        expectedStatuses.push(method === 'POST' ? 201 : 200);
      }

      const normalizedPath = pathKey.startsWith('/') ? pathKey : `/${pathKey}`;
      endpoints.push({
        id: `${method}-${normalizedPath}`,
        method,
        url: `${baseUrl}${normalizedPath}`,
        pathTemplate: normalizedPath,
        summary: String(op.summary ?? op.operationId ?? `${method} ${normalizedPath}`),
        parameters,
        requestBodySchema,
        requestBodyExample,
        expectedStatuses
      });
    }
  }

  if (endpoints.length === 0) {
    throw new Error('No HTTP operations (GET/POST/PUT/PATCH/DELETE) found under "paths".');
  }

  return endpoints;
}

export function parseNaturalSpec(rawText: string): ParsedEndpoint[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Endpoint description is empty.');
  }

  const lines = trimmed.split('\n');
  const endpoints: ParsedEndpoint[] = [];

  // Match lines containing METHOD + URL (e.g. "1. GET https://api.example.com/users/{id}")
  const methodUrlRegex = /\b(GET|POST|PUT|PATCH|DELETE)\s+(https?:\/\/[^\s)]+)/i;

  let currentBlock: {
    method: HttpMethod;
    rawUrl: string;
    contextLines: string[];
  } | null = null;

  const blocks: Array<{ method: HttpMethod; rawUrl: string; contextLines: string[] }> = [];

  for (const line of lines) {
    const match = line.match(methodUrlRegex);
    if (match) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = {
        method: match[1].toUpperCase() as HttpMethod,
        rawUrl: match[2].trim(),
        contextLines: [line]
      };
    } else if (currentBlock) {
      currentBlock.contextLines.push(line);
    }
  }
  if (currentBlock) blocks.push(currentBlock);

  // Fallback if user pasted just a URL without explicit method
  if (blocks.length === 0) {
    const urlOnly = trimmed.match(/https?:\/\/[^\s)]+/);
    if (urlOnly) {
      const guessedMethod = HTTP_METHODS.find((m) => new RegExp(`\\b${m}\\b`, 'i').test(trimmed)) ?? 'GET';
      blocks.push({
        method: guessedMethod,
        rawUrl: urlOnly[0],
        contextLines: lines
      });
    }
  }

  if (blocks.length === 0) {
    throw new Error('Could not detect an HTTP endpoint URL (e.g. "GET https://api.example.com/items").');
  }

  blocks.forEach((block, idx) => {
    const blockText = block.contextLines.join('\n');
    const [urlWithoutQuery, queryString] = block.rawUrl.split('?');
    const parameters: ParsedParameter[] = [];

    // Extract {param} or :param from path
    const pathMatches = [...urlWithoutQuery.matchAll(/\{([^}]+)\}|:([a-zA-Z_][a-zA-Z0-9_]*)/g)];
    for (const m of pathMatches) {
      const paramName = m[1] ?? m[2];
      const exampleMatch = blockText.match(new RegExp(`example\\s+${paramName}\\s*[:=]\\s*([\\w-]+)`, 'i'));
      parameters.push({
        name: paramName,
        in: 'path',
        type: /id/i.test(paramName) ? 'integer' : 'string',
        required: true,
        example: exampleMatch ? exampleMatch[1] : /id/i.test(paramName) ? 1 : 'sample'
      });
    }

    // Extract query parameters if present in URL
    if (queryString) {
      const sp = new URLSearchParams(queryString);
      sp.forEach((val, key) => {
        const isNum = /^\d+$/.test(val);
        const isBool = val === 'true' || val === 'false';
        parameters.push({
          name: key,
          in: 'query',
          type: isNum ? 'integer' : isBool ? 'boolean' : 'string',
          required: false,
          example: isNum ? Number(val) : isBool ? val === 'true' : val
        });
      });
    }

    // Extract inline JSON body object if present in description
    let requestBodyExample: Record<string, unknown> | undefined;
    const jsonMatch = blockText.match(/\{[\s\S]*?\}/g);
    if (jsonMatch) {
      for (const candidate of jsonMatch) {
        if (candidate.includes(':')) {
          try {
            const parsedObj = JSON.parse(candidate) as Record<string, unknown>;
            requestBodyExample = parsedObj;
            for (const [k, v] of Object.entries(parsedObj)) {
              parameters.push({
                name: k,
                in: 'body',
                type: typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string',
                required: true,
                example: v
              });
            }
            break;
          } catch {
            // ignore non-JSON curly braces like {id}
          }
        }
      }
    }

    // Extract summary & expected status codes
    const summaryMatch = blockText.match(/summary\s*:\s*(.+)/i);
    const statusMatches = [...blockText.matchAll(/\b(200|201|202|204)\b/g)].map((m) => Number(m[1]));
    const expectedStatuses =
      statusMatches.length > 0 ? Array.from(new Set(statusMatches)) : [block.method === 'POST' ? 201 : 200];

    let parsedPath = '/';
    try {
      const normalizedForUrl = urlWithoutQuery.replace(/\{([^}]+)\}/g, '__$1__');
      parsedPath = new URL(normalizedForUrl).pathname.replace(/__([^_]+)__/g, '{$1}');
    } catch {
      parsedPath = urlWithoutQuery;
    }

    endpoints.push({
      id: `${block.method}-${idx}-${parsedPath}`,
      method: block.method,
      url: urlWithoutQuery,
      pathTemplate: parsedPath,
      summary: summaryMatch ? summaryMatch[1].trim() : `${block.method} ${parsedPath}`,
      parameters,
      requestBodyExample,
      expectedStatuses
    });
  });

  return endpoints;
}
