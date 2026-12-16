import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileCheck2,
  FileText,
  LogOut,
  Mail,
  PauseCircle,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { ClientAuthUser, ClientOrderSummary } from '../types/certi.ts';
import {
  ORDER_STATUS_META,
  PRIMARY_PIPELINE_STATUSES,
  formatCurrencyBRL,
  formatDateTimeBR,
} from '../utils/businessTime.ts';
import { safeJsonResponse } from '../utils/http.ts';

interface ClientPortalPageProps {
  token: string;
  user: ClientAuthUser;
  highlightedProtocol?: string | null;
  onStartRequest: () => void;
  onLogout: () => void;
}

export function ClientPortalPage({
  token,
  user,
  highlightedProtocol,
  onStartRequest,
  onLogout,
}: ClientPortalPageProps) {
  const [orders, setOrders] = useState<ClientOrderSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedProto, setCopiedProto] = useState(false);

  const loadMyOrders = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');

      try {
        const response = await fetch('/api/client/orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await safeJsonResponse<{ orders: ClientOrderSummary[] }>(
          response,
          'Não foi possível carregar seus pedidos.',
        );
        const list = Array.isArray(data.orders) ? data.orders : [];
        setOrders(list);

        if (list.length > 0) {
          if (highlightedProtocol) {
            const match = list.find(
              (o) => o.protocol.toUpperCase() === highlightedProtocol.toUpperCase(),
            );
            if (match) {
              setSelectedId(match.id);
              return;
            }
          }
          setSelectedId((prev) =>
            prev && list.some((o) => o.id === prev) ? prev : list[0].id,
          );
        } else {
          setSelectedId(null);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar seus pedidos.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, highlightedProtocol],
  );

  useEffect(() => {
    loadMyOrders(false);
  }, [loadMyOrders]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedId) || orders[0] || null,
    [orders, selectedId],
  );

  const readyDocsCount = useMemo(
    () => orders.filter((o) => o.documentAvailable).length,
    [orders],
  );

  const inProgressCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          !o.documentAvailable &&
          o.status !== 'cancelado' &&
          o.status !== 'pagamento_recusado' &&
          o.status !== 'reembolso',
      ).length,
    [orders],
  );

  const handleCopyProtocol = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedProto(true);
      window.setTimeout(() => setCopiedProto(false), 2000);
    } catch {
      setCopiedProto(false);
    }
  };

  const statusMeta = selectedOrder ? ORDER_STATUS_META[selectedOrder.status] : null;
  const activeStep = statusMeta?.stepIndex ?? 0;

  return (
    <div className="min-h-[82vh] bg-slate-50 py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Client Top Header */}
        <div className="bg-[#0A2540] text-white rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm border border-[#C9A227]/30">
          <div>
            <p className="text-xs font-semibold text-[#C9A227] uppercase tracking-wider">
              Painel do Cliente CERTI
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1">
              Olá, {user.name}
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              {user.email} {user.phone && user.phone !== 'Não informado' ? `· ${user.phone}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadMyOrders(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-white/25 hover:bg-white/10 text-white text-xs font-semibold rounded-full transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#C9A227] ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Atualizando...' : 'Atualizar Status'}</span>
            </button>

            <button
              type="button"
              onClick={onStartRequest}
              className="certi-btn-gold inline-flex items-center gap-2 px-5 py-2.5 bg-[#C9A227] hover:bg-[#d8b23b] text-[#0A2540] text-xs font-semibold rounded-full"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Pedido</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-white/25 hover:bg-white/10 text-slate-200 hover:text-white text-xs font-medium rounded-full transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <p className="text-xs text-slate-500 font-medium">Meus Pedidos</p>
            <p className="font-mono-tabular text-2xl font-bold text-[#0A2540] mt-1">
              {orders.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <p className="text-xs text-slate-500 font-medium">Em Andamento</p>
            <p className="font-mono-tabular text-2xl font-bold text-[#0A2540] mt-1">
              {inProgressCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">Documentos Disponíveis</p>
              <p className="font-mono-tabular text-2xl font-bold text-emerald-700 mt-1">
                {readyDocsCount}
              </p>
            </div>
            <FileCheck2 className="w-8 h-8 text-[#C9A227]" />
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 flex items-center justify-between gap-4"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => loadMyOrders(true)}
              className="text-xs font-semibold underline shrink-0"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
            Carregando seus pedidos e documentos...
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
            <FileText className="w-10 h-10 text-[#C9A227] mx-auto" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#0A2540]">
                Você ainda não possui pedidos vinculados a este e-mail
              </h2>
              <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
                Faça sua primeira solicitação de certidão ou pesquisa imobiliária para acompanhar o andamento e baixar o documento por aqui.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartRequest}
              className="certi-btn-primary inline-flex items-center gap-2 px-6 py-3 bg-[#0A2540] text-white text-sm font-semibold rounded-full"
            >
              <Plus className="w-4 h-4 text-[#C9A227]" />
              <span>Solicitar Primeira Certidão</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Orders List Column */}
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1">
                Seus Protocolos ({orders.length})
              </p>
              {orders.map((ord) => {
                const meta = ORDER_STATUS_META[ord.status];
                const isSelected = selectedOrder?.id === ord.id;
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedId(ord.id)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all duration-150 ${
                      isSelected
                        ? 'bg-white border-[#0A2540] ring-1 ring-[#0A2540] shadow-sm'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-[#0A2540]">
                        {ord.protocol}
                      </span>
                      {ord.documentAvailable ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                          <Download className="w-3 h-3" />
                          Pronto
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono-tabular text-slate-500">
                          {ord.uf}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-[#0A2540] mt-1.5 leading-snug">
                      {ord.serviceTitle}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {ord.city}/{ord.uf} · {ord.notaryName}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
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
                      <span className="font-mono-tabular font-semibold text-[#0A2540]">
                        {formatCurrencyBRL(ord.priceCents)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Order Detail Column */}
            {selectedOrder && statusMeta && (
              <motion.div
                key={selectedOrder.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-7 shadow-sm"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        PROTOCOLO {selectedOrder.protocol} · {selectedOrder.city}/{selectedOrder.uf}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCopyProtocol(selectedOrder.protocol)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-[#0A2540] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full transition-colors"
                      >
                        {copiedProto ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-[#C9A227]" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#0A2540] mt-1.5">
                      {selectedOrder.serviceTitle}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">{selectedOrder.notaryName}</p>
                  </div>

                  <div className="text-left md:text-right">
                    <p className="text-xs text-slate-500">Status atual</p>
                    <p
                      className={`text-sm font-semibold mt-0.5 ${
                        statusMeta.tone === 'success'
                          ? 'text-emerald-700'
                          : statusMeta.tone === 'danger'
                          ? 'text-red-700'
                          : statusMeta.tone === 'warning'
                          ? 'text-amber-700'
                          : 'text-[#0A2540]'
                      }`}
                    >
                      {statusMeta.label}
                    </p>
                  </div>
                </div>

                {/* Document Delivery Highlight Box */}
                <div
                  className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    selectedOrder.documentAvailable
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {selectedOrder.documentAvailable ? (
                      <FileCheck2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <FileText className="w-5 h-5 text-[#0A2540] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-[#0A2540]">
                        {selectedOrder.documentAvailable
                          ? `Documento disponível para download: ${selectedOrder.documentFileName || 'Certidão Digital CERTI'}`
                          : 'Documento em andamento'}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {selectedOrder.documentAvailable
                          ? 'Enviado pela equipe CERTI com link seguro vinculado exclusivamente ao seu pedido.'
                          : 'Assim que o arquivo for enviado no painel administrativo da CERTI, o botão de download aparecerá aqui automaticamente.'}
                      </p>
                    </div>
                  </div>

                  {selectedOrder.documentAvailable && selectedOrder.documentDownloadPath ? (
                    <a
                      href={selectedOrder.documentDownloadPath}
                      download={selectedOrder.documentFileName || `${selectedOrder.protocol}.pdf`}
                      className="certi-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0A2540] hover:bg-[#13385f] text-white text-xs sm:text-sm font-semibold rounded-full whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4 text-[#C9A227]" />
                      <span>Baixar Documento</span>
                    </a>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      Aguardando envio
                    </span>
                  )}
                </div>

                {/* Pending / Error Alerts */}
                {selectedOrder.isPaused && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                    <PauseCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="text-sm text-amber-900">
                      <p className="font-semibold">Contagem de prazo pausada por pendência operacional</p>
                      <p className="mt-1">
                        {selectedOrder.pendingReason ||
                          'Aguardando informações complementares do solicitante ou esclarecimento junto ao emissor.'}
                      </p>
                    </div>
                  </div>
                )}

                {activeStep === 0 && !selectedOrder.isPaused && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                    <div className="text-sm text-red-900">
                      <p className="font-semibold">{statusMeta.label}</p>
                      <p className="mt-1">
                        {selectedOrder.statusHistory[selectedOrder.statusHistory.length - 1]?.note}
                      </p>
                    </div>
                  </div>
                )}

                {/* Order Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Contratação</p>
                    <p className="font-mono-tabular font-medium text-[#0A2540] mt-1">
                      {formatDateTimeBR(selectedOrder.createdAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Valor pago</p>
                    <p className="font-mono-tabular font-semibold text-[#0A2540] mt-1">
                      {formatCurrencyBRL(selectedOrder.priceCents)} (
                      {selectedOrder.paymentMethod === 'pix' ? 'Pix' : 'Cartão'})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Prazo estimado</p>
                    <p className="font-medium text-[#0A2540] mt-1 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#C9A227]" />
                      <span>{selectedOrder.estimatedDeadlineLabel}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Identificação do imóvel</p>
                    <p className="font-medium text-[#0A2540] mt-1 truncate">
                      {selectedOrder.requestMode === 'matricula' && selectedOrder.registrationNumber
                        ? `Matrícula ${selectedOrder.registrationNumber}`
                        : selectedOrder.propertyAddress || 'Por endereço completo'}
                    </p>
                  </div>
                </div>

                {/* 8-Step Status Timeline */}
                <div>
                  <h3 className="font-sans text-sm font-semibold text-[#0A2540] mb-3.5">
                    Etapas do Atendimento
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {PRIMARY_PIPELINE_STATUSES.map((st, idx) => {
                      const meta = ORDER_STATUS_META[st];
                      const done = activeStep > 0 && activeStep >= meta.stepIndex;
                      return (
                        <div
                          key={st}
                          className={`p-3 border rounded-xl text-xs transition-colors ${
                            done
                              ? 'border-[#0A2540] bg-[#0A2540]/[0.04] text-[#0A2540]'
                              : 'border-slate-200 text-slate-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-mono-tabular font-semibold">0{idx + 1}</span>
                            {done && <CheckCircle2 className="w-3.5 h-3.5 text-[#C9A227]" />}
                          </div>
                          <p className="font-medium leading-snug">{meta.label}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* History & Notifications */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
                  <div>
                    <h3 className="font-sans text-sm font-semibold text-[#0A2540] mb-3">
                      Histórico de Movimentações
                    </h3>
                    <ul className="space-y-3">
                      {selectedOrder.statusHistory.map((item, i) => (
                        <li
                          key={`${item.timestamp}-${i}`}
                          className="text-xs border-b border-slate-100 pb-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-slate-500 font-mono-tabular">
                            <span className="font-semibold text-[#0A2540] font-sans">
                              {item.label}
                            </span>
                            <span>{formatDateTimeBR(item.timestamp)}</span>
                          </div>
                          <p className="text-slate-600 mt-1">{item.note}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="font-sans text-sm font-semibold text-[#0A2540] mb-3 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#C9A227]" />
                      <span>Notificações Enviadas</span>
                    </h3>
                    {selectedOrder.emailNotifications.length === 0 ? (
                      <p className="text-xs text-slate-500">Nenhuma notificação registrada ainda.</p>
                    ) : (
                      <ul className="space-y-3">
                        {selectedOrder.emailNotifications.map((em) => (
                          <li key={em.id} className="text-xs border-b border-slate-100 pb-2.5">
                            <div className="flex items-center justify-between gap-2 text-slate-500 font-mono-tabular">
                              <span className="font-semibold text-[#0A2540] font-sans">
                                {em.event}
                              </span>
                              <span>{formatDateTimeBR(em.sentAt)}</span>
                            </div>
                            <p className="text-slate-600 mt-1">{em.subject}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
