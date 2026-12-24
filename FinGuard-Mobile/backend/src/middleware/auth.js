import jwt from 'jsonwebtoken';

const TOKEN_EXPIRY = '7d';

export function createToken(user) {
  return jwt.sign({ sub: String(user.id) }, process.env.JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

export function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return res.status(401).json({ error: 'Please log in to continue' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: Number(payload.sub) };
  } catch {
    return res.status(401).json({ error: 'Your session has ended. Please log in again' });
  }
  next();
}
