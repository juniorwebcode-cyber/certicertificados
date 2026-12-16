import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Mail,
  PauseCircle,
  Search,
} from 'lucide-react';
import type { ClientAuthUser, OrderTrackingSummary } from '../types/certi.ts';
import {
  ORDER_STATUS_META,
  PRIMARY_PIPELINE_STATUSES,
  formatCurrencyBRL,
  formatDateTimeBR,
} from '../utils/businessTime.ts';
import { safeJsonResponse } from '../utils/http.ts';

interface TrackingPageProps {
  initialTracking: OrderTrackingSummary | null;
  clientUser?: ClientAuthUser | null;
  onOpenClientArea?: () => void;
}

export function TrackingPage({ initialTracking, clientUser, onOpenClientArea }: TrackingPageProps) {
  const [protocol, setProtocol] = useState(initialTracking?.protocol || '');
  const [email, setEmail] = useState('');
  const [tracking, setTracking] = useState<OrderTrackingSummary | null>(initialTracking);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedProto, setCopiedProto] = useState(false);

  const handleCopyProtocol = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedProto(true);
      setTimeout(() => setCopiedProto(false), 2000);
    } catch {
      setCopiedProto(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/public/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protocol: protocol.trim(), email: email.trim() }),
      });
      const data = await safeJsonResponse<{ tracking: OrderTrackingSummary }>(
        response,
        'Pedido não encontrado.',
      );
      setTracking(data.tracking);
    } catch (err) {
      setTracking(null);
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar protocolo.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoProto: string, demoEmail: string) => {
    setProtocol(demoProto);
    setEmail(demoEmail);
  };

  const statusMeta = tracking ? ORDER_STATUS_META[tracking.status] : null;
  const activeStep = statusMeta?.stepIndex ?? 0;

  return (
    <div className="bg-slate-50 min-h-[80vh] py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Search Box */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <p className="text-xs font-semibold text-[#C9A227]">
            Área Protegida do Solicitante
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#0A2540] mt-1">
            Acompanhamento de Pedido
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Informe o número do protocolo e o e-mail utilizado na contratação para consultar o andamento e baixar sua certidão quando disponibilizada.
          </p>

          <form onSubmit={handleLookup} className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label htmlFor="trk-proto" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                Número do Protocolo
              </label>
              <input
                id="trk-proto"
                type="text"
                value={protocol}
                onChange={(e) => setProtocol(e.target.value)}
                placeholder="Ex.: CERTI-2026-10482"
                required
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl font-mono-tabular text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
              />
            </div>

            <div className="sm:col-span-5">
              <label htmlFor="trk-email" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                E-mail do Solicitante
              </label>
              <input
                id="trk-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com.br"
                required
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
              />
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={loading}
                className="certi-btn-primary w-full py-2.5 px-5 bg-[#0A2540] hover:bg-[#13385f] text-white text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2"
              >
                <Search className="w-4 h-4 text-[#C9A227]" />
                <span>{loading ? 'Buscando...' : 'Consultar'}</span>
              </button>
            </div>
          </form>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span>Exemplos cadastrados para consulta:</span>
              <button
                type="button"
                onClick={() => fillDemo('CERTI-2026-10482', 'mariana.duarte@exemplo.com.br')}
                className="text-[#0A2540] underline underline-offset-4 hover:text-[#C9A227] font-mono-tabular"
              >
                CERTI-2026-10482 (RJ)
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => fillDemo('CERTI-2026-10495', 'ricardo.almeida@exemplo.com.br')}
                className="text-[#0A2540] underline underline-offset-4 hover:text-[#C9A227] font-mono-tabular"
              >
                CERTI-2026-10495 (SP)
              </button>
            </div>
            {onOpenClientArea && (
              <button
                type="button"
                onClick={onOpenClientArea}
                className="font-semibold text-[#0A2540] hover:text-[#C9A227] underline underline-offset-4"
              >
                {clientUser ? 'Abrir Meu Painel de Cliente →' : 'Entrar na Área do Cliente →'}
              </button>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Tracking Result */}
        {tracking && statusMeta && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-8 shadow-sm"
          >
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-xs text-slate-500 font-mono-tabular">
                    PROTOCOLO {tracking.protocol} · {tracking.uf} · {tracking.city}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyProtocol(tracking.protocol)}
                    className="certi-btn-outline inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-[#0A2540] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full"
                  >
                    {copiedProto ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-[#C9A227]" />
                        <span>Copiar protocolo</span>
                      </>
                    )}
                  </button>
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#0A2540] mt-1.5">
                  {tracking.serviceTitle}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {tracking.notaryName}
                </p>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
              <div>
                <p className="text-xs text-slate-500">Data da contratação</p>
                <p className="font-mono-tabular font-medium text-[#0A2540] mt-1">
                  {formatDateTimeBR(tracking.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Valor pago</p>
                <p className="font-mono-tabular font-semibold text-[#0A2540] mt-1">
                  {formatCurrencyBRL(tracking.priceCents)} ({tracking.paymentMethod === 'pix' ? 'Pix' : 'Cartão'})
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Prazo estimado</p>
                <p className="font-medium text-[#0A2540] mt-1 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#C9A227]" />
                  <span>{tracking.estimatedDeadlineLabel}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Modalidade</p>
                <p className="font-medium text-[#0A2540] mt-1">
                  {tracking.requestMode === 'matricula' ? 'Com matrícula' : 'Por endereço completo'}
                </p>
              </div>
            </div>

            {tracking.isPaused && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                <PauseCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-900">
                  <p className="font-semibold">Contagem de prazo pausada por pendência operacional</p>
                  <p className="mt-1">
                    {tracking.pendingReason || 'Aguardando informações complementares do solicitante ou esclarecimento junto ao emissor.'}
                  </p>
                </div>
              </div>
            )}

            {activeStep === 0 && !tracking.isPaused && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <div className="text-sm text-red-900">
                  <p className="font-semibold">{statusMeta.label}</p>
                  <p className="mt-1">
                    {tracking.statusHistory[tracking.statusHistory.length - 1]?.note}
                  </p>
                </div>
              </div>
            )}

            {/* Document Download Section */}
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-[#0A2540] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#0A2540]">
                    {tracking.documentAvailable
                      ? `Documento disponível: ${tracking.documentFileName || 'Certidão Digital CERTI'}`
                      : 'Documento em preparação junto à serventia'}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {tracking.documentAvailable
                      ? 'Arquivo protegido por link assinado individual vinculado ao seu protocolo.'
                      : 'Assim que o documento for recebido e conferido, o botão de download seguro será liberado aqui.'}
                  </p>
                </div>
              </div>

              {tracking.documentAvailable && tracking.documentDownloadPath ? (
                <a
                  href={tracking.documentDownloadPath}
                  className="certi-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0A2540] hover:bg-[#13385f] text-white text-sm font-semibold rounded-full whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 text-[#C9A227]" />
                  <span>Baixar Documento</span>
                </a>
              ) : (
                <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                  Aguardando disponibilização
                </span>
              )}
            </div>

            {/* 8-Step Status Timeline */}
            <div>
              <h3 className="font-sans text-sm font-semibold text-[#0A2540] mb-4">
                Etapas do Atendimento
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {PRIMARY_PIPELINE_STATUSES.map((st, idx) => {
                  const meta = ORDER_STATUS_META[st];
                  const done = activeStep > 0 && activeStep >= meta.stepIndex;
                  return (
                    <div
                      key={st}
                      className={`p-3.5 border rounded-xl text-xs transition-colors ${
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
              <div>
                <h3 className="font-sans text-sm font-semibold text-[#0A2540] mb-3">
                  Histórico de Movimentações
                </h3>
                <ul className="space-y-3">
                  {tracking.statusHistory.map((item, i) => (
                    <li key={`${item.timestamp}-${i}`} className="text-xs border-b border-slate-100 pb-2.5">
                      <div className="flex items-center justify-between gap-2 text-slate-500 font-mono-tabular">
                        <span className="font-semibold text-[#0A2540] font-sans">{item.label}</span>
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
                {tracking.emailNotifications.length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhuma notificação registrada ainda.</p>
                ) : (
                  <ul className="space-y-3">
                    {tracking.emailNotifications.map((em) => (
                      <li key={em.id} className="text-xs border-b border-slate-100 pb-2.5">
                        <div className="flex items-center justify-between gap-2 text-slate-500 font-mono-tabular">
                          <span className="font-semibold text-[#0A2540] font-sans">{em.event}</span>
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
    </div>
  );
}
