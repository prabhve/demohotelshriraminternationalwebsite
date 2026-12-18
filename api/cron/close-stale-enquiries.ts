import { handleCloseStaleEnquiriesCron } from '../../server/cronEnquiryHandler.js';

interface ServerlessRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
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

  const result = await handleCloseStaleEnquiriesCron({
    method: (req.method || 'GET').toUpperCase(),
    authHeader: getHeader(req.headers, 'authorization'),
  });

  res.status(result.statusCode).json(result.body);
}
