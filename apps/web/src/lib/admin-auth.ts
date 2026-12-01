import { headers } from 'next/headers';

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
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
    return safeEqual(username, expectedUser) && safeEqual(password, expectedToken);
  } catch {
    return false;
  }
}

export async function assertAdmin(): Promise<void> {
  const requestHeaders = await headers();
  if (!hasValidAdminAuthorization(requestHeaders.get('authorization'))) {
    throw new Error('Unauthorized admin action');
  }
}
