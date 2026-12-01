import { createClearAuthCookieHeader, verifyJwt, extractAuthToken } from './jwt.js';
import { redisSet } from './redis.js';

export default async function handler(req, res) {
  try {
    const token = extractAuthToken(req);

    if (token) {
      const decoded = verifyJwt(token);
      if (decoded.valid && decoded.payload?.jti && decoded.payload?.exp) {
        const remainingSeconds = Math.max(1, decoded.payload.exp - Math.floor(Date.now() / 1000));
        await redisSet(`session:blacklist:${decoded.payload.jti}`, 'revoked', remainingSeconds).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('[Logout] Redis blacklist notice:', err.message);
  }

  // Clear the HTTP-only cookie
  res.setHeader('Set-Cookie', createClearAuthCookieHeader());
  return res.status(200).json({ success: true, message: 'Logged out successfully' });
}
