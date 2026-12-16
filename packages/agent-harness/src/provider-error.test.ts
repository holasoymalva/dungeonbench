import { describe, expect, it } from 'vitest';
import { sanitizeProviderFailure } from './provider-error.js';

const secret = 'CREDIT_BALANCE_SECRET sk-ant-secret';

describe('sanitizeProviderFailure', () => {
  it('keeps an allowlisted Anthropic error type and drops the message', () => {
    const failure = sanitizeProviderFailure({
      status: 400,
      body: {
        type: 'error',
        error: { type: 'billing_error', message: secret },
      },
    });
    expect(failure).toEqual({ status: 400, code: 'billing_error' });
    expect(JSON.stringify(failure)).not.toContain('SECRET');
  });

  it('classifies Google payment failures without the response text', () => {
    const failure = sanitizeProviderFailure({
      status: 402,
      responseBody: JSON.stringify({
        error: {
          code: 402,
          status: 'FAILED_PRECONDITION',
          message: secret,
        },
      }),
    });
    expect(failure).toEqual({ status: 402, code: 'FAILED_PRECONDITION' });
    expect(JSON.stringify(failure)).not.toContain('SECRET');
  });

  it('uses the HTTP category when the provider body has no allowlisted code', () => {
    expect(
      sanitizeProviderFailure({
        status: 402,
        body: { error: { message: secret, status: 'please upgrade now' } },
      }),
    ).toEqual({ status: 402, code: 'billing' });
  });

  it('ignores oversized or non-JSON bodies', () => {
    expect(
      sanitizeProviderFailure({
        status: 400,
        responseBody: secret.repeat(2000),
      }),
    ).toEqual({ status: 400, code: 'invalid_request' });
    expect(
      sanitizeProviderFailure({ status: 404, responseBody: secret }),
    ).toEqual({
      status: 404,
      code: 'not_found',
    });
  });
});
