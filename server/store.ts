import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { get, put } from '@vercel/blob';
import {
  SEED_CLIENTS,
  SEED_NOTARIES,
  SEED_OPERATORS,
  SEED_ORDERS,
  SEED_PRICE_HISTORY,
  SEED_PRICING_RULES,
  SEED_SERVICES,
  SEED_SITE_HIGHLIGHTS,
} from '../src/data/seedCatalog.js';
import type {
  ActivityLogEntry,
  ClientRecord,
  NotaryOffice,
  OperatorUser,
  OrderRecord,
  PriceHistoryEntry,
  PricingRule,
  ServiceItem,
  SiteHighlight,
} from '../src/types/certi.js';

export interface StoredOperatorCredential {
  id: string;
  email: string;
  salt: string;
  hash: string;
}

export interface StoredClientCredential {
  id: string;
  email: string;
  salt: string;
  hash: string;
}

export interface CertiDatabaseState {
  services: ServiceItem[];
  notaries: NotaryOffice[];
  pricingRules: PricingRule[];
  priceHistory: PriceHistoryEntry[];
  siteHighlights: SiteHighlight[];
  clients: ClientRecord[];
  orders: OrderRecord[];
  operators: OperatorUser[];
  operatorCredentials: StoredOperatorCredential[];
  clientCredentials: StoredClientCredential[];
  activityLogs: ActivityLogEntry[];
}

const IS_VERCEL = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.cwd().startsWith('/var/task'),
);
const DATA_DIR = IS_VERCEL
  ? path.join('/tmp', '.certi-data')
  : path.resolve(process.cwd(), '.certi-data');
const DOCS_DIR = path.resolve(DATA_DIR, 'documents');
const DATA_FILE = path.join(DATA_DIR, 'certi-store.json');
const BLOB_STORE_PATH = 'certi-system/certi-store.json';

export function saveLocalDocumentFile(
  fileName: string,
  contentType: string,
  buffer: Buffer,
): { id: string; pathname: string } {
  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }
  const safeId = `doc-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const safeBase = path.basename(fileName || 'documento.pdf').replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 80);
  const binPath = path.resolve(DOCS_DIR, `${safeId}.bin`);
  const metaPath = path.resolve(DOCS_DIR, `${safeId}.json`);
  if (!binPath.startsWith(DOCS_DIR + path.sep) || !metaPath.startsWith(DOCS_DIR + path.sep)) {
    throw new Error('Caminho de armazenamento inválido.');
  }
  fs.writeFileSync(binPath, buffer);
  fs.writeFileSync(
    metaPath,
    JSON.stringify({ fileName: safeBase, contentType: contentType || 'application/octet-stream' }),
    'utf8',
  );
  return { id: safeId, pathname: `local-documents/${safeId}-${safeBase}` };
}

export function readLocalDocumentFile(
  docId: string,
): { buffer: Buffer; fileName: string; contentType: string } | null {
  if (!/^doc-[0-9]+-[a-f0-9]+$/i.test(docId)) {
    return null;
  }
  const binPath = path.resolve(DOCS_DIR, `${docId}.bin`);
  const metaPath = path.resolve(DOCS_DIR, `${docId}.json`);
  if (!binPath.startsWith(DOCS_DIR + path.sep) || !metaPath.startsWith(DOCS_DIR + path.sep)) {
    return null;
  }
  if (!fs.existsSync(binPath)) return null;
  let fileName = 'documento.pdf';
  let contentType = 'application/octet-stream';
  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        fileName?: string;
        contentType?: string;
      };
      if (meta.fileName) fileName = meta.fileName;
      if (meta.contentType) contentType = meta.contentType;
    } catch {
      // Use fallback metadata
    }
  }
  return { buffer: fs.readFileSync(binPath), fileName, contentType };
}

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function computeTrackingHash(protocol: string, email: string): string {
  const normalized = `${protocol.trim().toUpperCase()}:${email.trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function ensureMasterAdmin(state: CertiDatabaseState): CertiDatabaseState {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@x.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin4321';

  const hasOp = state.operators.some((o) => o.id === 'op-admin-master' || o.email.toLowerCase() === adminEmail);
  if (!hasOp) {
    state.operators.unshift({
      id: 'op-admin-master',
      name: 'Administrador CERTI',
      email: adminEmail,
      role: 'administrador',
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  const credIdx = state.operatorCredentials.findIndex(
    (c) => c.id === 'op-admin-master' || c.email.toLowerCase() === adminEmail,
  );
  if (credIdx < 0 || process.env.ADMIN_EMAIL || process.env.ADMIN_PASSWORD) {
    const cred = hashPassword(adminPassword);
    const entry: StoredOperatorCredential = {
      id: 'op-admin-master',
      email: adminEmail,
      salt: cred.salt,
      hash: cred.hash,
    };
    if (credIdx >= 0) {
      state.operatorCredentials[credIdx] = entry;
    } else {
      state.operatorCredentials.unshift(entry);
    }
  }

  if (!Array.isArray(state.clientCredentials)) {
    state.clientCredentials = [];
  }

  for (const demoClient of SEED_CLIENTS) {
    const emailLower = demoClient.email.toLowerCase();
    if (!state.clients.some((c) => c.email.toLowerCase() === emailLower)) {
      state.clients.push({ ...demoClient });
    }
    if (!state.clientCredentials.some((c) => c.email.toLowerCase() === emailLower)) {
      const cred = hashPassword('cliente123');
      state.clientCredentials.push({
        id: demoClient.id,
        email: emailLower,
        salt: cred.salt,
        hash: cred.hash,
      });
    }
  }

  return state;
}

function buildInitialState(): CertiDatabaseState {
  const seededOrders = SEED_ORDERS.map((ord) => ({
    ...ord,
    trackingHash: computeTrackingHash(ord.protocol, ord.clientEmail),
  }));

  const defaultAdminSalt = crypto.randomBytes(16).toString('hex');
  const defaultAdminCred = hashPassword(process.env.ADMIN_PASSWORD || 'admin4321', defaultAdminSalt);
  const defaultOperatorCred = hashPassword('certi2026');

  return ensureMasterAdmin({
    services: [...SEED_SERVICES],
    notaries: [...SEED_NOTARIES],
    pricingRules: [...SEED_PRICING_RULES],
    priceHistory: [...SEED_PRICE_HISTORY],
    siteHighlights: [...SEED_SITE_HIGHLIGHTS],
    clients: [...SEED_CLIENTS],
    orders: seededOrders,
    operators: [...SEED_OPERATORS],
    operatorCredentials: [
      {
        id: 'op-admin-master',
        email: (process.env.ADMIN_EMAIL || 'admin@x.com').toLowerCase(),
        salt: defaultAdminCred.salt,
        hash: defaultAdminCred.hash,
      },
      {
        id: 'op-operador-1',
        email: 'camila.operacoes@certi.com.br',
        salt: defaultOperatorCred.salt,
        hash: defaultOperatorCred.hash,
      },
    ],
    clientCredentials: [],
    activityLogs: [
      {
        id: 'act-init-1',
        actor: 'Sistema CERTI',
        action: 'Inicialização da base nacional',
        target: 'Catálogo e Serventias',
        details: 'Base nacional de cartórios, serviços e tabela de preços iniciais carregadas.',
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

let memoryState: CertiDatabaseState | null = null;
let blobHydrated = false;
let blobPrivateSupported = true;
let lastBlobSyncAt = 0;

export async function ensureStoreHydrated(force = false): Promise<void> {
  if (!IS_VERCEL || !process.env.BLOB_READ_WRITE_TOKEN || !blobPrivateSupported) {
    if (memoryState && blobHydrated) return;
    loadStore();
    blobHydrated = true;
    return;
  }

  const now = Date.now();
  if (!force && memoryState && blobHydrated && now - lastBlobSyncAt < 2000) {
    return;
  }

  blobHydrated = true;
  lastBlobSyncAt = now;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await get(BLOB_STORE_PATH, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    clearTimeout(timer);
    if (res && res.statusCode === 200 && res.stream) {
      const text = await new Response(res.stream).text();
      const parsed = JSON.parse(text) as CertiDatabaseState;
      if (parsed && Array.isArray(parsed.services) && Array.isArray(parsed.notaries)) {
        memoryState = ensureMasterAdmin(parsed);
        writeLocalFile(memoryState);
        return;
      }
    }
  } catch {
    // Fallback cleanly to local /tmp or seed state
  }

  loadStore();
}

function writeLocalFile(state: CertiDatabaseState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.warn('Aviso ao gravar cache local do store:', err);
  }
}

export function loadStore(): CertiDatabaseState {
  if (memoryState) return memoryState;

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as CertiDatabaseState;
      if (parsed && Array.isArray(parsed.services) && Array.isArray(parsed.notaries)) {
        memoryState = ensureMasterAdmin(parsed);
        return memoryState;
      }
    }
  } catch (err) {
    console.warn('Falha ao carregar store local, recriando seed inicial:', err);
  }

  memoryState = buildInitialState();
  writeLocalFile(memoryState);
  return memoryState;
}

export async function saveStore(state: CertiDatabaseState): Promise<void> {
  memoryState = ensureMasterAdmin(state);
  writeLocalFile(memoryState);
  lastBlobSyncAt = Date.now();

  if (IS_VERCEL && process.env.BLOB_READ_WRITE_TOKEN && blobPrivateSupported) {
    const payload = JSON.stringify(memoryState);
    try {
      await put(BLOB_STORE_PATH, payload, {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: true,
        token: process.env.BLOB_READ_WRITE_TOKEN,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      if (msg.includes('public')) {
        // Never persist credentials/PII into a public blob store
        blobPrivateSupported = false;
      }
    }
  }
}
