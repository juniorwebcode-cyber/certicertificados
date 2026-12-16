import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase.ts';
import type {
  ClientRecord,
  NotaryOffice,
  OperatorUser,
  OrderRecord,
  PriceHistoryEntry,
  PricingRule,
  ServiceItem,
  SiteHighlight,
} from '../types/certi.ts';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128) || `id_${Date.now()}`;
}

export async function fetchPublicCatalogFromFirestore(): Promise<{
  services: ServiceItem[];
  notaries: NotaryOffice[];
  pricingRules: PricingRule[];
  siteHighlights: SiteHighlight[];
} | null> {
  try {
    const [svcSnap, notSnap, prcSnap, hlSnap] = await Promise.all([
      getDocs(query(collection(db, 'services'), limit(50))),
      getDocs(query(collection(db, 'notaries'), limit(200))),
      getDocs(query(collection(db, 'pricingRules'), limit(200))),
      getDocs(query(collection(db, 'siteHighlights'), limit(50))),
    ]);

    if (svcSnap.empty && notSnap.empty && prcSnap.empty) {
      return null;
    }

    return {
      services: svcSnap.docs.map((d) => d.data() as ServiceItem),
      notaries: notSnap.docs.map((d) => d.data() as NotaryOffice),
      pricingRules: prcSnap.docs.map((d) => d.data() as PricingRule),
      siteHighlights: hlSnap.docs.map((d) => d.data() as SiteHighlight),
    };
  } catch (error) {
    // Public read errors should be surfaced cleanly via handleFirestoreError
    handleFirestoreError(error, OperationType.LIST, 'services');
  }
}

export async function syncAdminDatasetToFirestore(payload: {
  services: ServiceItem[];
  notaries: NotaryOffice[];
  pricingRules: PricingRule[];
  priceHistory: PriceHistoryEntry[];
  siteHighlights: SiteHighlight[];
  clients: ClientRecord[];
  orders: OrderRecord[];
  operators: OperatorUser[];
}): Promise<number> {
  if (!auth.currentUser) {
    throw new Error('Autentique-se com Google Firebase antes de sincronizar na nuvem.');
  }

  let written = 0;

  try {
    for (const s of payload.services.slice(0, 30)) {
      const id = sanitizeId(s.id);
      await setDoc(doc(db, 'services', id), {
        id,
        slug: s.slug.slice(0, 128),
        title: s.title.slice(0, 160),
        shortDescription: s.shortDescription.slice(0, 360),
        fullDescription: (s.fullDescription || '').slice(0, 1200),
        purpose: s.purpose.slice(0, 600),
        category: (s.category || 'Registro de Imóveis').slice(0, 80),
        requiresNotary: Boolean(s.requiresNotary),
        allowsRegistrationNumber: Boolean(s.allowsRegistrationNumber),
        active: Boolean(s.active),
        sortOrder: Number(s.sortOrder) || 1,
        baseTurnaroundNote: (s.baseTurnaroundNote || '').slice(0, 200),
        compatibleSpecialties: s.compatibleSpecialties.slice(0, 6),
        updatedAt: serverTimestamp(),
      });
      written += 1;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'services');
  }

  try {
    for (const n of payload.notaries.slice(0, 80)) {
      const id = sanitizeId(n.id);
      await setDoc(doc(db, 'notaries', id), {
        id,
        uf: n.uf.slice(0, 2).toUpperCase(),
        city: n.city.slice(0, 120),
        name: n.name.slice(0, 200),
        cns: (n.cns || '').slice(0, 20),
        specialties: n.specialties.slice(0, 6),
        address: (n.address || '').slice(0, 250),
        phone: (n.phone || '').slice(0, 40),
        active: Boolean(n.active),
        updatedAt: serverTimestamp(),
      });
      written += 1;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'notaries');
  }

  try {
    for (const p of payload.pricingRules.slice(0, 100)) {
      const id = sanitizeId(p.id);
      await setDoc(doc(db, 'pricingRules', id), {
        id,
        uf: p.uf.slice(0, 2).toUpperCase(),
        city: p.city.slice(0, 120),
        notaryId: p.notaryId.slice(0, 128),
        notaryName: p.notaryName.slice(0, 200),
        serviceId: p.serviceId.slice(0, 128),
        serviceTitle: p.serviceTitle.slice(0, 160),
        finalPriceCents: Math.max(1, Math.round(p.finalPriceCents)),
        active: Boolean(p.active),
        updatedBy: (p.updatedBy || auth.currentUser.email || 'admin').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      written += 1;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'pricingRules');
  }

  try {
    for (const h of payload.siteHighlights.slice(0, 30)) {
      const id = sanitizeId(h.id);
      await setDoc(doc(db, 'siteHighlights', id), {
        id,
        title: h.title.slice(0, 140),
        description: h.description.slice(0, 1000),
        displayOrder: Number(h.displayOrder) || 1,
        active: Boolean(h.active),
        imageUrl: (h.imageUrl || '').slice(0, 600),
        imagePathname: (h.imagePathname || '').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      written += 1;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteHighlights');
  }

  try {
    for (const o of payload.orders.slice(0, 50)) {
      const id = sanitizeId(o.id);
      await setDoc(doc(db, 'orders', id), {
        id,
        protocol: o.protocol.slice(0, 40),
        trackingHash: o.trackingHash,
        serviceId: o.serviceId.slice(0, 128),
        serviceTitle: o.serviceTitle.slice(0, 160),
        uf: o.uf.slice(0, 2),
        city: o.city.slice(0, 120),
        notaryId: (o.notaryId || '').slice(0, 128),
        notaryName: (o.notaryName || '').slice(0, 200),
        pricingRuleId: (o.pricingRuleId || '').slice(0, 128),
        priceCents: Math.max(1, Math.round(o.priceCents)),
        requestMode: o.requestMode,
        registrationNumber: (o.registrationNumber || '').slice(0, 60),
        propertyAddress: (o.propertyAddress || '').slice(0, 300),
        propertyNotes: (o.propertyNotes || '').slice(0, 800),
        clientName: o.clientName.slice(0, 140),
        clientEmail: o.clientEmail.slice(0, 160),
        clientPhone: (o.clientPhone || '').slice(0, 40),
        clientDocument: (o.clientDocument || '').slice(0, 30),
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        status: o.status,
        estimatedDeadlineLabel: o.estimatedDeadlineLabel.slice(0, 80),
        estimatedHours: o.estimatedHours || 4,
        isPaused: Boolean(o.isPaused),
        pendingReason: (o.pendingReason || '').slice(0, 400),
        documentBlobUrl: (o.documentBlobUrl || '').slice(0, 600),
        documentPathname: (o.documentPathname || '').slice(0, 300),
        documentFileName: (o.documentFileName || '').slice(0, 200),
        statusHistory: o.statusHistory.slice(0, 30),
        emailNotifications: o.emailNotifications.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'orderTracking', o.trackingHash), {
        trackingHash: o.trackingHash,
        protocol: o.protocol.slice(0, 40),
        serviceTitle: o.serviceTitle.slice(0, 160),
        uf: o.uf.slice(0, 2),
        city: o.city.slice(0, 120),
        notaryName: (o.notaryName || '').slice(0, 200),
        requestMode: o.requestMode,
        priceCents: Math.max(1, Math.round(o.priceCents)),
        paymentMethod: o.paymentMethod,
        status: o.status,
        estimatedDeadlineLabel: o.estimatedDeadlineLabel.slice(0, 80),
        isPaused: Boolean(o.isPaused),
        pendingReason: (o.pendingReason || '').slice(0, 400),
        documentAvailable: Boolean(o.documentBlobUrl),
        documentFileName: (o.documentFileName || '').slice(0, 200),
        documentDownloadPath: '',
        statusHistory: o.statusHistory.slice(0, 30),
        emailNotifications: o.emailNotifications.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      written += 2;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'orders');
  }

  return written;
}
