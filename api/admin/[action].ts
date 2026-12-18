import { handleAdminAction } from '../../server/adminAuthHandler.js';

interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  const rawAction = req.query?.action;
  const action = Array.isArray(rawAction) ? rawAction[0] || '' : rawAction || '';
  const method = (req.method || 'GET').toUpperCase();

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined) ||
    req.socket?.remoteAddress ||
    'unknown';

  const authRaw = req.headers['authorization'];
  const authHeader = Array.isArray(authRaw) ? authRaw[0] : authRaw;

  const result = await handleAdminAction({
    action,
    method,
    body: req.body,
    authHeader,
    clientIp,
  });

  res.status(result.statusCode).json(result.body);
}
