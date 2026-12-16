import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  Cloud,
  DollarSign,
  Download,
  FileText,
  FolderOpen,
  History,
  Image as ImageIcon,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { BRAZILIAN_STATES } from '../data/seedCatalog.ts';
import {
  auth,
  firebaseProjectInfo,
  signInWithGoogleFirebase,
  signOutFirebase,
} from '../firebase.ts';
import { syncAdminDatasetToFirestore } from '../services/firestoreSync.ts';
import type {
  ActivityLogEntry,
  AuthUser,
  BlobFileRecord,
  ClientRecord,
  NotaryOffice,
  NotarySpecialty,
  OperatorUser,
  OrderRecord,
  OrderStatus,
  PriceHistoryEntry,
  PricingRule,
  ServiceItem,
  SiteHighlight,
} from '../types/certi.ts';
import {
  ORDER_STATUS_META,
  formatCurrencyBRL,
  formatDateTimeBR,
} from '../utils/businessTime.ts';
import { safeJsonResponse } from '../utils/http.ts';

interface AdminDashboardProps {
  token: string;
  user: AuthUser;
  onLogout: () => void;
  onSessionExpired?: () => void;
  onDataUpdated: () => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'clients'
  | 'pricing'
  | 'notaries'
  | 'highlights'
  | 'operators'
  | 'blobs_manual';

const ALL_SPECIALTIES: NotarySpecialty[] = [
  'Registro de Imóveis',
  'Tabelionato de Notas',
  'Ofícios de Protesto',
  'Registro Civil das Pessoas Naturais',
  'Registro de Títulos e Documentos e RCPJ',
];

export function AdminDashboard({
  token,
  user,
  onLogout,
  onSessionExpired,
  onDataUpdated,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [notaries, setNotaries] = useState<NotaryOffice[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryEntry[]>([]);
  const [siteHighlights, setSiteHighlights] = useState<SiteHighlight[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [operators, setOperators] = useState<OperatorUser[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [metrics, setMetrics] = useState({
    totalOrders: 0,
    confirmedOrders: 0,
    deliveredOrders: 0,
    pausedOrders: 0,
    totalRevenueCents: 0,
  });

  // Vercel Blob status & list
  const [blobConfigured, setBlobConfigured] = useState<boolean>(false);
  const [blobFiles, setBlobFiles] = useState<BlobFileRecord[]>([]);
  const [uploadingBlob, setUploadingBlob] = useState(false);

  // Firebase Auth & Cloud Sync state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [syncingFirestore, setSyncingFirestore] = useState(false);

  // Filters & Selections
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [orderNextStatus, setOrderNextStatus] = useState<OrderStatus>('em_processamento');
  const [orderNote, setOrderNote] = useState('');
  const [orderPaused, setOrderPaused] = useState(false);
  const [orderPendingReason, setOrderPendingReason] = useState('');

  // New Manual Order Form
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [newOrdServiceId, setNewOrdServiceId] = useState('');
  const [newOrdUf, setNewOrdUf] = useState('RJ');
  const [newOrdCity, setNewOrdCity] = useState('Rio de Janeiro');
  const [newOrdNotaryId, setNewOrdNotaryId] = useState('');
  const [newOrdMode, setNewOrdMode] = useState<'matricula' | 'endereco'>('matricula');
  const [newOrdMatricula, setNewOrdMatricula] = useState('');
  const [newOrdAddress, setNewOrdAddress] = useState('');
  const [newOrdClientName, setNewOrdClientName] = useState('');
  const [newOrdClientEmail, setNewOrdClientEmail] = useState('');
  const [newOrdClientPhone, setNewOrdClientPhone] = useState('');
  const [newOrdPriceReais, setNewOrdPriceReais] = useState('249.00');

  // Client Form
  const [clientSearch, setClientSearch] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientDoc, setNewClientDoc] = useState('');
  const [newClientUf, setNewClientUf] = useState('RJ');
  const [newClientCity, setNewClientCity] = useState('');

  // Pricing Form
  const [prcUf, setPrcUf] = useState('RJ');
  const [prcCity, setPrcCity] = useState('Rio de Janeiro');
  const [prcNotaryId, setPrcNotaryId] = useState('');
  const [prcServiceId, setPrcServiceId] = useState('');
  const [prcPriceReais, setPrcPriceReais] = useState('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');
  const [csvPricingText, setCsvPricingText] = useState('');

  // Notaries Form
  const [notarySearch, setNotarySearch] = useState('');
  const [notaryUfFilter, setNotaryUfFilter] = useState('');
  const [editingNotary, setEditingNotary] = useState<NotaryOffice | null>(null);
  const [newNotaryUf, setNewNotaryUf] = useState('RJ');
  const [newNotaryCity, setNewNotaryCity] = useState('');
  const [newNotaryName, setNewNotaryName] = useState('');
  const [newNotaryCns, setNewNotaryCns] = useState('');
  const [newNotaryAddress, setNewNotaryAddress] = useState('');
  const [newNotaryPhone, setNewNotaryPhone] = useState('');
  const [newNotarySpecs, setNewNotarySpecs] = useState<NotarySpecialty[]>(['Registro de Imóveis']);
  const [csvNotaryText, setCsvNotaryText] = useState('');

  // Pontos Importantes Form
  const [hlId, setHlId] = useState<string | null>(null);
  const [hlTitle, setHlTitle] = useState('');
  const [hlDesc, setHlDesc] = useState('');
  const [hlOrder, setHlOrder] = useState('1');
  const [hlActive, setHlActive] = useState(true);
  const [hlImageUrl, setHlImageUrl] = useState('');
  const [hlImagePath, setHlImagePath] = useState('');

  // Operator Form
  const [opName, setOpName] = useState('');
  const [opEmail, setOpEmail] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [opRole, setOpRole] = useState<'administrador' | 'operador'>('operador');

  const isAdministrator = user.role === 'administrador';

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 6000);
  }, []);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token],
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const dashRes = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (dashRes.status === 401) {
        if (onSessionExpired) {
          onSessionExpired();
          return;
        }
        throw new Error(
          'Sessão administrativa expirada ou reiniciada no servidor. Clique em "Sair do Painel" e faça login novamente.',
        );
      }

      const data = await safeJsonResponse<{
        services?: ServiceItem[];
        notaries?: NotaryOffice[];
        pricingRules?: PricingRule[];
        priceHistory?: PriceHistoryEntry[];
        siteHighlights?: SiteHighlight[];
        clients?: ClientRecord[];
        orders?: OrderRecord[];
        operators?: OperatorUser[];
        activityLogs?: ActivityLogEntry[];
        blobConfigured?: boolean;
        metrics?: typeof metrics;
      }>(dashRes, 'Falha ao carregar painel administrativo.');
      setServices(data.services || []);
      setNotaries(data.notaries || []);
      setPricingRules(data.pricingRules || []);
      setPriceHistory(data.priceHistory || []);
      setSiteHighlights(data.siteHighlights || []);
      setClients(data.clients || []);
      setOrders(data.orders || []);
      setOperators(data.operators || []);
      setActivityLogs(data.activityLogs || []);
      setMetrics(
        data.metrics || {
          totalOrders: 0,
          confirmedOrders: 0,
          deliveredOrders: 0,
          pausedOrders: 0,
          totalRevenueCents: 0,
        },
      );

      if (data.services && data.services.length > 0 && !prcServiceId) {
        setPrcServiceId(data.services[0].id);
        setNewOrdServiceId(data.services[0].id);
      }

      const isBlobConfigured = Boolean(data.blobConfigured);
      setBlobConfigured(isBlobConfigured);
      if (isBlobConfigured) {
        const listRes = await fetch('/api/blob/list', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (listRes.ok) {
          const bl = await safeJsonResponse<{ blobs?: BlobFileRecord[] }>(listRes).catch(() => ({
            blobs: [],
          }));
          setBlobFiles(bl.blobs || []);
        }
      } else {
        setBlobFiles([]);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }, [token, prcServiceId, onSessionExpired, showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return unsub;
  }, []);

  // Upload strictly via Vercel Blob Storage
  const uploadToVercelBlob = async (
    file: File,
    folder: 'highlights' | 'documents' | 'general',
  ): Promise<{ url: string; pathname: string }> => {
    setUploadingBlob(true);
    try {
      const buf = await file.arrayBuffer();
      const response = await fetch('/api/blob/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
          'x-file-name': encodeURIComponent(file.name),
          'x-content-type': file.type || 'application/octet-stream',
          'x-folder': folder,
          'x-access': folder === 'highlights' ? 'public' : 'private',
        },
        body: buf,
      });
      const data = await safeJsonResponse<{ url: string; pathname: string }>(
        response,
        'Falha no upload via Vercel Blob Storage.',
      );
      return { url: data.url, pathname: data.pathname };
    } finally {
      setUploadingBlob(false);
    }
  };

  // Firebase Cloud Auth + Sync
  const handleConnectGoogleAndSync = async () => {
    try {
      let current = firebaseUser;
      if (!current) {
        const cred = await signInWithGoogleFirebase();
        current = cred.user;
      }
      setSyncingFirestore(true);
      const count = await syncAdminDatasetToFirestore({
        services,
        notaries,
        pricingRules,
        priceHistory,
        siteHighlights,
        clients,
        orders,
        operators,
      });
      showToast(
        'success',
        `Sincronização com Cloud Firestore concluída (${count} documentos atualizados no projeto ${firebaseProjectInfo.projectId}).`,
      );
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Não foi possível sincronizar com o Firebase.';
      let friendlyMsg = rawMsg;
      if (rawMsg.includes('auth/unauthorized-domain')) {
        friendlyMsg =
          'Domínio ainda não autorizado no Firebase Authentication. Adicione este domínio Vercel em Firebase Console > Authentication > Settings > Authorized domains.';
      } else if (rawMsg.includes('auth/popup-closed-by-user')) {
        friendlyMsg = 'Login com Google cancelado antes da conclusão.';
      }
      showToast('error', friendlyMsg);
    } finally {
      setSyncingFirestore(false);
    }
  };

  // Order handlers
  const selectOrderForEdit = (ord: OrderRecord) => {
    setSelectedOrder(ord);
    setOrderNextStatus(ord.status);
    setOrderPaused(ord.isPaused);
    setOrderPendingReason(ord.pendingReason || '');
    setOrderNote('');
  };

  const handleSaveOrderUpdate = async () => {
    if (!selectedOrder) return;
    try {
      const response = await fetch(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          status: orderNextStatus,
          note: orderNote,
          isPaused: orderPaused,
          pendingReason: orderPendingReason,
        }),
      });
      const data = await safeJsonResponse<{ order: OrderRecord }>(
        response,
        'Erro ao atualizar pedido.',
      );
      setSelectedOrder(data.order);
      setOrderNote('');
      await loadDashboard();
      showToast('success', `Pedido ${selectedOrder.protocol} atualizado.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar pedido.');
    }
  };

  const handleUploadOrderDocument = async (file: File) => {
    if (!selectedOrder) return;
    try {
      const blob = await uploadToVercelBlob(file, 'documents');
      const response = await fetch(`/api/admin/orders/${selectedOrder.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'documento_disponibilizado',
          note: `Documento "${file.name}" enviado via Vercel Blob Storage e disponibilizado ao cliente.`,
          documentBlobUrl: blob.url,
          documentPathname: blob.pathname,
          documentFileName: file.name,
          isPaused: false,
        }),
      });
      const data = await safeJsonResponse<{ order: OrderRecord }>(
        response,
        'Erro ao vincular documento ao pedido.',
      );
      setSelectedOrder(data.order);
      await loadDashboard();
      showToast('success', `Certidão "${file.name}" salva no Vercel Blob e liberada para o cliente.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro no upload do documento.');
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceCents = Math.round(Number(newOrdPriceReais.replace(',', '.')) * 100);
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          serviceId: newOrdServiceId,
          uf: newOrdUf,
          city: newOrdCity,
          notaryId: newOrdNotaryId,
          requestMode: newOrdMode,
          registrationNumber: newOrdMatricula,
          propertyAddress: newOrdAddress,
          clientName: newOrdClientName,
          clientEmail: newOrdClientEmail,
          clientPhone: newOrdClientPhone,
          priceCents,
          paymentStatus: 'confirmado',
        }),
      });
      const data = await safeJsonResponse<{ order: OrderRecord }>(
        response,
        'Erro ao cadastrar pedido.',
      );
      setShowNewOrder(false);
      setNewOrdClientName('');
      setNewOrdClientEmail('');
      setNewOrdClientPhone('');
      setNewOrdMatricula('');
      setNewOrdAddress('');
      await loadDashboard();
      showToast('success', `Pedido manual ${data.order.protocol} cadastrado.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao cadastrar pedido.');
    }
  };

  // Clients handlers
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/admin/clients', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          fullName: newClientName,
          email: newClientEmail,
          phone: newClientPhone,
          documentNumber: newClientDoc,
          uf: newClientUf,
          city: newClientCity,
        }),
      });
      await safeJsonResponse(response, 'Erro ao cadastrar cliente.');
      setNewClientName('');
      setNewClientEmail('');
      setNewClientPhone('');
      setNewClientDoc('');
      setNewClientCity('');
      await loadDashboard();
      showToast('success', 'Cliente cadastrado com sucesso.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao cadastrar cliente.');
    }
  };

  // Pricing handlers
  const prcCities = useMemo(() => {
    const s = new Set(notaries.filter((n) => n.uf === prcUf).map((n) => n.city));
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [notaries, prcUf]);

  useEffect(() => {
    if (prcCities.length > 0 && !prcCities.includes(prcCity)) {
      setPrcCity(prcCities[0]);
    }
  }, [prcCities, prcCity]);

  const prcNotariesInCity = useMemo(
    () => notaries.filter((n) => n.uf === prcUf && n.city === prcCity),
    [notaries, prcUf, prcCity],
  );

  useEffect(() => {
    if (prcNotariesInCity.length > 0 && !prcNotariesInCity.some((n) => n.id === prcNotaryId)) {
      setPrcNotaryId(prcNotariesInCity[0].id);
    }
  }, [prcNotariesInCity, prcNotaryId]);

  const handleCreatePricingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.round(Number(prcPriceReais.replace(',', '.')) * 100);
    try {
      const response = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          uf: prcUf,
          city: prcCity,
          notaryId: prcNotaryId || 'ALL_LOCAL',
          serviceId: prcServiceId,
          finalPriceCents: cents,
          active: true,
        }),
      });
      await safeJsonResponse(response, 'Erro ao cadastrar preço.');
      setPrcPriceReais('');
      await loadDashboard();
      onDataUpdated();
      showToast('success', 'Regra de preço final cadastrada.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao cadastrar preço.');
    }
  };

  const handleUpdatePricingRule = async (rule: PricingRule, newCents: number, newActive: boolean) => {
    try {
      const response = await fetch(`/api/admin/pricing/${rule.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          finalPriceCents: newCents,
          active: newActive,
        }),
      });
      await safeJsonResponse(response, 'Erro ao atualizar preço.');
      setEditingPriceId(null);
      await loadDashboard();
      onDataUpdated();
      showToast('success', 'Preço atualizado e registrado no histórico.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar preço.');
    }
  };

  const handleDeletePricingRule = async (id: string) => {
    try {
      const response = await fetch(`/api/admin/pricing/${id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      await safeJsonResponse(response, 'Falha ao excluir regra de preço.');
      await loadDashboard();
      onDataUpdated();
      showToast('success', 'Regra de preço removida.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao excluir.');
    }
  };

  const handleExportPricingCsv = () => {
    const header = 'UF;Municipio;Serventia;Servico;PrecoFinalReais;Ativo';
    const lines = pricingRules.map(
      (r) =>
        `${r.uf};${r.city};${r.notaryName};${r.serviceTitle};${(r.finalPriceCents / 100).toFixed(2)};${r.active ? 'SIM' : 'NAO'}`,
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certi-tabela-precos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPricingCsv = async () => {
    const lines = csvPricingText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines
      .filter((l) => !l.toLowerCase().startsWith('uf;'))
      .map((line) => {
        const [uf, city, notaryName, serviceTitle, finalPriceReais] = line.split(';');
        return { uf, city, notaryName, serviceTitle, finalPriceReais };
      });
    try {
      const response = await fetch('/api/admin/pricing/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rows }),
      });
      const data = await safeJsonResponse<{ importedCount: number }>(
        response,
        'Erro na importação CSV.',
      );
      setCsvPricingText('');
      await loadDashboard();
      onDataUpdated();
      showToast('success', `${data.importedCount} regras de preço importadas/atualizadas.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro na importação CSV.');
    }
  };

  // Notaries & Services handlers
  const handleToggleServiceActive = async (svc: ServiceItem) => {
    try {
      const response = await fetch(`/api/admin/services/${svc.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ active: !svc.active }),
      });
      await safeJsonResponse(response, 'Falha ao atualizar serviço.');
      await loadDashboard();
      onDataUpdated();
      showToast('success', `Serviço "${svc.title}" ${!svc.active ? 'ativado' : 'desativado'}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar serviço.');
    }
  };

  const handleSaveNotary = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingNotary) {
        const response = await fetch(`/api/admin/notaries/${editingNotary.id}`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(editingNotary),
        });
        await safeJsonResponse(response, 'Falha ao atualizar serventia.');
        setEditingNotary(null);
        showToast('success', 'Serventia atualizada.');
      } else {
        const response = await fetch('/api/admin/notaries', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            uf: newNotaryUf,
            city: newNotaryCity,
            name: newNotaryName,
            cns: newNotaryCns,
            address: newNotaryAddress,
            phone: newNotaryPhone,
            specialties: newNotarySpecs,
          }),
        });
        await safeJsonResponse(response, 'Erro ao salvar serventia.');
        setNewNotaryCity('');
        setNewNotaryName('');
        setNewNotaryCns('');
        setNewNotaryAddress('');
        setNewNotaryPhone('');
        showToast('success', 'Serventia adicionada à base nacional.');
      }
      await loadDashboard();
      onDataUpdated();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar serventia.');
    }
  };

  const handleImportNotariesCsv = async () => {
    const lines = csvNotaryText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines
      .filter((l) => !l.toLowerCase().startsWith('uf;'))
      .map((line) => {
        const [uf, city, name, cns, specialties, address, phone] = line.split(';');
        return { uf, city, name, cns, specialties, address, phone };
      });
    try {
      const response = await fetch('/api/admin/notaries/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rows }),
      });
      const data = await safeJsonResponse<{ importedCount: number }>(
        response,
        'Erro ao importar serventias.',
      );
      setCsvNotaryText('');
      await loadDashboard();
      onDataUpdated();
      showToast('success', `${data.importedCount} serventias importadas em lote.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao importar serventias.');
    }
  };

  // Pontos Importantes do Site (CRUD)
  const resetHighlightForm = () => {
    setHlId(null);
    setHlTitle('');
    setHlDesc('');
    setHlOrder(String(siteHighlights.length + 1));
    setHlActive(true);
    setHlImageUrl('');
    setHlImagePath('');
  };

  const handleHighlightImageUpload = async (file: File) => {
    try {
      const blob = await uploadToVercelBlob(file, 'highlights');
      setHlImageUrl(blob.url);
      setHlImagePath(blob.pathname);
      await loadDashboard();
      showToast('success', 'Imagem enviada exclusivamente via Vercel Blob Storage.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    }
  };

  const handleSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = hlId ? `/api/admin/highlights/${hlId}` : '/api/admin/highlights';
      const method = hlId ? 'PUT' : 'POST';
      const response = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify({
          title: hlTitle,
          description: hlDesc,
          displayOrder: Number(hlOrder) || 1,
          active: hlActive,
          imageUrl: hlImageUrl,
          imagePathname: hlImagePath,
        }),
      });
      await safeJsonResponse(response, 'Erro ao salvar destaque.');
      resetHighlightForm();
      await loadDashboard();
      onDataUpdated();
      showToast('success', 'Ponto Importante do Site salvo e publicado.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar destaque.');
    }
  };

  const handleDeleteHighlight = async (id: string) => {
    try {
      const response = await fetch(`/api/admin/highlights/${id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      await safeJsonResponse(response, 'Falha ao excluir destaque.');
      await loadDashboard();
      onDataUpdated();
      showToast('success', 'Ponto Importante removido.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao remover destaque.');
    }
  };

  // Operators CRUD
  const handleCreateOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/admin/operators', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: opName,
          email: opEmail,
          password: opPassword,
          role: opRole,
        }),
      });
      await safeJsonResponse(response, 'Erro ao cadastrar operador.');
      setOpName('');
      setOpEmail('');
      setOpPassword('');
      await loadDashboard();
      showToast('success', 'Usuário operacional cadastrado.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao cadastrar operador.');
    }
  };

  const handleToggleOperatorActive = async (op: OperatorUser) => {
    try {
      const response = await fetch(`/api/admin/operators/${op.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ active: !op.active }),
      });
      await safeJsonResponse(response, 'Falha ao atualizar usuário.');
      await loadDashboard();
      showToast('success', `Usuário ${op.email} atualizado.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar operador.');
    }
  };

  const handleDeleteBlobFile = async (blobUrl: string) => {
    try {
      const response = await fetch('/api/blob', {
        method: 'DELETE',
        headers: authHeaders,
        body: JSON.stringify({ url: blobUrl }),
      });
      await safeJsonResponse(response, 'Erro ao excluir arquivo.');
      await loadDashboard();
      showToast('success', 'Arquivo removido do Vercel Blob Storage.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao excluir arquivo.');
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus = orderStatusFilter === 'ALL' || o.status === orderStatusFilter;
      const q = orderSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        o.protocol.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        o.clientEmail.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.documentNumber.toLowerCase().includes(q),
    );
  }, [clients, clientSearch]);

  const filteredNotaries = useMemo(() => {
    const q = notarySearch.trim().toLowerCase();
    return notaries.filter((n) => {
      const matchesUf = !notaryUfFilter || n.uf === notaryUfFilter;
      const matchesQ =
        !q ||
        n.name.toLowerCase().includes(q) ||
        n.city.toLowerCase().includes(q) ||
        n.cns.toLowerCase().includes(q);
      return matchesUf && matchesQ;
    });
  }, [notaries, notarySearch, notaryUfFilter]);

  const salesByUf = useMemo(() => {
    const map = new Map<string, { uf: string; count: number; revenueCents: number }>();
    for (const o of orders) {
      if (o.paymentStatus !== 'confirmado') continue;
      const curr = map.get(o.uf) || { uf: o.uf, count: 0, revenueCents: 0 };
      curr.count += 1;
      curr.revenueCents += o.priceCents;
      map.set(o.uf, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.revenueCents - a.revenueCents);
  }, [orders]);

  const navTabs: { id: AdminTab; label: string; icon: typeof BarChart3; adminOnly?: boolean }[] = [
    { id: 'overview', label: 'Relatórios & Visão Geral', icon: BarChart3 },
    { id: 'orders', label: 'Pedidos & Documentos', icon: FileText },
    { id: 'clients', label: 'Clientes', icon: Users },
    { id: 'pricing', label: 'Tabela de Preços', icon: DollarSign, adminOnly: true },
    { id: 'notaries', label: 'Serventias & Serviços', icon: Building2 },
    { id: 'highlights', label: 'Pontos Importantes', icon: Sparkles },
    { id: 'operators', label: 'Operadores & Auditoria', icon: Shield, adminOnly: true },
    { id: 'blobs_manual', label: 'Vercel Blob & Manual', icon: BookOpen },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-[#0A2540]">
      {/* Admin Header */}
      <div className="bg-[#0A2540] text-white border-b border-[#C9A227]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#C9A227] font-semibold tracking-wider uppercase">
              Painel Operacional CERTI · Perfil {user.role === 'administrador' ? 'Administrador' : 'Operador'}
            </p>
            <h1 className="font-display text-xl font-semibold text-white mt-0.5">
              {user.name} ({user.email})
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs text-slate-300 px-3 py-1.5 bg-white/10 rounded-sm">
              Vercel Blob: {blobConfigured ? 'Conectado' : 'Aguardando BLOB_READ_WRITE_TOKEN'}
            </div>

            <button
              type="button"
              onClick={handleConnectGoogleAndSync}
              disabled={syncingFirestore}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#C9A227] hover:bg-[#d8b33b] text-[#0A2540] text-xs font-semibold rounded-sm transition-colors"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {syncingFirestore
                  ? 'Sincronizando Firestore...'
                  : firebaseUser
                  ? 'Sincronizar Nuvem Firestore'
                  : 'Conectar Google & Sincronizar Firestore'}
              </span>
            </button>

            {firebaseUser && (
              <button
                type="button"
                onClick={() => signOutFirebase()}
                className="text-xs text-slate-300 hover:text-white underline"
              >
                Desconectar Google
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/25 hover:bg-white/10 text-white text-xs font-medium rounded-sm transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair do Painel</span>
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto pb-0">
          {navTabs
            .filter((t) => !t.adminOnly || isAdministrator)
            .map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-[#C9A227] text-white bg-white/10'
                      : 'border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#C9A227]" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {toast && (
          <div
            role="status"
            className={`mb-6 p-4 rounded-sm border text-sm ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {toast.text}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-sm p-12 text-center text-sm text-slate-500">
            Carregando dados operacionais...
          </div>
        ) : (
          <>
            {/* 1. OVERVIEW & SALES REPORTS */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 p-5 rounded-sm">
                    <p className="text-xs text-slate-500">Receita Confirmada</p>
                    <p className="font-mono-tabular text-2xl font-bold text-[#0A2540] mt-1">
                      {formatCurrencyBRL(metrics.totalRevenueCents)}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 p-5 rounded-sm">
                    <p className="text-xs text-slate-500">Total de Pedidos</p>
                    <p className="font-mono-tabular text-2xl font-bold text-[#0A2540] mt-1">
                      {metrics.totalOrders}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 p-5 rounded-sm">
                    <p className="text-xs text-slate-500">Documentos Disponibilizados / Entregues</p>
                    <p className="font-mono-tabular text-2xl font-bold text-emerald-700 mt-1">
                      {metrics.deliveredOrders}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 p-5 rounded-sm">
                    <p className="text-xs text-slate-500">Com Pendência (Prazo Pausado)</p>
                    <p className="font-mono-tabular text-2xl font-bold text-amber-700 mt-1">
                      {metrics.pausedOrders}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-sm p-6">
                    <h2 className="font-display text-lg font-semibold text-[#0A2540] mb-4">
                      Relatório de Vendas por Estado (UF)
                    </h2>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                          <th className="py-2">Estado</th>
                          <th className="py-2 text-right">Pedidos</th>
                          <th className="py-2 text-right">Receita</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {salesByUf.map((row) => (
                          <tr key={row.uf}>
                            <td className="py-2.5 font-medium">{row.uf}</td>
                            <td className="py-2.5 text-right font-mono-tabular">{row.count}</td>
                            <td className="py-2.5 text-right font-mono-tabular font-semibold">
                              {formatCurrencyBRL(row.revenueCents)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-sm p-6">
                    <h2 className="font-display text-lg font-semibold text-[#0A2540] mb-4">
                      Atividades Operacionais Recentes
                    </h2>
                    <ul className="space-y-3">
                      {activityLogs.slice(0, 6).map((log) => (
                        <li key={log.id} className="text-xs border-b border-slate-100 pb-2.5">
                          <div className="flex justify-between gap-2 text-slate-500 font-mono-tabular">
                            <span className="font-semibold text-[#0A2540] font-sans">{log.action}</span>
                            <span>{formatDateTimeBR(log.timestamp)}</span>
                          </div>
                          <p className="text-slate-600 mt-0.5">
                            {log.actor} · {log.target} — {log.details}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* 2. ORDERS & DOCUMENTS */}
            {activeTab === 'orders' && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Buscar protocolo, cliente, e-mail ou cidade..."
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-sm"
                      />
                    </div>
                    <select
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
                    >
                      <option value="ALL">Todos os status</option>
                      {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowNewOrder((p) => !p)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A2540] text-white text-xs font-semibold rounded-sm whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 text-[#C9A227]" />
                    <span>Cadastrar Pedido Manual</span>
                  </button>
                </div>

                {showNewOrder && (
                  <form
                    onSubmit={handleCreateManualOrder}
                    className="bg-white border border-slate-200 rounded-sm p-6 grid grid-cols-1 sm:grid-cols-3 gap-4"
                  >
                    <div className="sm:col-span-3">
                      <h3 className="font-display text-lg font-semibold">Novo Pedido Interno</h3>
                    </div>
                    <select
                      value={newOrdServiceId}
                      onChange={(e) => setNewOrdServiceId(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newOrdUf}
                      onChange={(e) => setNewOrdUf(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
                    >
                      {BRAZILIAN_STATES.map((st) => (
                        <option key={st.uf} value={st.uf}>
                          {st.uf} — {st.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newOrdCity}
                      onChange={(e) => setNewOrdCity(e.target.value)}
                      placeholder="Município"
                      required
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                    <select
                      value={newOrdNotaryId}
                      onChange={(e) => setNewOrdNotaryId(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
                    >
                      <option value="">Serventia (Opcional)</option>
                      {notaries
                        .filter((n) => n.uf === newOrdUf)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.city} — {n.name}
                          </option>
                        ))}
                    </select>
                    <select
                      value={newOrdMode}
                      onChange={(e) => setNewOrdMode(e.target.value as 'matricula' | 'endereco')}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
                    >
                      <option value="matricula">Com matrícula (4h úteis)</option>
                      <option value="endereco">Por endereço (5 dias úteis)</option>
                    </select>
                    <input
                      type="text"
                      value={newOrdPriceReais}
                      onChange={(e) => setNewOrdPriceReais(e.target.value)}
                      placeholder="Preço final R$ (ex.: 249.00)"
                      required
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm font-mono-tabular"
                    />
                    <input
                      type="text"
                      value={newOrdMatricula}
                      onChange={(e) => setNewOrdMatricula(e.target.value)}
                      placeholder="Nº Matrícula"
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                    <input
                      type="text"
                      value={newOrdAddress}
                      onChange={(e) => setNewOrdAddress(e.target.value)}
                      placeholder="Endereço completo"
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={newOrdClientName}
                      onChange={(e) => setNewOrdClientName(e.target.value)}
                      placeholder="Nome do cliente"
                      required
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                    <input
                      type="email"
                      value={newOrdClientEmail}
                      onChange={(e) => setNewOrdClientEmail(e.target.value)}
                      placeholder="E-mail do cliente"
                      required
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                    <input
                      type="text"
                      value={newOrdClientPhone}
                      onChange={(e) => setNewOrdClientPhone(e.target.value)}
                      placeholder="Telefone"
                      className="px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                    <div className="sm:col-span-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewOrder(false)}
                        className="px-4 py-2 text-xs border border-slate-300 rounded-sm"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 text-xs font-semibold bg-[#0A2540] text-white rounded-sm"
                      >
                        Salvar Pedido
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-sm overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                          <th className="p-3">Protocolo</th>
                          <th className="p-3">Cliente / Serviço</th>
                          <th className="p-3">Status</th>
                          <th className="p-3 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredOrders.map((ord) => {
                          const meta = ORDER_STATUS_META[ord.status];
                          const isSelected = selectedOrder?.id === ord.id;
                          return (
                            <tr
                              key={ord.id}
                              onClick={() => selectOrderForEdit(ord)}
                              className={`cursor-pointer hover:bg-slate-50 ${
                                isSelected ? 'bg-[#0A2540]/5' : ''
                              }`}
                            >
                              <td className="p-3 font-mono-tabular font-semibold text-[#0A2540]">
                                {ord.protocol}
                                <div className="text-[11px] font-normal text-slate-500">
                                  {ord.city}/{ord.uf}
                                </div>
                              </td>
                              <td className="p-3">
                                <div className="font-semibold text-[#0A2540]">{ord.clientName}</div>
                                <div className="text-slate-500">{ord.serviceTitle}</div>
                              </td>
                              <td className="p-3">
                                <span
                                  className={`font-medium ${
                                    meta.tone === 'success'
                                      ? 'text-emerald-700'
                                      : meta.tone === 'danger'
                                      ? 'text-red-700'
                                      : meta.tone === 'warning'
                                      ? 'text-amber-700'
                                      : 'text-[#0A2540]'
                                  }`}
                                >
                                  {meta.label}
                                </span>
                              </td>
                              <td className="p-3 text-right font-mono-tabular font-semibold">
                                {formatCurrencyBRL(ord.priceCents)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Order Control Panel */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-sm p-6">
                    {!selectedOrder ? (
                      <p className="text-sm text-slate-500">
                        Selecione um pedido na lista para gerenciar status, prazos, pendências e enviar o documento via Vercel Blob Storage.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        <div className="pb-3 border-b border-slate-200">
                          <p className="font-mono-tabular text-xs text-[#C9A227] font-semibold">
                            {selectedOrder.protocol}
                          </p>
                          <h3 className="font-display text-lg font-semibold text-[#0A2540]">
                            {selectedOrder.serviceTitle}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1">
                            {selectedOrder.clientName} · {selectedOrder.clientEmail} · {selectedOrder.clientPhone}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {selectedOrder.notaryName} · Prazo: {selectedOrder.estimatedDeadlineLabel}
                          </p>
                          {selectedOrder.registrationNumber && (
                            <p className="text-xs text-slate-700 mt-1">
                              Matrícula: <strong className="font-mono-tabular">{selectedOrder.registrationNumber}</strong>
                            </p>
                          )}
                          {selectedOrder.propertyAddress && (
                            <p className="text-xs text-slate-700 mt-1">
                              Endereço: {selectedOrder.propertyAddress}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#0A2540] mb-1">
                            Atualizar Status
                          </label>
                          <select
                            value={orderNextStatus}
                            onChange={(e) => setOrderNextStatus(e.target.value as OrderStatus)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                          >
                            {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-[#0A2540] font-medium">
                          <input
                            type="checkbox"
                            checked={orderPaused}
                            onChange={(e) => setOrderPaused(e.target.checked)}
                          />
                          <span>Pausar contagem do prazo (Pendência)</span>
                        </label>

                        {orderPaused && (
                          <input
                            type="text"
                            value={orderPendingReason}
                            onChange={(e) => setOrderPendingReason(e.target.value)}
                            placeholder="Descreva a pendência para o cliente..."
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                          />
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-[#0A2540] mb-1">
                            Observação operacional (vai para histórico)
                          </label>
                          <input
                            type="text"
                            value={orderNote}
                            onChange={(e) => setOrderNote(e.target.value)}
                            placeholder="Ex.: Protocolo realizado no cartório sob nº 9941."
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleSaveOrderUpdate}
                          className="w-full py-2.5 px-4 bg-[#0A2540] hover:bg-[#13385f] text-white text-xs font-semibold rounded-sm"
                        >
                          Salvar Status e Prazo
                        </button>

                        {/* Exclusive Vercel Blob Document Upload */}
                        <div className="pt-4 border-t border-slate-200 space-y-2.5">
                          <p className="text-xs font-semibold text-[#0A2540] flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5 text-[#C9A227]" />
                            <span>Enviar Documento Final (Exclusivo Vercel Blob)</span>
                          </p>
                          {selectedOrder.documentBlobUrl && (
                            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-sm text-xs flex items-center justify-between gap-2">
                              <span className="truncate font-medium text-emerald-900">
                                {selectedOrder.documentFileName}
                              </span>
                              <a
                                href={
                                  selectedOrder.documentDownloadPath ||
                                  `/api/blob/download?protocol=${encodeURIComponent(selectedOrder.protocol)}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#0A2540] underline shrink-0"
                              >
                                Abrir
                              </a>
                            </div>
                          )}
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg"
                            disabled={uploadingBlob}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadOrderDocument(file);
                            }}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-[#0A2540] hover:file:bg-slate-100"
                          />
                          {!blobConfigured && (
                            <p className="text-[11px] text-slate-500">
                              Armazenamento privado local ativo. Ao configurar BLOB_READ_WRITE_TOKEN na Vercel, os envios passam a usar o Vercel Blob Storage automaticamente.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 3. CLIENTS */}
            {activeTab === 'clients' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-sm p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-semibold">Base de Clientes</h2>
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Buscar por nome, e-mail ou CPF/CNPJ..."
                      className="px-3 py-2 text-xs border border-slate-300 rounded-sm w-full sm:w-64"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                          <th className="py-2">Nome</th>
                          <th className="py-2">E-mail / Telefone</th>
                          <th className="py-2">CPF/CNPJ</th>
                          <th className="py-2">Localidade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredClients.map((c) => (
                          <tr key={c.id}>
                            <td className="py-2.5 font-semibold text-[#0A2540]">{c.fullName}</td>
                            <td className="py-2.5">
                              <div>{c.email}</div>
                              <div className="text-slate-500">{c.phone}</div>
                            </td>
                            <td className="py-2.5 font-mono-tabular">{c.documentNumber || '—'}</td>
                            <td className="py-2.5">
                              {c.city ? `${c.city}/${c.uf}` : c.uf || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <form
                  onSubmit={handleCreateClient}
                  className="lg:col-span-4 bg-white border border-slate-200 rounded-sm p-6 space-y-3"
                >
                  <h3 className="font-display text-lg font-semibold">Cadastrar Cliente</h3>
                  <input
                    type="text"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Nome completo"
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <input
                    type="email"
                    value={newClientEmail}
                    onChange={(e) => setNewClientEmail(e.target.value)}
                    placeholder="E-mail"
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <input
                    type="text"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                    placeholder="Telefone / WhatsApp"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <input
                    type="text"
                    value={newClientDoc}
                    onChange={(e) => setNewClientDoc(e.target.value)}
                    placeholder="CPF ou CNPJ"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newClientUf}
                      onChange={(e) => setNewClientUf(e.target.value)}
                      className="px-2 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                    >
                      {BRAZILIAN_STATES.map((st) => (
                        <option key={st.uf} value={st.uf}>
                          {st.uf}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newClientCity}
                      onChange={(e) => setNewClientCity(e.target.value)}
                      placeholder="Município"
                      className="col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-[#0A2540] text-white text-xs font-semibold rounded-sm"
                  >
                    Salvar Cliente
                  </button>
                </form>
              </div>
            )}

            {/* 4. PRICING TABLE (CRUD + CSV + HISTORY) */}
            {activeTab === 'pricing' && isAdministrator && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Create Price Form */}
                  <form
                    onSubmit={handleCreatePricingRule}
                    className="lg:col-span-4 bg-white border border-slate-200 rounded-sm p-6 space-y-3"
                  >
                    <h2 className="font-display text-lg font-semibold">
                      Cadastrar Preço Final CERTI
                    </h2>
                    <p className="text-xs text-slate-500">
                      Estado → Município → Cartório/Serventia → Tipo de Certidão → Preço final.
                    </p>
                    <select
                      value={prcUf}
                      onChange={(e) => setPrcUf(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                    >
                      {BRAZILIAN_STATES.map((st) => (
                        <option key={st.uf} value={st.uf}>
                          {st.uf} — {st.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={prcCity}
                      onChange={(e) => setPrcCity(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                    >
                      {prcCities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={prcNotaryId}
                      onChange={(e) => setPrcNotaryId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                    >
                      {prcNotariesInCity.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                      <option value="ALL_LOCAL">Pesquisa Abrangente na Comarca</option>
                    </select>
                    <select
                      value={prcServiceId}
                      onChange={(e) => setPrcServiceId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={prcPriceReais}
                      onChange={(e) => setPrcPriceReais(e.target.value)}
                      placeholder="Preço final em R$ (ex.: 263.20)"
                      required
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm font-mono-tabular"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-[#0A2540] text-white text-xs font-semibold rounded-sm"
                    >
                      Salvar Preço Final
                    </button>

                    {/* Batch CSV Import/Export */}
                    <div className="pt-4 border-t border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Importação / Exportação CSV</span>
                        <button
                          type="button"
                          onClick={handleExportPricingCsv}
                          className="text-xs text-[#0A2540] underline inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>Exportar CSV</span>
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={csvPricingText}
                        onChange={(e) => setCsvPricingText(e.target.value)}
                        placeholder="UF;Municipio;Serventia;Servico;PrecoFinalReais"
                        className="w-full p-2 text-[11px] font-mono-tabular border border-slate-300 rounded-sm"
                      />
                      <button
                        type="button"
                        onClick={handleImportPricingCsv}
                        disabled={!csvPricingText.trim()}
                        className="w-full py-2 border border-[#0A2540] text-[#0A2540] text-xs font-semibold rounded-sm disabled:opacity-40"
                      >
                        Importar Tabela em Lote
                      </button>
                    </div>
                  </form>

                  {/* Pricing Rules Table */}
                  <div className="lg:col-span-8 space-y-6">
                    <div className="bg-white border border-slate-200 rounded-sm p-6 overflow-x-auto">
                      <h3 className="font-display text-lg font-semibold mb-4">
                        Tabela Vigente ({pricingRules.length} combinações)
                      </h3>
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-left text-slate-500">
                            <th className="py-2">UF / Município</th>
                            <th className="py-2">Serventia / Serviço</th>
                            <th className="py-2 text-right">Preço Final</th>
                            <th className="py-2 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pricingRules.map((rule) => (
                            <tr key={rule.id}>
                              <td className="py-2.5 font-medium">
                                {rule.uf} · {rule.city}
                              </td>
                              <td className="py-2.5">
                                <div className="font-semibold text-[#0A2540]">{rule.serviceTitle}</div>
                                <div className="text-slate-500">{rule.notaryName}</div>
                              </td>
                              <td className="py-2.5 text-right font-mono-tabular">
                                {editingPriceId === rule.id ? (
                                  <input
                                    type="text"
                                    value={editingPriceValue}
                                    onChange={(e) => setEditingPriceValue(e.target.value)}
                                    className="w-24 px-2 py-1 border border-slate-300 rounded-sm text-right"
                                  />
                                ) : (
                                  <span className="font-semibold">
                                    {formatCurrencyBRL(rule.finalPriceCents)}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                                {editingPriceId === rule.id ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePricingRule(
                                        rule,
                                        Math.round(Number(editingPriceValue.replace(',', '.')) * 100),
                                        rule.active,
                                      )
                                    }
                                    className="text-emerald-700 font-semibold underline"
                                  >
                                    Salvar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPriceId(rule.id);
                                      setEditingPriceValue((rule.finalPriceCents / 100).toFixed(2));
                                    }}
                                    className="text-[#0A2540] underline"
                                  >
                                    Editar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePricingRule(rule, rule.finalPriceCents, !rule.active)
                                  }
                                  className={rule.active ? 'text-amber-700 underline' : 'text-emerald-700 underline'}
                                >
                                  {rule.active ? 'Desativar' : 'Ativar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePricingRule(rule.id)}
                                  className="text-red-700 underline"
                                >
                                  Excluir
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Price History */}
                    <div className="bg-white border border-slate-200 rounded-sm p-6">
                      <h3 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
                        <History className="w-4 h-4 text-[#C9A227]" />
                        <span>Histórico de Alterações de Preço</span>
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-left text-slate-500">
                              <th className="py-2">Data</th>
                              <th className="py-2">Local / Serviço</th>
                              <th className="py-2 text-right">Anterior</th>
                              <th className="py-2 text-right">Novo</th>
                              <th className="py-2 text-right">Responsável</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {priceHistory.slice(0, 20).map((ph) => (
                              <tr key={ph.id}>
                                <td className="py-2 font-mono-tabular text-slate-500">
                                  {formatDateTimeBR(ph.changedAt)}
                                </td>
                                <td className="py-2">
                                  {ph.uf}/{ph.city} — {ph.serviceTitle}
                                </td>
                                <td className="py-2 text-right font-mono-tabular text-slate-500">
                                  {ph.previousPriceCents ? formatCurrencyBRL(ph.previousPriceCents) : 'Novo'}
                                </td>
                                <td className="py-2 text-right font-mono-tabular font-semibold">
                                  {formatCurrencyBRL(ph.newPriceCents)}
                                </td>
                                <td className="py-2 text-right text-slate-500">{ph.changedBy}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 5. NOTARIES & SERVICES */}
            {activeTab === 'notaries' && (
              <div className="space-y-6">
                {/* Services Activation Controls */}
                <div className="bg-white border border-slate-200 rounded-sm p-6">
                  <h2 className="font-display text-lg font-semibold mb-3">
                    Controle Comercial dos Serviços
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {services.map((svc) => (
                      <div
                        key={svc.id}
                        className="p-3 border border-slate-200 rounded-sm flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium truncate">{svc.title}</span>
                        {isAdministrator && (
                          <button
                            type="button"
                            onClick={() => handleToggleServiceActive(svc)}
                            className={`px-2.5 py-1 rounded-sm font-semibold shrink-0 ${
                              svc.active
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {svc.active ? 'Ativo' : 'Inativo'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-8 bg-white border border-slate-200 rounded-sm p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3 justify-between">
                      <h2 className="font-display text-lg font-semibold">
                        Base Nacional de Cartórios e Serventias ({filteredNotaries.length})
                      </h2>
                      <div className="flex gap-2">
                        <select
                          value={notaryUfFilter}
                          onChange={(e) => setNotaryUfFilter(e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-sm bg-white"
                        >
                          <option value="">Todas UFs</option>
                          {BRAZILIAN_STATES.map((st) => (
                            <option key={st.uf} value={st.uf}>
                              {st.uf}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={notarySearch}
                          onChange={(e) => setNotarySearch(e.target.value)}
                          placeholder="Buscar nome, município ou CNS..."
                          className="px-3 py-1.5 text-xs border border-slate-300 rounded-sm"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-left text-slate-500">
                            <th className="py-2">UF / Município</th>
                            <th className="py-2">Serventia / CNS</th>
                            <th className="py-2">Especialidades</th>
                            <th className="py-2 text-right">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredNotaries.map((n) => (
                            <tr key={n.id}>
                              <td className="py-2.5 font-medium">
                                {n.uf} · {n.city}
                              </td>
                              <td className="py-2.5">
                                <div className="font-semibold text-[#0A2540]">{n.name}</div>
                                <div className="text-slate-500">
                                  CNS {n.cns || '—'} · {n.address}
                                </div>
                              </td>
                              <td className="py-2.5 text-slate-600">
                                {n.specialties.join(', ')}
                              </td>
                              <td className="py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setEditingNotary(n)}
                                  className="text-[#0A2540] underline"
                                >
                                  Corrigir
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Add / Fix Notary + Batch Import */}
                  <div className="lg:col-span-4 space-y-6">
                    <form
                      onSubmit={handleSaveNotary}
                      className="bg-white border border-slate-200 rounded-sm p-6 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-lg font-semibold">
                          {editingNotary ? 'Corrigir Serventia' : 'Adicionar Serventia'}
                        </h3>
                        {editingNotary && (
                          <button
                            type="button"
                            onClick={() => setEditingNotary(null)}
                            className="text-xs text-slate-500 underline"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={editingNotary ? editingNotary.uf : newNotaryUf}
                          onChange={(e) =>
                            editingNotary
                              ? setEditingNotary({ ...editingNotary, uf: e.target.value })
                              : setNewNotaryUf(e.target.value)
                          }
                          className="px-2 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                        >
                          {BRAZILIAN_STATES.map((st) => (
                            <option key={st.uf} value={st.uf}>
                              {st.uf}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editingNotary ? editingNotary.city : newNotaryCity}
                          onChange={(e) =>
                            editingNotary
                              ? setEditingNotary({ ...editingNotary, city: e.target.value })
                              : setNewNotaryCity(e.target.value)
                          }
                          placeholder="Município"
                          required
                          className="col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-sm"
                        />
                      </div>

                      <input
                        type="text"
                        value={editingNotary ? editingNotary.name : newNotaryName}
                        onChange={(e) =>
                          editingNotary
                            ? setEditingNotary({ ...editingNotary, name: e.target.value })
                            : setNewNotaryName(e.target.value)
                        }
                        placeholder="Nome oficial da serventia"
                        required
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                      />

                      <input
                        type="text"
                        value={editingNotary ? editingNotary.cns : newNotaryCns}
                        onChange={(e) =>
                          editingNotary
                            ? setEditingNotary({ ...editingNotary, cns: e.target.value })
                            : setNewNotaryCns(e.target.value)
                        }
                        placeholder="Código CNS (opcional)"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                      />

                      <input
                        type="text"
                        value={editingNotary ? editingNotary.address : newNotaryAddress}
                        onChange={(e) =>
                          editingNotary
                            ? setEditingNotary({ ...editingNotary, address: e.target.value })
                            : setNewNotaryAddress(e.target.value)
                        }
                        placeholder="Endereço"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                      />

                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold">Especialidades:</p>
                        {ALL_SPECIALTIES.map((sp) => {
                          const currentList = editingNotary
                            ? editingNotary.specialties
                            : newNotarySpecs;
                          const checked = currentList.includes(sp);
                          return (
                            <label key={sp} className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? currentList.filter((item) => item !== sp)
                                    : [...currentList, sp];
                                  if (editingNotary) {
                                    setEditingNotary({ ...editingNotary, specialties: next });
                                  } else {
                                    setNewNotarySpecs(next);
                                  }
                                }}
                              />
                              <span>{sp}</span>
                            </label>
                          );
                        })}
                      </div>

                      <button
                        type="submit"
                        className="w-full py-2.5 bg-[#0A2540] text-white text-xs font-semibold rounded-sm"
                      >
                        {editingNotary ? 'Atualizar Serventia' : 'Salvar Nova Serventia'}
                      </button>
                    </form>

                    {isAdministrator && (
                      <div className="bg-white border border-slate-200 rounded-sm p-6 space-y-2.5">
                        <h3 className="font-display text-base font-semibold">
                          Atualização em Lote (CSV)
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Formato: UF;Municipio;Nome;CNS;Especialidades;Endereco;Telefone
                        </p>
                        <textarea
                          rows={3}
                          value={csvNotaryText}
                          onChange={(e) => setCsvNotaryText(e.target.value)}
                          placeholder="SP;Ribeirão Preto;1º Oficial de Registro de Imóveis;11.801-1;Registro de Imóveis;Rua Alvares Cabral, 400;(16) 3610-2000"
                          className="w-full p-2 text-[11px] font-mono-tabular border border-slate-300 rounded-sm"
                        />
                        <button
                          type="button"
                          onClick={handleImportNotariesCsv}
                          disabled={!csvNotaryText.trim()}
                          className="w-full py-2 border border-[#0A2540] text-[#0A2540] text-xs font-semibold rounded-sm disabled:opacity-40"
                        >
                          Importar Lote de Serventias
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 6. PONTOS IMPORTANTES DO SITE (CRUD) */}
            {activeTab === 'highlights' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleSaveHighlight}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-sm p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-semibold">
                      {hlId ? 'Editar Ponto Importante' : 'Novo Ponto Importante do Site'}
                    </h2>
                    {hlId && (
                      <button
                        type="button"
                        onClick={resetHighlightForm}
                        className="text-xs text-slate-500 underline"
                      >
                        Cancelar edição
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Título</label>
                    <input
                      type="text"
                      value={hlTitle}
                      onChange={(e) => setHlTitle(e.target.value)}
                      placeholder="Ex.: Atendimento jurídico dedicado"
                      required
                      maxLength={140}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Descrição / Conteúdo</label>
                    <textarea
                      rows={4}
                      value={hlDesc}
                      onChange={(e) => setHlDesc(e.target.value)}
                      placeholder="Texto exibido dinamicamente na página inicial..."
                      required
                      maxLength={1000}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Ordem de exibição</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={hlOrder}
                        onChange={(e) => setHlOrder(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm font-mono-tabular"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={hlActive}
                          onChange={(e) => setHlActive(e.target.checked)}
                        />
                        <span>Ativo no site</span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <label className="block text-xs font-semibold">
                      Imagem (Upload exclusivo via Vercel Blob)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingBlob}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleHighlightImageUpload(file);
                      }}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50"
                    />
                    {hlImageUrl && (
                      <div className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded-sm text-xs">
                        <span className="truncate text-slate-600">{hlImageUrl}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setHlImageUrl('');
                            setHlImagePath('');
                          }}
                          className="text-red-700 underline shrink-0"
                        >
                          Remover
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingBlob}
                    className="w-full py-2.5 bg-[#0A2540] text-white text-xs font-semibold rounded-sm"
                  >
                    {hlId ? 'Atualizar Ponto Importante' : 'Adicionar Ponto Importante'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  {siteHighlights.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white border border-slate-200 rounded-sm p-5 flex flex-col sm:flex-row gap-4 items-start justify-between"
                    >
                      <div className="flex gap-4 items-start">
                        <div className="w-24 h-20 bg-slate-100 border border-slate-200 rounded-sm overflow-hidden shrink-0 flex items-center justify-center">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs text-slate-500 font-mono-tabular">
                            Ordem #{item.displayOrder} · {item.active ? 'Ativo' : 'Inativo'}
                          </p>
                          <h3 className="font-display text-base font-semibold text-[#0A2540] mt-0.5">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setHlId(item.id);
                            setHlTitle(item.title);
                            setHlDesc(item.description);
                            setHlOrder(String(item.displayOrder));
                            setHlActive(item.active);
                            setHlImageUrl(item.imageUrl);
                            setHlImagePath(item.imagePathname);
                          }}
                          className="text-[#0A2540] font-semibold underline"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHighlight(item.id)}
                          className="text-red-700 underline"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. OPERATORS & AUDIT LOGS */}
            {activeTab === 'operators' && isAdministrator && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-sm p-6 space-y-6">
                  <div>
                    <h2 className="font-display text-lg font-semibold mb-3">
                      Usuários e Operadores ({operators.length})
                    </h2>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                          <th className="py-2">Nome</th>
                          <th className="py-2">E-mail</th>
                          <th className="py-2">Perfil</th>
                          <th className="py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {operators.map((op) => (
                          <tr key={op.id}>
                            <td className="py-2.5 font-semibold">{op.name}</td>
                            <td className="py-2.5 font-mono-tabular">{op.email}</td>
                            <td className="py-2.5 capitalize">{op.role}</td>
                            <td className="py-2.5 text-right">
                              {op.email !== 'admin@x.com' ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleOperatorActive(op)}
                                  className="underline text-[#0A2540]"
                                >
                                  {op.active ? 'Ativo (Desativar)' : 'Inativo (Ativar)'}
                                </button>
                              ) : (
                                <span className="text-slate-500">Principal</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="pt-4 border-t border-slate-200">
                    <h3 className="font-display text-base font-semibold mb-3 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#C9A227]" />
                      <span>Registro de Atividades Relevantes (LGPD / Auditoria)</span>
                    </h3>
                    <ul className="space-y-2.5 max-h-72 overflow-y-auto">
                      {activityLogs.map((log) => (
                        <li key={log.id} className="text-xs border-b border-slate-100 pb-2">
                          <div className="flex justify-between font-mono-tabular text-slate-500">
                            <span className="font-sans font-semibold text-[#0A2540]">{log.action}</span>
                            <span>{formatDateTimeBR(log.timestamp)}</span>
                          </div>
                          <p className="text-slate-600">
                            {log.actor} · {log.details}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <form
                  onSubmit={handleCreateOperator}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-sm p-6 space-y-3"
                >
                  <h3 className="font-display text-lg font-semibold">Novo Usuário / Operador</h3>
                  <input
                    type="text"
                    value={opName}
                    onChange={(e) => setOpName(e.target.value)}
                    placeholder="Nome completo"
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <input
                    type="email"
                    value={opEmail}
                    onChange={(e) => setOpEmail(e.target.value)}
                    placeholder="E-mail de acesso"
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <input
                    type="password"
                    value={opPassword}
                    onChange={(e) => setOpPassword(e.target.value)}
                    placeholder="Senha (mínimo 6 caracteres)"
                    required
                    minLength={6}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm"
                  />
                  <select
                    value={opRole}
                    onChange={(e) => setOpRole(e.target.value as 'administrador' | 'operador')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-sm bg-white"
                  >
                    <option value="operador">Operador (Pedidos, Clientes e Serventias)</option>
                    <option value="administrador">Administrador (Acesso total)</option>
                  </select>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-[#0A2540] text-white text-xs font-semibold rounded-sm"
                  >
                    Cadastrar Usuário
                  </button>
                </form>
              </div>
            )}

            {/* 8. VERCEL BLOB MANAGER & MANUAL / TECHNICAL DOCS */}
            {activeTab === 'blobs_manual' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-sm p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-[#C9A227]" />
                      <span>Repositório Vercel Blob Storage</span>
                    </h2>
                    <button
                      type="button"
                      onClick={loadDashboard}
                      className="text-xs text-[#0A2540] underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Atualizar</span>
                    </button>
                  </div>

                  {!blobConfigured ? (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-sm text-xs text-amber-900 space-y-1.5">
                      <p className="font-semibold">BLOB_READ_WRITE_TOKEN não detectado</p>
                      <p>
                        Todos os uploads da plataforma utilizam exclusivamente o Vercel Blob Storage. Adicione o token <code>BLOB_READ_WRITE_TOKEN</code> nas variáveis de ambiente / Secrets para ativar upload, listagem e exclusão em produção.
                      </p>
                    </div>
                  ) : blobFiles.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum arquivo armazenado no prefixo <code>certi/</code> ainda.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-xs">
                      {blobFiles.map((bf) => (
                        <li key={bf.url} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-mono-tabular font-medium text-[#0A2540] truncate">
                              {bf.pathname}
                            </p>
                            <p className="text-slate-500 font-mono-tabular">
                              {(bf.size / 1024).toFixed(1)} KB · {formatDateTimeBR(bf.uploadedAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteBlobFile(bf.url)}
                            className="text-red-700 hover:text-red-900 p-1"
                            aria-label="Excluir arquivo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-sm p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
                  <h2 className="font-display text-lg font-semibold text-[#0A2540]">
                    Manual Operacional, Arquitetura e Portabilidade (Etapa 1 → 2)
                  </h2>
                  <div>
                    <h3 className="font-semibold text-[#0A2540]">1. Atualização da Base Nacional de Serventias</h3>
                    <p className="mt-1">
                      Importada a partir da estrutura oficial de Serventias Extrajudiciais (CNS/CNJ), organizada por UF, Município e Especialidade (Registro de Imóveis, Notas, Protesto, Civil e RTD/RCPJ). Atualizações futuras utilizam importação em lote via CSV na aba <strong>Serventias & Serviços</strong> sem duplicidade de CNS.
                    </p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#0A2540]">2. Precificação Manual e Regras de Prazo</h3>
                    <p className="mt-1">
                      Pedidos com matrícula aplicam automaticamente <strong>até 4 horas úteis</strong>; pedidos somente por endereço aplicam <strong>até 5 dias úteis</strong>. Cada pedido preserva o preço vigente na contratação.
                    </p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#0A2540]">3. Banco Firebase e Migração para Etapa 2</h3>
                    <p className="mt-1">
                      Projeto Firebase provisionado: <strong className="font-mono-tabular">{firebaseProjectInfo.projectId}</strong> (database <strong className="font-mono-tabular">{firebaseProjectInfo.databaseId}</strong>). Todos os modelos de dados (clientes, pedidos, histórico, preços, serventias e blobs) seguem schema padronizado em <code>firebase-blueprint.json</code>, permitindo exportação direta e evolução modular para a Etapa 2 (IA documental, Dossiê e Monitoramento).
                    </p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
