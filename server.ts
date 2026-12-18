import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { processEnquiryRequest } from './server/enquiryHandler.js';
import { handleAdminAction } from './server/adminAuthHandler.js';
import { handleCloseStaleEnquiriesCron } from './server/cronEnquiryHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    next();
  });

  app.use('/api/admin/upload', express.json({ limit: '2.5mb' }));
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const handleEnquiry = async (
    req: express.Request,
    res: express.Response
  ) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';

    const result = await processEnquiryRequest(req.body, clientIp);
    res.status(result.statusCode).json(result.body);
  };

  app.post('/api/enquiries', handleEnquiry);
  app.post('/api/contact', handleEnquiry);

  app.all('/api/cron/close-stale-enquiries', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await handleCloseStaleEnquiriesCron({
      method: req.method.toUpperCase(),
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  });

  app.all('/api/admin/:action', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';
    const xForwardedProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0]?.trim().toLowerCase()
        : '';
    const isHttps = req.secure || xForwardedProto === 'https';

    const result = await handleAdminAction({
      action: req.params.action || '',
      method: req.method.toUpperCase(),
      body: req.body,
      authHeader: req.headers.authorization,
      cookieHeader: req.headers.cookie,
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      host:
        (typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : undefined) ||
        (typeof req.headers.host === 'string' ? req.headers.host : undefined),
      xRequestedWith:
        typeof req.headers['x-requested-with'] === 'string'
          ? req.headers['x-requested-with']
          : undefined,
      isHttps,
      clientIp,
    });
    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers)) {
        res.setHeader(k, v);
      }
    }
    res.status(result.statusCode).json(result.body);
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(express.static(distDir, { index: 'index.html' }));

    // Serve prerendered HTML per route if available, otherwise fall back to SPA index.html
    app.get('*', (req, res) => {
      const cleanPath = req.path.replace(/^\/+|\/+$/g, '');
      const candidate = cleanPath
        ? path.resolve(distDir, cleanPath, 'index.html')
        : path.resolve(distDir, 'index.html');

      const safeCandidate =
        candidate.startsWith(distDir + path.sep) && fs.existsSync(candidate)
          ? candidate
          : path.resolve(distDir, 'index.html');

      res.sendFile(safeCandidate);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.info(`Hotel Shri Ram International server listening on port ${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
