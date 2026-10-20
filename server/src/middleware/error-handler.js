import { ZodError } from 'zod';

export function errorHandler(error, _req, res, _next) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Invalid input',
      details: error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
    });
  }
  if (error.type === 'entity.parse.failed') return res.status(400).json({ success: false, error: 'Invalid JSON' });
  if (error.status && error.status < 500) return res.status(error.status).json({ success: false, error: error.message });
  console.error('Request failed:', error.message);
  return res.status(500).json({ success: false, error: 'Internal server error' });
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
