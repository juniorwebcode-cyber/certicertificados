import { createApiApp } from '../server/app.ts';

const app = createApiApp();

export const config = {
  maxDuration: 30,
  api: {
    bodyParser: false,
  },
};

export default function handler(req: any, res: any) {
  // Ensure req.url always keeps /api/... prefix on Vercel catch-all routes
  if (typeof req.url === 'string' && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  return app(req, res);
}
