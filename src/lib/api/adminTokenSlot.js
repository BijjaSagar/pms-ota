// A one-function slot for the Super Admin access token, so site-wide code (activity tracking)
// can read it WITHOUT importing the admin client. The admin bundle is downloaded only on /admin
// pages; it fills this slot when it loads (adminClient.js). Guests never download admin code.
let readToken = null;

/** Called once by adminClient.js when the admin bundle loads. */
export function provideAdminToken(getter) {
  readToken = typeof getter === 'function' ? getter : null;
}

/** The current admin access token, or null (always null before the admin bundle has loaded). */
export function readAdminToken() {
  try {
    return readToken ? readToken() : null;
  } catch {
    return null;
  }
}
