import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
    assert.equal(
      hasValidAdminAuthorization(basic('vpskops', 'secret-token'), 'vpskops', 'secret-token'),
      true,
    );
  });

  it('rejects wrong username even with correct token', () => {
    assert.equal(
      hasValidAdminAuthorization(basic('admin', 'secret-token'), 'vpskops', 'secret-token'),
      false,
    );
  });

  it('rejects configured username "admin"', () => {
    assert.equal(
      hasValidAdminAuthorization(basic('admin', 'secret-token'), 'admin', 'secret-token'),
      false,
    );
  });

  it('rejects wrong token', () => {
    assert.equal(
      hasValidAdminAuthorization(basic('vpskops', 'nope'), 'vpskops', 'secret-token'),
      false,
    );
  });
});
