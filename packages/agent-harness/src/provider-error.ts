const providerCodes = new Set([
  'invalid_request_error',
  'authentication_error',
  'permission_error',
  'not_found_error',
  'request_too_large',
  'rate_limit_error',
  'billing_error',
  'api_error',
  'overloaded_error',
  'INVALID_ARGUMENT',
  'FAILED_PRECONDITION',
  'OUT_OF_RANGE',
  'UNAUTHENTICATED',
  'PERMISSION_DENIED',
  'NOT_FOUND',
  'RESOURCE_EXHAUSTED',
  'UNAVAILABLE',
  'INTERNAL',
  'DEADLINE_EXCEEDED',
]);

const statusCodes: Record<number, string> = {
  400: 'invalid_request',
  401: 'authentication',
  402: 'billing',
  403: 'permission',
  404: 'not_found',
  408: 'timeout',
  413: 'request_too_large',
  429: 'rate_limit',
  500: 'provider_unavailable',
  502: 'provider_unavailable',
  503: 'provider_unavailable',
  504: 'provider_unavailable',
  529: 'overloaded',
};

export interface SanitizedProviderFailure {
  status?: number;
  code?: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : undefined;
}

function allowlisted(value: unknown): string | undefined {
  return typeof value === 'string' && providerCodes.has(value)
    ? value
    : undefined;
}

function readCode(body: unknown): string | undefined {
  const root = record(body);
  const nested = record(root?.error);
  return (
    allowlisted(root?.type) ??
    allowlisted(root?.status) ??
    allowlisted(nested?.type) ??
    allowlisted(nested?.status)
  );
}

function httpStatus(value: number | undefined): number | undefined {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 100 &&
    value <= 599
    ? value
    : undefined;
}

export function parseLimitedJson(value: string | undefined): unknown {
  if (!value || value.length > 8192) return undefined;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

export function sanitizeProviderFailure(input: {
  status?: number;
  body?: unknown;
  responseBody?: string;
}): SanitizedProviderFailure {
  const status = httpStatus(input.status);
  const code =
    readCode(input.body) ??
    readCode(parseLimitedJson(input.responseBody)) ??
    (status === undefined ? undefined : statusCodes[status]);
  const failure: SanitizedProviderFailure = {};
  if (status !== undefined) failure.status = status;
  if (code !== undefined) failure.code = code;
  return failure;
}
