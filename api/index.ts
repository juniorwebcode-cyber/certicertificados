import { createApiApp } from '../server/app.js';

let cachedApp: ReturnType<typeof createApiApp> | null = null;

function getApp() {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}

export const config = {
  maxDuration: 30,
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: any, res: any): Promise<void> {
  const rawUrl = typeof req.url === 'string' && req.url.length > 0 ? req.url : '/api';

  try {
    const parsed = new URL(rawUrl, 'https://certi.local');
    const rewrittenPath = parsed.searchParams.get('__certi_path');

    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__certi_path');
      const cleaned = rewrittenPath.replace(/^\/+/, '');
      const qs = parsed.searchParams.toString();
      req.url = `/api${cleaned ? `/${cleaned}` : ''}${qs ? `?${qs}` : ''}`;
    } else if (parsed.pathname === '/api/index') {
      const qs = parsed.searchParams.toString();
      req.url = `/api${qs ? `?${qs}` : ''}`;
    } else if (!parsed.pathname.startsWith('/api')) {
      const qs = parsed.searchParams.toString();
      const cleaned = parsed.pathname.replace(/^\/+/, '');
      req.url = `/api${cleaned ? `/${cleaned}` : ''}${qs ? `?${qs}` : ''}`;
    }
  } catch {
    if (!rawUrl.startsWith('/api')) {
      req.url = `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
    }
  }

  try {
    const app = getApp();
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        res.off?.('finish', done);
        res.off?.('close', done);
        res.off?.('error', onErr);
        resolve();
      };
      const onErr = (err: unknown) => {
        res.off?.('finish', done);
        res.off?.('close', done);
        res.off?.('error', onErr);
        reject(err);
      };
      res.once?.('finish', done);
      res.once?.('close', done);
      res.once?.('error', onErr);
      app(req, res);
    });
  } catch (err) {
    console.error('Erro na função serverless /api:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error:
            err instanceof Error
              ? `Erro interno no servidor CERTI: ${err.message}`
              : 'Erro interno no servidor CERTI.',
        }),
      );
    }
  }
}
