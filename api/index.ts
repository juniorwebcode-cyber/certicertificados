import { createApiApp } from '../server/app';

const app = createApiApp();

export const config = {
  maxDuration: 30,
  api: {
    bodyParser: false,
  },
};

export default function handler(req: any, res: any) {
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

  return app(req, res);
}
