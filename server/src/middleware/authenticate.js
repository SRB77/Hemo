import jwt from 'jsonwebtoken';

export function createAuthenticate(secret) {
  return (req, res, next) => {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
    try {
      if (!match) throw new Error('Missing token');
      const payload = jwt.verify(match[1], secret, { algorithms: ['HS256'] });
      if (typeof payload.sub !== 'string') throw new Error('Invalid subject');
      req.userId = payload.sub;
      return next();
    } catch {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
  };
}
