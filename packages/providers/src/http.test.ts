import { afterEach, describe, expect, it } from 'vitest';
import {
  parseProxyForPlaywright,
  redactProxyUrl,
  resolveProviderProxyUrl,
} from './http.js';

const ENV_KEYS = [
  'HOSTDARE_PROXY_URL',
  'AKKOCLOUD_PROXY_URL',
  'JUHOST_PROXY_URL',
  'ALPHAVPS_PROXY_URL',
  'KUROIT_PROXY_URL',
  'HARUKA_PROXY_URL',
  'YINNET_PROXY_URL',
  'PROVIDER_PROXY_URL',
] as const;

const ORIGINAL_ENV = new Map<string, string | undefined>(
  ENV_KEYS.map((key) => [key, process.env[key]]),
);

afterEach(() => {
  for (const key of ENV_KEYS) {
    const original = ORIGINAL_ENV.get(key);
    if (original === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = original;
    }
  }
});

describe('provider HTTP proxy helpers', () => {
  it('resolves provider-specific proxy env vars before PROVIDER_PROXY_URL', () => {
    process.env.PROVIDER_PROXY_URL = 'http://shared-proxy.example:8080';
    process.env.HOSTDARE_PROXY_URL = 'http://hostdare-proxy.example:8081';
    process.env.AKKOCLOUD_PROXY_URL = 'http://akkocloud-proxy.example:8082';
    process.env.JUHOST_PROXY_URL = 'http://juhost-proxy.example:8083';
    process.env.HARUKA_PROXY_URL = 'http://haruka-proxy.example:8084';

    expect(resolveProviderProxyUrl('HostDare')).toBe('http://hostdare-proxy.example:8081');
    expect(resolveProviderProxyUrl('AkkoCloud')).toBe('http://akkocloud-proxy.example:8082');
    expect(resolveProviderProxyUrl('Juhost')).toBe('http://juhost-proxy.example:8083');
    expect(resolveProviderProxyUrl('Haruka Network')).toBe('http://haruka-proxy.example:8084');
    expect(resolveProviderProxyUrl('Yinnet')).toBe('http://shared-proxy.example:8080');
  });

  it('returns undefined when no matching or shared proxy env is configured', () => {
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }

    expect(resolveProviderProxyUrl('HostDare')).toBeUndefined();
    expect(resolveProviderProxyUrl('UnknownProvider')).toBeUndefined();
  });

  it('redacts credentials in proxy URLs and parses Playwright proxy options', () => {
    const raw = 'http://alice:s3cr%40t@proxy.example:8080';
    expect(redactProxyUrl(raw)).toBe('http://***:***@proxy.example:8080/');
    expect(redactProxyUrl('not-a-url')).toBe('[invalid-proxy-url]');

    expect(parseProxyForPlaywright(raw)).toEqual({
      server: 'http://proxy.example:8080',
      username: 'alice',
      password: 's3cr@t',
    });
  });
});
