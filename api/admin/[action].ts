import { handleAdminAction } from '../../server/adminAuthHandler.js';

interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string; encrypted?: boolean };
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  const raw = headers[key] ?? headers[key.toLowerCase()];
  return Array.isArray(raw) ? raw[0] : raw;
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

  const forwarded = getHeader(req.headers, 'x-forwarded-for');
  const clientIp =
    (forwarded ? forwarded.split(',')[0]?.trim() : undefined) ||
    req.socket?.remoteAddress ||
    'unknown';

  const proto = (getHeader(req.headers, 'x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase();
  const isHttps = proto === 'https' || Boolean(req.socket?.encrypted) || Boolean(process.env.VERCEL);

  const result = await handleAdminAction({
    action,
    method,
    body: req.body,
    authHeader: getHeader(req.headers, 'authorization'),
    cookieHeader: getHeader(req.headers, 'cookie'),
    origin: getHeader(req.headers, 'origin'),
    host: getHeader(req.headers, 'x-forwarded-host') || getHeader(req.headers, 'host'),
    xRequestedWith: getHeader(req.headers, 'x-requested-with'),
    isHttps,
    clientIp,
  });

  if (result.headers) {
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
  }

  res.status(result.statusCode).json(result.body);
}
