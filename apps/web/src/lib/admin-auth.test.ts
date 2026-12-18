import { afterEach, describe, expect, it } from 'vitest';
import { hasValidAdminAuthorization } from './admin-auth';

function basic(user: string, pass: string): string {
  return `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
}

describe('hasValidAdminAuthorization', () => {
  afterEach(() => {
    delete process.env.ADMIN_DASHBOARD_USER;
    delete process.env.ADMIN_DASHBOARD_TOKEN;
  });

  it('accepts matching username and token', () => {
    expect(
      hasValidAdminAuthorization(basic('vpskops', 'secret-token'), 'vpskops', 'secret-token'),
    ).toBe(true);
  });

  it('rejects wrong username even with correct token', () => {
    expect(
      hasValidAdminAuthorization(basic('admin', 'secret-token'), 'vpskops', 'secret-token'),
    ).toBe(false);
  });

  it('rejects configured username "admin"', () => {
    expect(
      hasValidAdminAuthorization(basic('admin', 'secret-token'), 'admin', 'secret-token'),
    ).toBe(false);
  });

  it('rejects wrong token', () => {
    expect(
      hasValidAdminAuthorization(basic('vpskops', 'nope'), 'vpskops', 'secret-token'),
    ).toBe(false);
  });
});
