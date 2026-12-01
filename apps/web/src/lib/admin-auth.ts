import { headers } from 'next/headers';

/**
 * Constant-time string comparison that avoids leaking secret length via early return.
 */
function safeEqual(left: string, right: string): boolean {
  const maxLength = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < maxLength; index++) {
    const leftCode = index < left.length ? left.charCodeAt(index) : 0;
    const rightCode = index < right.length ? right.charCodeAt(index) : 0;
    difference |= leftCode ^ rightCode;
  }
  return difference === 0;
}

/**
 * HTTP Basic auth for /admin.
 * Both username (ADMIN_DASHBOARD_USER) and password (ADMIN_DASHBOARD_TOKEN) must match.
 * Do not use a guessable username like "admin".
 */
export function hasValidAdminAuthorization(
  authorization: string | null,
  expectedUser = process.env.ADMIN_DASHBOARD_USER,
  expectedToken = process.env.ADMIN_DASHBOARD_TOKEN,
): boolean {
  if (!authorization?.startsWith('Basic ') || !expectedUser || !expectedToken) {
    return false;
  }
  // Reject the common default so misconfigured env cannot silently allow "admin".
  if (expectedUser.toLowerCase() === 'admin') {
    return false;
  }

  try {
    const credentials = atob(authorization.slice(6));
    const separator = credentials.indexOf(':');
    if (separator < 0) return false;
    const username = credentials.slice(0, separator);
    const password = credentials.slice(separator + 1);
    // Evaluate both comparisons unconditionally to avoid username-enumeration timing leaks.
    const userOk = safeEqual(username, expectedUser);
    const passOk = safeEqual(password, expectedToken);
    return userOk && passOk;
  } catch {
    return false;
  }
}

export async function assertAdmin(): Promise<void> {
  const headerList = await headers();
  if (!hasValidAdminAuthorization(headerList.get('authorization'))) {
    throw new Error('Unauthorized');
  }
}
