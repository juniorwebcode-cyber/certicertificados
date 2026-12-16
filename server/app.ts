import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { del, get, list, put } from '@vercel/blob';
import {
  computeTrackingHash,
  ensureStoreHydrated,
  hashPassword,
  loadStore,
  readLocalDocumentFile,
  saveLocalDocumentFile,
  saveStore,
  verifyPassword,
} from './store.ts';
import { calculateDeadlineRule, ORDER_STATUS_META } from '../src/utils/businessTime.ts';
import type {
  AuthUser,
  ClientAuthUser,
  ClientOrderSummary,
  ClientRecord,
  NotaryOffice,
  OperatorUser,
  OrderRecord,
  OrderStatus,
  OrderTrackingSummary,
  PaymentMethod,
  PricingRule,
  RequestMode,
  ServiceItem,
  SiteHighlight,
} from '../src/types/certi.ts';

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return crypto
      .createHash('sha256')
      .update(`certi-session:${process.env.BLOB_READ_WRITE_TOKEN}`)
      .digest('hex');
  }
  try {
    const dir = process.env.VERCEL
      ? path.join('/tmp', '.certi-data')
      : path.resolve(process.cwd(), '.certi-data');
    const secretFile = path.join(dir, '.session-secret');
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

// Keep HMAC signing stable across restarts and serverless instances
const SESSION_SECRET = resolveSessionSecret();

interface SessionPayload extends AuthUser {
  tokenType?: 'admin' | 'client';
  exp: number;
}

interface ClientSessionPayload extends ClientAuthUser {
  tokenType: 'client';
  exp: number;
}

function signToken(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken<T>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T & { exp?: number };
    if (decoded.exp && Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

function createDownloadToken(protocol: string, email: string): string {
  return signToken({
    protocol: protocol.trim().toUpperCase(),
    email: email.trim().toLowerCase(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
  });
}

function safeDecodeHeader(value: unknown, fallback = 'documento.pdf'): string {
  const raw = String(value || fallback);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name || 'documento.pdf').replace(/[^a-zA-Z0-9._\-]/g, '_');
  return base.slice(0, 120) || 'arquivo.bin';
}

function toSafeTrackingSummary(order: OrderRecord): OrderTrackingSummary {
  const token = createDownloadToken(order.protocol, order.clientEmail);
  const documentAvailable = Boolean(order.documentBlobUrl);
  return {
    trackingHash: order.trackingHash,
    protocol: order.protocol,
    serviceTitle: order.serviceTitle,
    uf: order.uf,
    city: order.city,
    notaryName: order.notaryName,
    requestMode: order.requestMode,
    priceCents: order.priceCents,
    paymentMethod: order.paymentMethod,
    status: order.status,
    estimatedDeadlineLabel: order.estimatedDeadlineLabel,
    isPaused: order.isPaused,
    pendingReason: order.pendingReason,
    documentAvailable,
    documentFileName: order.documentFileName,
    documentDownloadPath: documentAvailable
      ? `/api/blob/download?protocol=${encodeURIComponent(order.protocol)}&token=${encodeURIComponent(token)}`
      : '',
    statusHistory: order.statusHistory,
    emailNotifications: order.emailNotifications,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function toClientOrderSummary(order: OrderRecord): ClientOrderSummary {
  return {
    ...toSafeTrackingSummary(order),
    id: order.id,
    registrationNumber: order.registrationNumber,
    propertyAddress: order.propertyAddress,
    propertyNotes: order.propertyNotes,
    paymentStatus: order.paymentStatus,
  };
}

function withDownloadPath(order: OrderRecord): OrderRecord {
  if (!order.documentBlobUrl) return order;
  const token = createDownloadToken(order.protocol, order.clientEmail);
  return {
    ...order,
    documentDownloadPath: `/api/blob/download?protocol=${encodeURIComponent(order.protocol)}&token=${encodeURIComponent(token)}`,
  };
}

function extractAuthUser(req: express.Request): AuthUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyToken<SessionPayload>(token);
  if (
    !payload ||
    !payload.id ||
    !payload.email ||
    (payload.role !== 'administrador' && payload.role !== 'operador') ||
    payload.tokenType === 'client'
  ) {
    return null;
  }
  return {
    id: payload.id,
    name: payload.name,
    email: payload.email,
    role: payload.role,
  };
}

function extractClientUser(req: express.Request): ClientAuthUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyToken<ClientSessionPayload>(token);
  if (!payload || !payload.id || !payload.email || payload.tokenType !== 'client' || payload.role !== 'cliente') {
    return null;
  }
  return {
    id: payload.id,
    name: payload.name,
    email: payload.email,
    phone: payload.phone || '',
    documentNumber: payload.documentNumber || '',
    city: payload.city || '',
    uf: payload.uf || '',
    role: 'cliente',
  };
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const user = extractAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sessão administrativa expirada ou não autenticada.' });
    return;
  }
  (req as express.Request & { authUser?: AuthUser }).authUser = user;
  next();
}

function requireClientAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const clientUser = extractClientUser(req);
  if (!clientUser) {
    res.status(401).json({ error: 'Sessão de cliente expirada ou não autenticada.' });
    return;
  }
  (req as express.Request & { clientUser?: ClientAuthUser }).clientUser = clientUser;
  next();
}

function requireAdminRole(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const user = (req as express.Request & { authUser?: AuthUser }).authUser;
  if (!user || user.role !== 'administrador') {
    res.status(403).json({ error: 'Ação restrita ao perfil Administrador.' });
    return;
  }
  next();
}

function isValidUrlOrEmpty(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/') || url.startsWith('/api/blob/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  // Hydrate store cleanly on cold starts before handling any API request
  app.use('/api', async (_req, _res, next) => {
    try {
      await ensureStoreHydrated();
    } catch {
      // Fall back to in-memory seed
    }
    next();
  });

  // Raw binary route for Vercel Blob uploads (or confined private fallback if token unset)
  app.post(
    '/api/blob/upload',
    requireAuth,
    express.raw({ type: '*/*', limit: '25mb' }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Nenhum arquivo enviado para upload.' });
        return;
      }

      const rawName = safeDecodeHeader(req.headers['x-file-name'], 'documento.pdf');
      const folderRaw = String(req.headers['x-folder'] || 'documents');
      const allowedFolder = ['highlights', 'documents', 'general'].includes(folderRaw)
        ? folderRaw
        : 'documents';
      const contentType = String(req.headers['x-content-type'] || 'application/octet-stream').slice(0, 120);
      const requestedAccess = String(req.headers['x-access'] || (allowedFolder === 'highlights' ? 'public' : 'private'));
      const cleanName = sanitizeFilename(rawName);
      const token = process.env.BLOB_READ_WRITE_TOKEN;

      if (!token) {
        try {
          const saved = saveLocalDocumentFile(cleanName, contentType, req.body);
          const localUrl = `/api/blob/local/${saved.id}`;
          res.json({
            url: localUrl,
            downloadUrl: localUrl,
            pathname: saved.pathname,
            contentType,
            size: req.body.length,
            storageMode: 'local',
            uploadedAt: new Date().toISOString(),
          });
        } catch (err) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Falha ao salvar documento no armazenamento local.',
          });
        }
        return;
      }

      const pathname = `certi/${allowedFolder}/${Date.now()}-${cleanName}`;

      try {
        const accessMode = requestedAccess === 'private' ? 'private' : 'public';
        let blobResult;
        try {
          blobResult = await put(pathname, req.body, {
            access: accessMode,
            contentType,
            addRandomSuffix: true,
            token,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (accessMode === 'private' && msg.toLowerCase().includes('public')) {
            blobResult = await put(pathname, req.body, {
              access: 'public',
              contentType,
              addRandomSuffix: true,
              token,
            });
          } else {
            throw err;
          }
        }

        res.json({
          url: blobResult.url,
          downloadUrl: blobResult.downloadUrl,
          pathname: blobResult.pathname,
          contentType: blobResult.contentType,
          size: req.body.length,
          storageMode: 'vercel-blob',
          uploadedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error('Erro Vercel Blob put():', err);
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Falha ao enviar arquivo para o Vercel Blob Storage.',
        });
      }
    },
  );

  app.use('/api', (req, _res, next) => {
    // Support serverless runtimes that pre-populate req.body before Express middleware
    if (
      req.body !== undefined &&
      !Buffer.isBuffer(req.body) &&
      !(req as unknown as { _body?: boolean })._body
    ) {
      if (typeof req.body === 'string') {
        try {
          req.body = JSON.parse(req.body);
        } catch {
          // Leave string as-is if non-JSON
        }
      }
      (req as unknown as { _body?: boolean })._body = true;
    }
    next();
  });

  app.use('/api', express.json({ limit: '2mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, runtime: process.env.VERCEL ? 'vercel' : 'node' });
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================
  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha para entrar.' });
      return;
    }

    const store = loadStore();
    const operator = store.operators.find((op) => op.email.toLowerCase() === email && op.active);
    const credential = store.operatorCredentials.find((c) => c.email.toLowerCase() === email);

    if (!operator || !credential || !verifyPassword(password, credential.salt, credential.hash)) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }

    const user: AuthUser = {
      id: operator.id,
      name: operator.name,
      email: operator.email,
      role: operator.role,
    };

    const token = signToken({
      ...user,
      tokenType: 'admin',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.json({ token, user });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser;
    res.json({ user });
  });

  // =========================================================================
  // CLIENT AUTH & PORTAL ROUTES
  // =========================================================================
  app.post('/api/client/register', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 140) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '';
    const documentNumber =
      typeof req.body?.documentNumber === 'string' ? req.body.documentNumber.trim().slice(0, 30) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : '';
    const uf = typeof req.body?.uf === 'string' ? req.body.uf.trim().toUpperCase().slice(0, 2) : '';

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      res.status(400).json({
        error: 'Informe nome completo, e-mail válido e senha com no mínimo 6 caracteres.',
      });
      return;
    }

    const store = loadStore();
    if (!Array.isArray(store.clientCredentials)) {
      store.clientCredentials = [];
    }

    if (store.clientCredentials.some((c) => c.email.toLowerCase() === email)) {
      res.status(409).json({
        error: 'Já existe uma conta cadastrada com este e-mail. Utilize a aba "Entrar".',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const existingIdx = store.clients.findIndex((c) => c.email.toLowerCase() === email);
    let clientRecord: ClientRecord;

    if (existingIdx >= 0) {
      const current = store.clients[existingIdx];
      clientRecord = {
        ...current,
        fullName: name || current.fullName,
        phone: phone || current.phone,
        documentNumber: documentNumber || current.documentNumber,
        city: city || current.city,
        uf: uf || current.uf,
        updatedAt: nowIso,
      };
      store.clients[existingIdx] = clientRecord;
    } else {
      clientRecord = {
        id: `cli-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        fullName: name,
        email,
        phone: phone || 'Não informado',
        documentNumber,
        city,
        uf,
        notes: 'Conta criada pelo cliente na Área do Cliente.',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.clients.unshift(clientRecord);
    }

    const cred = hashPassword(password);
    store.clientCredentials.push({
      id: clientRecord.id,
      email,
      salt: cred.salt,
      hash: cred.hash,
    });
    saveStore(store);

    const user: ClientAuthUser = {
      id: clientRecord.id,
      name: clientRecord.fullName,
      email: clientRecord.email,
      phone: clientRecord.phone,
      documentNumber: clientRecord.documentNumber,
      city: clientRecord.city,
      uf: clientRecord.uf,
      role: 'cliente',
    };

    const token = signToken({
      ...user,
      tokenType: 'client',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.status(201).json({ token, user });
  });

  app.post('/api/client/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha para entrar.' });
      return;
    }

    const store = loadStore();
    const creds = Array.isArray(store.clientCredentials) ? store.clientCredentials : [];
    const credential = creds.find((c) => c.email.toLowerCase() === email);
    const clientRecord = store.clients.find((c) => c.email.toLowerCase() === email);

    if (!credential || !clientRecord || !verifyPassword(password, credential.salt, credential.hash)) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }

    const user: ClientAuthUser = {
      id: clientRecord.id,
      name: clientRecord.fullName,
      email: clientRecord.email,
      phone: clientRecord.phone,
      documentNumber: clientRecord.documentNumber,
      city: clientRecord.city,
      uf: clientRecord.uf,
      role: 'cliente',
    };

    const token = signToken({
      ...user,
      tokenType: 'client',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.json({ token, user });
  });

  app.get('/api/client/me', requireClientAuth, (req, res) => {
    const clientUser = (req as express.Request & { clientUser?: ClientAuthUser }).clientUser!;
    res.json({ user: clientUser });
  });

  app.get('/api/client/orders', requireClientAuth, (req, res) => {
    const clientUser = (req as express.Request & { clientUser?: ClientAuthUser }).clientUser!;
    const store = loadStore();
    const myOrders = store.orders
      .filter((o) => o.clientEmail.toLowerCase() === clientUser.email.toLowerCase())
      .map(toClientOrderSummary);
    res.json({ orders: myOrders });
  });

  // =========================================================================
  // VERCEL BLOB MANAGEMENT ROUTES
  // =========================================================================
  app.get('/api/blob/status', (_req, res) => {
    res.json({ configured: Boolean(process.env.BLOB_READ_WRITE_TOKEN) });
  });

  app.get('/api/blob/list', requireAuth, async (req, res) => {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) {
      res.status(503).json({
        error: 'BLOB_READ_WRITE_TOKEN não configurado.',
        code: 'BLOB_TOKEN_MISSING',
        blobs: [],
      });
      return;
    }
    const prefix = typeof req.query.prefix === 'string' ? req.query.prefix.slice(0, 120) : 'certi/';
    try {
      const result = await list({ token, prefix, limit: 100 });
      res.json({
        blobs: result.blobs.map((b) => ({
          url: b.url,
          pathname: b.pathname,
          size: b.size,
          uploadedAt: b.uploadedAt instanceof Date ? b.uploadedAt.toISOString() : String(b.uploadedAt),
        })),
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao listar arquivos no Vercel Blob.',
      });
    }
  });

  app.delete('/api/blob', requireAuth, async (req, res) => {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) {
      res.status(503).json({ error: 'BLOB_READ_WRITE_TOKEN não configurado.' });
      return;
    }
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!url || !url.startsWith('https://')) {
      res.status(400).json({ error: 'URL do Blob inválida.' });
      return;
    }
    try {
      await del(url, { token });
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir arquivo no Vercel Blob.',
      });
    }
  });

  app.get('/api/blob/download', async (req, res) => {
    const protocol = typeof req.query.protocol === 'string' ? req.query.protocol.trim().toUpperCase() : '';
    const accessToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const adminUser = extractAuthUser(req);
    const clientUser = extractClientUser(req);

    const store = loadStore();
    const order = store.orders.find((o) => o.protocol.toUpperCase() === protocol);
    if (!order || !order.documentBlobUrl) {
      res.status(404).json({ error: 'Documento não encontrado para este protocolo.' });
      return;
    }

    let authorized =
      Boolean(adminUser) ||
      Boolean(clientUser && clientUser.email.toLowerCase() === order.clientEmail.toLowerCase());

    if (!authorized && accessToken) {
      const payload = verifyToken<{ protocol: string; email: string }>(accessToken);
      if (
        payload &&
        payload.protocol === order.protocol.toUpperCase() &&
        payload.email === order.clientEmail.toLowerCase()
      ) {
        authorized = true;
      }
    }

    if (!authorized) {
      res.status(403).json({ error: 'Acesso não autorizado ao documento protegido.' });
      return;
    }

    const fileName = sanitizeFilename(order.documentFileName || `${order.protocol}.pdf`);

    if (order.documentBlobUrl.startsWith('/api/blob/local/')) {
      const docId = order.documentBlobUrl.replace('/api/blob/local/', '').trim();
      const localDoc = readLocalDocumentFile(docId);
      if (!localDoc) {
        res.status(404).json({ error: 'Arquivo não localizado no armazenamento.' });
        return;
      }
      res.setHeader('Content-Type', localDoc.contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(localDoc.buffer);
      return;
    }

    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) {
      res.status(503).json({ error: 'BLOB_READ_WRITE_TOKEN não configurado.' });
      return;
    }

    try {
      let blobRes = await get(order.documentBlobUrl, { access: 'private', token });
      if (!blobRes || blobRes.statusCode !== 200 || !blobRes.stream) {
        blobRes = await get(order.documentBlobUrl, { access: 'public', token });
      }
      if (!blobRes || blobRes.statusCode !== 200 || !blobRes.stream) {
        res.status(404).json({ error: 'Arquivo não localizado no Vercel Blob.' });
        return;
      }

      res.setHeader('Content-Type', blobRes.blob.contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Cache-Control', 'private, no-store');

      const reader = blobRes.stream.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
      res.end();
    } catch (err) {
      console.error('Erro ao baixar documento protegido do Vercel Blob:', err);
      res.status(502).json({ error: 'Falha ao transferir documento do Vercel Blob Storage.' });
    }
  });

  // =========================================================================
  // PUBLIC CATALOG, CHECKOUT & TRACKING ROUTES
  // =========================================================================
  app.get('/api/public/bootstrap', (_req, res) => {
    const store = loadStore();
    res.json({
      services: store.services
        .filter((s) => s.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      notaries: store.notaries.filter((n) => n.active),
      pricingRules: store.pricingRules.filter((p) => p.active),
      siteHighlights: store.siteHighlights
        .filter((h) => h.active)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    });
  });

  app.post('/api/public/orders', (req, res) => {
    const body = req.body || {};
    const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
    const uf = typeof body.uf === 'string' ? body.uf.trim().toUpperCase() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const notaryId = typeof body.notaryId === 'string' ? body.notaryId.trim() : '';
    const requestMode: RequestMode = body.requestMode === 'matricula' ? 'matricula' : 'endereco';
    const registrationNumber =
      typeof body.registrationNumber === 'string' ? body.registrationNumber.trim().slice(0, 60) : '';
    const propertyAddress =
      typeof body.propertyAddress === 'string' ? body.propertyAddress.trim().slice(0, 300) : '';
    const propertyNotes =
      typeof body.propertyNotes === 'string' ? body.propertyNotes.trim().slice(0, 800) : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim().slice(0, 140) : '';
    const clientEmail =
      typeof body.clientEmail === 'string' ? body.clientEmail.trim().toLowerCase().slice(0, 160) : '';
    const clientPhone = typeof body.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 40) : '';
    const clientDocument =
      typeof body.clientDocument === 'string' ? body.clientDocument.trim().slice(0, 30) : '';
    const paymentMethod: PaymentMethod = body.paymentMethod === 'cartao' ? 'cartao' : 'pix';
    const simulatePaymentOutcome =
      body.simulatePaymentOutcome === 'recusado' ? 'recusado' : 'confirmado';

    if (!serviceId || !uf || !city || !clientName || !clientEmail) {
      res.status(400).json({ error: 'Preencha todos os campos obrigatórios do solicitante e do imóvel.' });
      return;
    }

    if (requestMode === 'matricula' && !registrationNumber) {
      res.status(400).json({ error: 'Informe o número da matrícula para esta modalidade.' });
      return;
    }

    if (requestMode === 'endereco' && propertyAddress.length < 6) {
      res.status(400).json({ error: 'Informe o endereço completo do imóvel.' });
      return;
    }

    const store = loadStore();
    const service = store.services.find((s) => s.id === serviceId && s.active);
    if (!service) {
      res.status(400).json({ error: 'Serviço indisponível ou desativado para comercialização.' });
      return;
    }

    let rule = store.pricingRules.find(
      (r) =>
        r.active &&
        r.serviceId === serviceId &&
        r.uf === uf &&
        r.city.toLowerCase() === city.toLowerCase() &&
        (notaryId ? r.notaryId === notaryId : r.notaryId === 'ALL_LOCAL' || !service.requiresNotary),
    );

    if (!rule && !service.requiresNotary) {
      rule = store.pricingRules.find(
        (r) =>
          r.active &&
          r.serviceId === serviceId &&
          r.uf === uf &&
          r.city.toLowerCase() === city.toLowerCase(),
      );
    }

    if (!rule) {
      res.status(400).json({
        error:
          'Serviço indisponível para contratação nesta combinação de Estado, Município e Serventia (sem preço cadastrado pela CERTI).',
      });
      return;
    }

    const notary = notaryId ? store.notaries.find((n) => n.id === notaryId) : undefined;
    const deadlineInfo = calculateDeadlineRule(requestMode);
    const nowIso = new Date().toISOString();
    const randomNum = Math.floor(10000 + Math.random() * 89999);
    const protocol = `CERTI-${new Date().getFullYear()}-${randomNum}`;
    const orderId = `ord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const trackingHash = computeTrackingHash(protocol, clientEmail);

    const isDeclined = simulatePaymentOutcome === 'recusado';
    const initialStatus: OrderStatus = isDeclined ? 'pagamento_recusado' : 'pagamento_confirmado';

    const statusHistory = [
      {
        status: 'pedido_criado' as OrderStatus,
        label: ORDER_STATUS_META.pedido_criado.label,
        note: 'Solicitação registrada via checkout nacional CERTI.',
        actor: 'Portal do Cliente',
        timestamp: nowIso,
      },
      {
        status: 'aguardando_pagamento' as OrderStatus,
        label: ORDER_STATUS_META.aguardando_pagamento.label,
        note: `Pagamento iniciado via ${paymentMethod === 'pix' ? 'Pix' : 'Cartão de Crédito'}.`,
        actor: 'Gateway CERTI',
        timestamp: nowIso,
      },
      {
        status: initialStatus,
        label: ORDER_STATUS_META[initialStatus].label,
        note: isDeclined
          ? 'Transação recusada pela operadora. Tente novamente ou utilize Pix.'
          : `Pagamento aprovado (${paymentMethod === 'pix' ? 'Pix' : 'Cartão de Crédito'}). Contagem de prazo iniciada (${deadlineInfo.estimatedDeadlineLabel}).`,
        actor: 'Gateway CERTI',
        timestamp: nowIso,
      },
    ];

    const emailNotifications = [
      {
        id: `em-${Date.now()}-1`,
        event: isDeclined ? 'Pagamento recusado' : 'Confirmação de contratação e pagamento',
        recipient: clientEmail,
        subject: isDeclined
          ? `CERTI · Pagamento não autorizado no pedido ${protocol}`
          : `CERTI · Protocolo ${protocol} confirmado (${service.title})`,
        sentAt: nowIso,
      },
    ];

    const newOrder: OrderRecord = {
      id: orderId,
      protocol,
      trackingHash,
      serviceId: service.id,
      serviceTitle: service.title,
      uf,
      city,
      notaryId: notary?.id || rule.notaryId,
      notaryName: notary?.name || rule.notaryName,
      pricingRuleId: rule.id,
      priceCents: rule.finalPriceCents,
      requestMode,
      registrationNumber,
      propertyAddress,
      propertyNotes,
      clientName,
      clientEmail,
      clientPhone,
      clientDocument,
      paymentMethod,
      paymentStatus: isDeclined ? 'recusado' : 'confirmado',
      status: initialStatus,
      estimatedDeadlineLabel: deadlineInfo.estimatedDeadlineLabel,
      estimatedHours: deadlineInfo.estimatedHours,
      isPaused: false,
      pendingReason: '',
      documentBlobUrl: '',
      documentPathname: '',
      documentFileName: '',
      statusHistory,
      emailNotifications,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.orders.unshift(newOrder);

    const existingClientIdx = store.clients.findIndex(
      (c) => c.email.toLowerCase() === clientEmail.toLowerCase(),
    );
    let clientId: string;
    if (existingClientIdx >= 0) {
      store.clients[existingClientIdx] = {
        ...store.clients[existingClientIdx],
        fullName: clientName,
        phone: clientPhone || store.clients[existingClientIdx].phone,
        documentNumber: clientDocument || store.clients[existingClientIdx].documentNumber,
        city,
        uf,
        updatedAt: nowIso,
      };
      clientId = store.clients[existingClientIdx].id;
    } else {
      clientId = `cli-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      store.clients.unshift({
        id: clientId,
        fullName: clientName,
        email: clientEmail,
        phone: clientPhone || 'Não informado',
        documentNumber: clientDocument,
        city,
        uf,
        notes: `Cliente cadastrado automaticamente via pedido ${protocol}.`,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    let clientSession: { token: string; user: ClientAuthUser } | undefined;
    const requestedClientPassword =
      typeof body.clientPassword === 'string' ? body.clientPassword : '';
    if (requestedClientPassword.length >= 6) {
      if (!Array.isArray(store.clientCredentials)) store.clientCredentials = [];
      const alreadyHasCred = store.clientCredentials.some(
        (c) => c.email.toLowerCase() === clientEmail.toLowerCase(),
      );
      if (!alreadyHasCred) {
        const cred = hashPassword(requestedClientPassword);
        store.clientCredentials.push({
          id: clientId,
          email: clientEmail,
          salt: cred.salt,
          hash: cred.hash,
        });
        const clientUser: ClientAuthUser = {
          id: clientId,
          name: clientName,
          email: clientEmail,
          phone: clientPhone || 'Não informado',
          documentNumber: clientDocument,
          city,
          uf,
          role: 'cliente',
        };
        clientSession = {
          token: signToken({
            ...clientUser,
            tokenType: 'client',
            exp: Date.now() + 1000 * 60 * 60 * 12,
          }),
          user: clientUser,
        };
      }
    }

    saveStore(store);
    res.status(201).json({
      tracking: toSafeTrackingSummary(newOrder),
      clientSession,
    });
  });

  app.post('/api/public/tracking', (req, res) => {
    const protocol = typeof req.body?.protocol === 'string' ? req.body.protocol.trim().toUpperCase() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!protocol || !email) {
      res.status(400).json({ error: 'Informe o número do protocolo e o e-mail utilizado na contratação.' });
      return;
    }

    const store = loadStore();
    const order = store.orders.find(
      (o) => o.protocol.toUpperCase() === protocol && o.clientEmail.toLowerCase() === email,
    );

    if (!order) {
      res.status(404).json({
        error: 'Nenhum pedido encontrado com esta combinação de protocolo e e-mail.',
      });
      return;
    }

    res.json({ tracking: toSafeTrackingSummary(order) });
  });

  // =========================================================================
  // ADMIN PANEL ROUTES
  // =========================================================================
  app.get('/api/admin/dashboard', requireAuth, (_req, res) => {
    const store = loadStore();
    if (!Array.isArray(store.activityLogs)) {
      store.activityLogs = [];
    }
    const totalRevenueCents = store.orders
      .filter((o) => o.paymentStatus === 'confirmado')
      .reduce((acc, o) => acc + o.priceCents, 0);

    res.json({
      services: store.services,
      notaries: store.notaries,
      pricingRules: store.pricingRules,
      priceHistory: store.priceHistory,
      siteHighlights: store.siteHighlights.sort((a, b) => a.displayOrder - b.displayOrder),
      clients: store.clients,
      orders: store.orders.map(withDownloadPath),
      operators: store.operators,
      activityLogs: store.activityLogs.slice(0, 80),
      metrics: {
        totalOrders: store.orders.length,
        confirmedOrders: store.orders.filter((o) => o.paymentStatus === 'confirmado').length,
        deliveredOrders: store.orders.filter(
          (o) => o.status === 'documento_disponibilizado' || o.status === 'documento_entregue',
        ).length,
        pausedOrders: store.orders.filter((o) => o.isPaused).length,
        totalRevenueCents,
      },
    });
  });

  app.post('/api/admin/orders', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser!;
    const store = loadStore();
    const body = req.body || {};
    const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
    const uf = typeof body.uf === 'string' ? body.uf.trim().toUpperCase().slice(0, 2) : '';
    const city = typeof body.city === 'string' ? body.city.trim().slice(0, 120) : '';
    const notaryId = typeof body.notaryId === 'string' ? body.notaryId.trim() : '';
    const requestMode: RequestMode = body.requestMode === 'matricula' ? 'matricula' : 'endereco';
    const registrationNumber =
      typeof body.registrationNumber === 'string' ? body.registrationNumber.trim().slice(0, 60) : '';
    const propertyAddress =
      typeof body.propertyAddress === 'string' ? body.propertyAddress.trim().slice(0, 300) : '';
    const propertyNotes =
      typeof body.propertyNotes === 'string' ? body.propertyNotes.trim().slice(0, 800) : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim().slice(0, 140) : '';
    const clientEmail =
      typeof body.clientEmail === 'string' ? body.clientEmail.trim().toLowerCase().slice(0, 160) : '';
    const clientPhone = typeof body.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 40) : '';
    const clientDocument =
      typeof body.clientDocument === 'string' ? body.clientDocument.trim().slice(0, 30) : '';
    const priceCents = Number(body.priceCents);
    const paymentMethod: PaymentMethod = body.paymentMethod === 'cartao' ? 'cartao' : 'pix';

    if (!serviceId || !uf || !city || !clientName || !clientEmail || !Number.isFinite(priceCents) || priceCents <= 0) {
      res.status(400).json({ error: 'Preencha todos os campos obrigatórios para cadastrar o pedido.' });
      return;
    }

    const service = store.services.find((s) => s.id === serviceId);
    if (!service) {
      res.status(400).json({ error: 'Serviço não encontrado.' });
      return;
    }
    const notary = notaryId ? store.notaries.find((n) => n.id === notaryId) : undefined;
    const deadlineInfo = calculateDeadlineRule(requestMode);
    const nowIso = new Date().toISOString();
    const randomNum = Math.floor(10000 + Math.random() * 89999);
    const protocol = `CERTI-${new Date().getFullYear()}-${randomNum}`;
    const orderId = `ord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const trackingHash = computeTrackingHash(protocol, clientEmail);

    const newOrder: OrderRecord = {
      id: orderId,
      protocol,
      trackingHash,
      serviceId: service.id,
      serviceTitle: service.title,
      uf,
      city,
      notaryId: notary?.id || 'MANUAL',
      notaryName: notary?.name || 'Cadastro Manual Administrativo',
      pricingRuleId: 'MANUAL',
      priceCents: Math.round(priceCents),
      requestMode,
      registrationNumber,
      propertyAddress,
      propertyNotes,
      clientName,
      clientEmail,
      clientPhone,
      clientDocument,
      paymentMethod,
      paymentStatus: body.paymentStatus === 'confirmado' ? 'confirmado' : 'pendente',
      status: body.paymentStatus === 'confirmado' ? 'pagamento_confirmado' : 'aguardando_pagamento',
      estimatedDeadlineLabel: deadlineInfo.estimatedDeadlineLabel,
      estimatedHours: deadlineInfo.estimatedHours,
      isPaused: false,
      pendingReason: '',
      documentBlobUrl: '',
      documentPathname: '',
      documentFileName: '',
      statusHistory: [
        {
          status: 'pedido_criado',
          label: ORDER_STATUS_META.pedido_criado.label,
          note: `Pedido cadastrado internamente por ${user.name}.`,
          actor: user.name,
          timestamp: nowIso,
        },
      ],
      emailNotifications: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.orders.unshift(newOrder);
    if (!Array.isArray(store.activityLogs)) store.activityLogs = [];
    store.activityLogs.unshift({
      id: `act-${Date.now()}`,
      actor: user.email,
      action: 'Cadastro manual de pedido',
      target: protocol,
      details: `${service.title} (${city}/${uf}) para ${clientName}.`,
      timestamp: nowIso,
    });
    saveStore(store);
    res.status(201).json({ order: newOrder });
  });

  app.put('/api/admin/orders/:id', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser!;
    const store = loadStore();
    const idx = store.orders.findIndex((o) => o.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    const current = store.orders[idx];
    const nowIso = new Date().toISOString();
    const nextStatus = (req.body?.status as OrderStatus) || current.status;
    if (!ORDER_STATUS_META[nextStatus]) {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }

    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
    const isPaused =
      typeof req.body?.isPaused === 'boolean'
        ? req.body.isPaused
        : nextStatus === 'pendencia_informacoes';
    const pendingReason =
      typeof req.body?.pendingReason === 'string'
        ? req.body.pendingReason.trim().slice(0, 400)
        : current.pendingReason;

    const documentBlobUrl =
      typeof req.body?.documentBlobUrl === 'string'
        ? req.body.documentBlobUrl.trim().slice(0, 600)
        : current.documentBlobUrl;
    if (!isValidUrlOrEmpty(documentBlobUrl)) {
      res.status(400).json({ error: 'URL de documento inválida.' });
      return;
    }

    const documentPathname =
      typeof req.body?.documentPathname === 'string'
        ? req.body.documentPathname.trim().slice(0, 300)
        : current.documentPathname;
    const documentFileName =
      typeof req.body?.documentFileName === 'string'
        ? req.body.documentFileName.trim().slice(0, 200)
        : current.documentFileName;

    let paymentStatus = current.paymentStatus;
    if (nextStatus === 'pagamento_confirmado') paymentStatus = 'confirmado';
    if (nextStatus === 'pagamento_recusado') paymentStatus = 'recusado';
    if (nextStatus === 'reembolso') paymentStatus = 'reembolsado';

    const statusChanged = nextStatus !== current.status || Boolean(note);
    const updatedHistory = statusChanged
      ? [
          ...current.statusHistory,
          {
            status: nextStatus,
            label: ORDER_STATUS_META[nextStatus].label,
            note: note || `Status atualizado para ${ORDER_STATUS_META[nextStatus].label}.`,
            actor: user.name,
            timestamp: nowIso,
          },
        ]
      : current.statusHistory;

    const shouldNotify =
      nextStatus !== current.status &&
      [
        'pagamento_confirmado',
        'solicitado_emissor',
        'pendencia_informacoes',
        'documento_disponibilizado',
        'documento_entregue',
        'cancelado',
        'reembolso',
      ].includes(nextStatus);

    const updatedEmails = shouldNotify
      ? [
          ...current.emailNotifications,
          {
            id: `em-${Date.now()}`,
            event: ORDER_STATUS_META[nextStatus].label,
            recipient: current.clientEmail,
            subject: `CERTI · Atualização do protocolo ${current.protocol}: ${ORDER_STATUS_META[nextStatus].label}`,
            sentAt: nowIso,
          },
        ]
      : current.emailNotifications;

    const updated: OrderRecord = {
      ...current,
      status: nextStatus,
      paymentStatus,
      isPaused,
      pendingReason: isPaused ? pendingReason : '',
      documentBlobUrl,
      documentPathname,
      documentFileName,
      statusHistory: updatedHistory,
      emailNotifications: updatedEmails,
      updatedAt: nowIso,
    };

    store.orders[idx] = updated;
    if (!Array.isArray(store.activityLogs)) store.activityLogs = [];
    if (documentBlobUrl && documentBlobUrl !== current.documentBlobUrl) {
      store.activityLogs.unshift({
        id: `act-${Date.now()}`,
        actor: user.email,
        action: 'Documento disponibilizado ao cliente',
        target: updated.protocol,
        details: `Arquivo "${documentFileName || 'documento'}" liberado no painel do cliente (${updated.clientEmail}).`,
        timestamp: nowIso,
      });
    }
    saveStore(store);
    res.json({ order: withDownloadPath(updated) });
  });

  app.post('/api/admin/clients', requireAuth, (req, res) => {
    const store = loadStore();
    const nowIso = new Date().toISOString();
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 140) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '';
    if (!fullName || !email) {
      res.status(400).json({ error: 'Nome e e-mail do cliente são obrigatórios.' });
      return;
    }
    const client: ClientRecord = {
      id: `cli-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      fullName,
      email,
      phone: phone || 'Não informado',
      documentNumber: typeof req.body?.documentNumber === 'string' ? req.body.documentNumber.trim().slice(0, 30) : '',
      city: typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : '',
      uf: typeof req.body?.uf === 'string' ? req.body.uf.trim().toUpperCase().slice(0, 2) : '',
      notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.clients.unshift(client);
    saveStore(store);
    res.status(201).json({ client });
  });

  app.put('/api/admin/clients/:id', requireAuth, (req, res) => {
    const store = loadStore();
    const idx = store.clients.findIndex((c) => c.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Cliente não encontrado.' });
      return;
    }
    const current = store.clients[idx];
    const updated: ClientRecord = {
      ...current,
      fullName: typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 140) : current.fullName,
      email: typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : current.email,
      phone: typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : current.phone,
      documentNumber:
        typeof req.body?.documentNumber === 'string'
          ? req.body.documentNumber.trim().slice(0, 30)
          : current.documentNumber,
      city: typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : current.city,
      uf: typeof req.body?.uf === 'string' ? req.body.uf.trim().toUpperCase().slice(0, 2) : current.uf,
      notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : current.notes,
      updatedAt: new Date().toISOString(),
    };
    store.clients[idx] = updated;
    saveStore(store);
    res.json({ client: updated });
  });

  app.post('/api/admin/pricing', requireAuth, requireAdminRole, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser!;
    const store = loadStore();
    const nowIso = new Date().toISOString();

    const uf = typeof req.body?.uf === 'string' ? req.body.uf.trim().toUpperCase().slice(0, 2) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : '';
    const notaryId = typeof req.body?.notaryId === 'string' ? req.body.notaryId.trim().slice(0, 128) : '';
    const serviceId = typeof req.body?.serviceId === 'string' ? req.body.serviceId.trim().slice(0, 128) : '';
    const finalPriceCents = Number(req.body?.finalPriceCents);
    const active = req.body?.active !== false;

    if (!uf || !city || !notaryId || !serviceId || !Number.isFinite(finalPriceCents) || finalPriceCents <= 0) {
      res.status(400).json({ error: 'Dados de precificação inválidos. Informe UF, município, serventia, serviço e valor positivo.' });
      return;
    }

    const service = store.services.find((s) => s.id === serviceId);
    const notary = notaryId === 'ALL_LOCAL' ? null : store.notaries.find((n) => n.id === notaryId);
    if (!service || (notaryId !== 'ALL_LOCAL' && !notary)) {
      res.status(400).json({ error: 'Serviço ou serventia selecionada não existe.' });
      return;
    }

    const rule: PricingRule = {
      id: `prc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      uf,
      city,
      notaryId,
      notaryName: notary ? notary.name : 'Pesquisa Abrangente na Comarca',
      serviceId,
      serviceTitle: service.title,
      finalPriceCents: Math.round(finalPriceCents),
      active,
      updatedBy: user.email,
      updatedAt: nowIso,
    };

    store.pricingRules.unshift(rule);
    store.priceHistory.unshift({
      id: `ph-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      pricingRuleId: rule.id,
      uf: rule.uf,
      city: rule.city,
      notaryName: rule.notaryName,
      serviceTitle: rule.serviceTitle,
      previousPriceCents: 0,
      newPriceCents: rule.finalPriceCents,
      active: rule.active,
      changedBy: user.email,
      changedAt: nowIso,
    });

    saveStore(store);
    res.status(201).json({ pricingRule: rule });
  });

  app.put('/api/admin/pricing/:id', requireAuth, requireAdminRole, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser!;
    const store = loadStore();
    const idx = store.pricingRules.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Regra de preço não encontrada.' });
      return;
    }

    const current = store.pricingRules[idx];
    const nowIso = new Date().toISOString();
    const finalPriceCents =
      req.body?.finalPriceCents !== undefined ? Number(req.body.finalPriceCents) : current.finalPriceCents;
    if (!Number.isFinite(finalPriceCents) || finalPriceCents <= 0) {
      res.status(400).json({ error: 'O preço final deve ser maior que zero.' });
      return;
    }

    const active = typeof req.body?.active === 'boolean' ? req.body.active : current.active;
    const updated: PricingRule = {
      ...current,
      finalPriceCents: Math.round(finalPriceCents),
      active,
      updatedBy: user.email,
      updatedAt: nowIso,
    };

    store.pricingRules[idx] = updated;
    store.priceHistory.unshift({
      id: `ph-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      pricingRuleId: updated.id,
      uf: updated.uf,
      city: updated.city,
      notaryName: updated.notaryName,
      serviceTitle: updated.serviceTitle,
      previousPriceCents: current.finalPriceCents,
      newPriceCents: updated.finalPriceCents,
      active: updated.active,
      changedBy: user.email,
      changedAt: nowIso,
    });

    saveStore(store);
    res.json({ pricingRule: updated });
  });

  app.delete('/api/admin/pricing/:id', requireAuth, requireAdminRole, (req, res) => {
    const store = loadStore();
    const idx = store.pricingRules.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Regra de preço não encontrada.' });
      return;
    }
    store.pricingRules.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/pricing/import', requireAuth, requireAdminRole, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser!;
    const store = loadStore();
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 200) : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'Nenhuma linha válida encontrada para importação.' });
      return;
    }

    let importedCount = 0;
    const nowIso = new Date().toISOString();

    for (const row of rows) {
      const uf = typeof row?.uf === 'string' ? row.uf.trim().toUpperCase().slice(0, 2) : '';
      const city = typeof row?.city === 'string' ? row.city.trim().slice(0, 120) : '';
      const notaryNameInput = typeof row?.notaryName === 'string' ? row.notaryName.trim() : '';
      const serviceTitleInput = typeof row?.serviceTitle === 'string' ? row.serviceTitle.trim() : '';
      const priceReais = Number(String(row?.finalPriceReais ?? '').replace(',', '.'));
      if (!uf || !city || !serviceTitleInput || !Number.isFinite(priceReais) || priceReais <= 0) continue;

      const service = store.services.find(
        (s) => s.title.toLowerCase() === serviceTitleInput.toLowerCase() || s.id === row?.serviceId,
      );
      if (!service) continue;

      const notary = store.notaries.find(
        (n) =>
          n.uf === uf &&
          n.city.toLowerCase() === city.toLowerCase() &&
          (n.name.toLowerCase() === notaryNameInput.toLowerCase() || n.id === row?.notaryId),
      );
      const notaryId = notary ? notary.id : row?.notaryId === 'ALL_LOCAL' ? 'ALL_LOCAL' : '';
      if (!notaryId) continue;

      const priceCents = Math.round(priceReais * 100);
      const existingIdx = store.pricingRules.findIndex(
        (r) => r.uf === uf && r.city.toLowerCase() === city.toLowerCase() && r.notaryId === notaryId && r.serviceId === service.id,
      );

      if (existingIdx >= 0) {
        const prev = store.pricingRules[existingIdx];
        store.pricingRules[existingIdx] = {
          ...prev,
          finalPriceCents: priceCents,
          active: true,
          updatedBy: user.email,
          updatedAt: nowIso,
        };
        store.priceHistory.unshift({
          id: `ph-${Date.now()}-${importedCount}`,
          pricingRuleId: prev.id,
          uf,
          city,
          notaryName: prev.notaryName,
          serviceTitle: service.title,
          previousPriceCents: prev.finalPriceCents,
          newPriceCents: priceCents,
          active: true,
          changedBy: `${user.email} (Lote)`,
          changedAt: nowIso,
        });
      } else {
        const newRule: PricingRule = {
          id: `prc-imp-${Date.now()}-${importedCount}`,
          uf,
          city,
          notaryId,
          notaryName: notary ? notary.name : 'Pesquisa Abrangente na Comarca',
          serviceId: service.id,
          serviceTitle: service.title,
          finalPriceCents: priceCents,
          active: true,
          updatedBy: user.email,
          updatedAt: nowIso,
        };
        store.pricingRules.unshift(newRule);
      }
      importedCount += 1;
    }

    if (!Array.isArray(store.activityLogs)) store.activityLogs = [];
    store.activityLogs.unshift({
      id: `act-${Date.now()}`,
      actor: user.email,
      action: 'Importação em lote de preços',
      target: 'Tabela de Preços',
      details: `${importedCount} regras de preço processadas.`,
      timestamp: nowIso,
    });
    saveStore(store);
    res.json({ importedCount });
  });

  app.post('/api/admin/notaries/import', requireAuth, requireAdminRole, (req, res) => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser!;
    const store = loadStore();
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 300) : [];
    let importedCount = 0;
    const nowIso = new Date().toISOString();

    for (const row of rows) {
      const uf = typeof row?.uf === 'string' ? row.uf.trim().toUpperCase().slice(0, 2) : '';
      const city = typeof row?.city === 'string' ? row.city.trim().slice(0, 120) : '';
      const name = typeof row?.name === 'string' ? row.name.trim().slice(0, 200) : '';
      const cns = typeof row?.cns === 'string' ? row.cns.trim().slice(0, 20) : '';
      const specialtiesRaw = typeof row?.specialties === 'string'
        ? row.specialties.split(';').map((s: string) => s.trim()).filter(Boolean)
        : ['Registro de Imóveis'];

      if (!uf || !city || !name) continue;
      const duplicate = store.notaries.find(
        (n) =>
          (cns && n.cns === cns) ||
          (n.uf === uf && n.city.toLowerCase() === city.toLowerCase() && n.name.toLowerCase() === name.toLowerCase()),
      );
      if (duplicate) continue;

      store.notaries.unshift({
        id: `not-imp-${uf.toLowerCase()}-${Date.now()}-${importedCount}`,
        uf,
        city,
        name,
        cns,
        specialties: specialtiesRaw.slice(0, 6),
        address: typeof row?.address === 'string' ? row.address.trim().slice(0, 250) : '',
        phone: typeof row?.phone === 'string' ? row.phone.trim().slice(0, 40) : '',
        active: true,
        updatedAt: nowIso,
      });
      importedCount += 1;
    }

    if (!Array.isArray(store.activityLogs)) store.activityLogs = [];
    store.activityLogs.unshift({
      id: `act-${Date.now()}`,
      actor: user.email,
      action: 'Importação em lote de serventias',
      target: 'Base Nacional de Cartórios',
      details: `${importedCount} novas serventias importadas sem duplicidade.`,
      timestamp: nowIso,
    });
    saveStore(store);
    res.json({ importedCount });
  });

  app.put('/api/admin/services/:id', requireAuth, requireAdminRole, (req, res) => {
    const store = loadStore();
    const idx = store.services.findIndex((s) => s.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Serviço não encontrado.' });
      return;
    }
    const current = store.services[idx];
    const updated: ServiceItem = {
      ...current,
      title: typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : current.title,
      shortDescription:
        typeof req.body?.shortDescription === 'string'
          ? req.body.shortDescription.trim().slice(0, 360)
          : current.shortDescription,
      purpose: typeof req.body?.purpose === 'string' ? req.body.purpose.trim().slice(0, 600) : current.purpose,
      active: typeof req.body?.active === 'boolean' ? req.body.active : current.active,
      updatedAt: new Date().toISOString(),
    };
    store.services[idx] = updated;
    saveStore(store);
    res.json({ service: updated });
  });

  app.post('/api/admin/notaries', requireAuth, (req, res) => {
    const store = loadStore();
    const uf = typeof req.body?.uf === 'string' ? req.body.uf.trim().toUpperCase().slice(0, 2) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 200) : '';
    const specialties = Array.isArray(req.body?.specialties) ? req.body.specialties.slice(0, 6) : [];
    if (!uf || !city || !name || specialties.length === 0) {
      res.status(400).json({ error: 'Preencha UF, município, nome e ao menos uma especialidade.' });
      return;
    }
    const notary: NotaryOffice = {
      id: `not-${uf.toLowerCase()}-${Date.now()}`,
      uf,
      city,
      name,
      cns: typeof req.body?.cns === 'string' ? req.body.cns.trim().slice(0, 20) : '',
      specialties,
      address: typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 250) : '',
      phone: typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '',
      active: req.body?.active !== false,
      updatedAt: new Date().toISOString(),
    };
    store.notaries.unshift(notary);
    saveStore(store);
    res.status(201).json({ notary });
  });

  app.put('/api/admin/notaries/:id', requireAuth, (req, res) => {
    const store = loadStore();
    const idx = store.notaries.findIndex((n) => n.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Serventia não encontrada.' });
      return;
    }
    const current = store.notaries[idx];
    const updated: NotaryOffice = {
      ...current,
      uf: typeof req.body?.uf === 'string' ? req.body.uf.trim().toUpperCase().slice(0, 2) : current.uf,
      city: typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : current.city,
      name: typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 200) : current.name,
      cns: typeof req.body?.cns === 'string' ? req.body.cns.trim().slice(0, 20) : current.cns,
      specialties: Array.isArray(req.body?.specialties) && req.body.specialties.length > 0
        ? req.body.specialties.slice(0, 6)
        : current.specialties,
      address: typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 250) : current.address,
      phone: typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : current.phone,
      active: typeof req.body?.active === 'boolean' ? req.body.active : current.active,
      updatedAt: new Date().toISOString(),
    };
    store.notaries[idx] = updated;
    saveStore(store);
    res.json({ notary: updated });
  });

  app.post('/api/admin/highlights', requireAuth, (req, res) => {
    const store = loadStore();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
    const displayOrder = Number(req.body?.displayOrder ?? store.siteHighlights.length + 1);
    const active = req.body?.active !== false;
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim().slice(0, 600) : '';
    const imagePathname =
      typeof req.body?.imagePathname === 'string' ? req.body.imagePathname.trim().slice(0, 300) : '';

    if (!title || !description) {
      res.status(400).json({ error: 'Informe título e descrição para o Ponto Importante.' });
      return;
    }
    if (!isValidUrlOrEmpty(imageUrl)) {
      res.status(400).json({ error: 'URL de imagem inválida.' });
      return;
    }

    const highlight: SiteHighlight = {
      id: `hl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      description,
      displayOrder: Number.isFinite(displayOrder) ? displayOrder : 1,
      active,
      imageUrl,
      imagePathname,
      updatedAt: new Date().toISOString(),
    };
    store.siteHighlights.push(highlight);
    saveStore(store);
    res.status(201).json({ highlight });
  });

  app.put('/api/admin/highlights/:id', requireAuth, (req, res) => {
    const store = loadStore();
    const idx = store.siteHighlights.findIndex((h) => h.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Ponto Importante não encontrado.' });
      return;
    }
    const current = store.siteHighlights[idx];
    const imageUrl =
      typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim().slice(0, 600) : current.imageUrl;
    if (!isValidUrlOrEmpty(imageUrl)) {
      res.status(400).json({ error: 'URL de imagem inválida.' });
      return;
    }

    const updated: SiteHighlight = {
      ...current,
      title: typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : current.title,
      description:
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 1000)
          : current.description,
      displayOrder:
        req.body?.displayOrder !== undefined && Number.isFinite(Number(req.body.displayOrder))
          ? Number(req.body.displayOrder)
          : current.displayOrder,
      active: typeof req.body?.active === 'boolean' ? req.body.active : current.active,
      imageUrl,
      imagePathname:
        typeof req.body?.imagePathname === 'string'
          ? req.body.imagePathname.trim().slice(0, 300)
          : current.imagePathname,
      updatedAt: new Date().toISOString(),
    };
    store.siteHighlights[idx] = updated;
    saveStore(store);
    res.json({ highlight: updated });
  });

  app.delete('/api/admin/highlights/:id', requireAuth, async (req, res) => {
    const store = loadStore();
    const idx = store.siteHighlights.findIndex((h) => h.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Ponto Importante não encontrado.' });
      return;
    }
    const removed = store.siteHighlights[idx];
    store.siteHighlights.splice(idx, 1);
    saveStore(store);

    if (removed.imageUrl.startsWith('https://') && process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        await del(removed.imageUrl, { token: process.env.BLOB_READ_WRITE_TOKEN });
      } catch (err) {
        console.warn('Aviso ao limpar imagem no Vercel Blob:', err);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/operators', requireAuth, requireAdminRole, (req, res) => {
    const store = loadStore();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role === 'administrador' ? 'administrador' : 'operador';

    if (!name || !email || password.length < 6) {
      res.status(400).json({ error: 'Informe nome, e-mail e senha com no mínimo 6 caracteres.' });
      return;
    }
    if (store.operators.some((op) => op.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'Já existe um usuário cadastrado com este e-mail.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const op: OperatorUser = {
      id: `op-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      email,
      role,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const cred = hashPassword(password);
    store.operators.push(op);
    store.operatorCredentials.push({ id: op.id, email, ...cred });
    saveStore(store);
    res.status(201).json({ operator: op });
  });

  app.put('/api/admin/operators/:id', requireAuth, requireAdminRole, (req, res) => {
    const store = loadStore();
    const idx = store.operators.findIndex((o) => o.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Operador não encontrado.' });
      return;
    }
    const current = store.operators[idx];
    const updated: OperatorUser = {
      ...current,
      name: typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : current.name,
      role: req.body?.role === 'administrador' || req.body?.role === 'operador' ? req.body.role : current.role,
      active: typeof req.body?.active === 'boolean' ? req.body.active : current.active,
      updatedAt: new Date().toISOString(),
    };
    store.operators[idx] = updated;
    saveStore(store);
    res.json({ operator: updated });
  });

  // Always return JSON for unknown /api routes (never HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota de API não encontrada.' });
  });

  // Global JSON error handler for /api routes
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('Erro na API CERTI:', err);
      if (res.headersSent) return;
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro interno no servidor da API CERTI.',
      });
    },
  );

  return app;
}
