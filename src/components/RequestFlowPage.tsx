import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { BRAZILIAN_STATES } from '../data/seedCatalog.ts';
import type {
  ClientAuthUser,
  NotaryOffice,
  OrderTrackingSummary,
  PaymentMethod,
  PricingRule,
  RequestMode,
  ServiceItem,
} from '../types/certi.ts';
import {
  calculateDeadlineRule,
  estimateDeliveryDateLabel,
  formatCurrencyBRL,
} from '../utils/businessTime.ts';
import { safeJsonResponse } from '../utils/http.ts';

interface RequestFlowPageProps {
  services: ServiceItem[];
  notaries: NotaryOffice[];
  pricingRules: PricingRule[];
  initialServiceId?: string;
  initialUf?: string;
  initialCity?: string;
  clientUser?: ClientAuthUser | null;
  onClientAuthenticated?: (token: string, user: ClientAuthUser) => void;
  onOrderCreated: (tracking: OrderTrackingSummary, autoLoggedIn?: boolean) => void;
}

export function RequestFlowPage({
  services,
  notaries,
  pricingRules,
  initialServiceId,
  initialUf,
  initialCity,
  clientUser,
  onClientAuthenticated,
  onOrderCreated,
}: RequestFlowPageProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [serviceId, setServiceId] = useState<string>(initialServiceId || services[0]?.id || '');
  const [uf, setUf] = useState<string>(initialUf || 'RJ');
  const [city, setCity] = useState<string>(initialCity || 'Rio de Janeiro');
  const [notaryId, setNotaryId] = useState<string>('');

  const [requestMode, setRequestMode] = useState<RequestMode>('matricula');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [propertyAddress, setPropertyAddress] = useState('');
  const [propertyNotes, setPropertyNotes] = useState('');

  const [clientName, setClientName] = useState(clientUser?.name || '');
  const [clientEmail, setClientEmail] = useState(clientUser?.email || '');
  const [clientPhone, setClientPhone] = useState(
    clientUser?.phone && clientUser.phone !== 'Não informado' ? clientUser.phone : '',
  );
  const [clientDocument, setClientDocument] = useState(clientUser?.documentNumber || '');
  const [clientPassword, setClientPassword] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [cardHolder, setCardHolder] = useState('');
  const [cardLastFour, setCardLastFour] = useState('');
  const [cardInstallments, setCardInstallments] = useState('1');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [simulateOutcome, setSimulateOutcome] = useState<'confirmado' | 'recusado'>('confirmado');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pixCopied, setPixCopied] = useState(false);

  const PIX_CODE = '00020126580014BR.GOV.BCB.PIX0136CERTI-PAGAMENTO-NACIONAL-MVP';

  const handleCopyPix = async () => {
    try {
      await navigator.clipboard.writeText(PIX_CODE);
      setPixCopied(true);
      setTimeout(() => setPixCopied(false), 2200);
    } catch {
      setPixCopied(false);
    }
  };

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) || services[0],
    [services, serviceId],
  );

  useEffect(() => {
    if (initialServiceId) setServiceId(initialServiceId);
    if (initialUf) setUf(initialUf);
    if (initialCity) setCity(initialCity);
  }, [initialServiceId, initialUf, initialCity]);

  useEffect(() => {
    if (clientUser) {
      setClientName((prev) => prev || clientUser.name);
      setClientEmail((prev) => prev || clientUser.email);
      if (clientUser.phone && clientUser.phone !== 'Não informado') {
        setClientPhone((prev) => prev || clientUser.phone);
      }
      if (clientUser.documentNumber) {
        setClientDocument((prev) => prev || clientUser.documentNumber);
      }
    }
  }, [clientUser]);

  useEffect(() => {
    if (selectedService && !selectedService.allowsRegistrationNumber) {
      setRequestMode('endereco');
    }
  }, [selectedService]);

  const citiesInUf = useMemo(() => {
    const list = new Set(notaries.filter((n) => n.uf === uf).map((n) => n.city));
    return Array.from(list).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [notaries, uf]);

  useEffect(() => {
    if (citiesInUf.length > 0 && !citiesInUf.includes(city)) {
      setCity(citiesInUf[0]);
    } else if (citiesInUf.length === 0) {
      setCity('');
    }
  }, [citiesInUf, city]);

  const compatibleNotaries = useMemo(() => {
    if (!selectedService || !uf || !city) return [];
    return notaries.filter(
      (n) =>
        n.uf === uf &&
        n.city.toLowerCase() === city.toLowerCase() &&
        n.specialties.some((sp) => selectedService.compatibleSpecialties.includes(sp)),
    );
  }, [notaries, selectedService, uf, city]);

  useEffect(() => {
    if (!selectedService) return;
    if (!selectedService.requiresNotary) {
      setNotaryId('ALL_LOCAL');
      return;
    }
    if (compatibleNotaries.length > 0) {
      const stillValid = compatibleNotaries.some((n) => n.id === notaryId);
      if (!stillValid) {
        const priced = compatibleNotaries.find((n) =>
          pricingRules.some(
            (r) =>
              r.active &&
              r.serviceId === selectedService.id &&
              r.uf === uf &&
              r.city.toLowerCase() === city.toLowerCase() &&
              r.notaryId === n.id,
          ),
        );
        setNotaryId(priced ? priced.id : compatibleNotaries[0].id);
      }
    } else {
      setNotaryId('');
    }
  }, [selectedService, compatibleNotaries, notaryId, pricingRules, uf, city]);

  const activePricingRule = useMemo(() => {
    if (!selectedService || !uf || !city) return null;
    if (!selectedService.requiresNotary) {
      return (
        pricingRules.find(
          (r) =>
            r.active &&
            r.serviceId === selectedService.id &&
            r.uf === uf &&
            r.city.toLowerCase() === city.toLowerCase(),
        ) || null
      );
    }
    return (
      pricingRules.find(
        (r) =>
          r.active &&
          r.serviceId === selectedService.id &&
          r.uf === uf &&
          r.city.toLowerCase() === city.toLowerCase() &&
          r.notaryId === notaryId,
      ) || null
    );
  }, [pricingRules, selectedService, uf, city, notaryId]);

  const selectedNotary = useMemo(
    () => compatibleNotaries.find((n) => n.id === notaryId) || null,
    [compatibleNotaries, notaryId],
  );

  const deadlineRule = useMemo(() => calculateDeadlineRule(requestMode), [requestMode]);
  const estimatedFinishDate = useMemo(
    () => estimateDeliveryDateLabel(requestMode),
    [requestMode],
  );

  const validateStepAndAdvance = (targetStep: 2 | 3 | 4) => {
    setErrorMsg('');
    if (step === 1) {
      if (!selectedService || !uf || !city) {
        setErrorMsg('Selecione o serviço, o estado e o município do imóvel.');
        return;
      }
      if (selectedService.requiresNotary && !notaryId) {
        setErrorMsg('Selecione a serventia responsável para prosseguir.');
        return;
      }
      if (!activePricingRule) {
        setErrorMsg(
          'Este serviço ainda não possui preço cadastrado pela CERTI para esta localidade/serventia e não está disponível para contratação automática.',
        );
        return;
      }
    }

    if (targetStep >= 3 && step === 2) {
      if (requestMode === 'matricula' && registrationNumber.trim().length < 2) {
        setErrorMsg('Informe o número da matrícula para aplicar o prazo de até 4 horas úteis.');
        return;
      }
      if (requestMode === 'endereco' && propertyAddress.trim().length < 8) {
        setErrorMsg('Informe o endereço completo do imóvel (logradouro, número e bairro).');
        return;
      }
    }

    if (targetStep === 4 && step === 3) {
      if (clientName.trim().length < 3) {
        setErrorMsg('Informe seu nome completo.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim())) {
        setErrorMsg('Informe um e-mail válido para acompanhamento e envio da certidão.');
        return;
      }
      if (clientPhone.trim().length < 8) {
        setErrorMsg('Informe um telefone ou WhatsApp válido para contato.');
        return;
      }
      if (!clientUser && clientPassword && clientPassword.length < 6) {
        setErrorMsg('Se desejar criar senha para o Painel do Cliente, informe ao menos 6 caracteres.');
        return;
      }
    }

    setStep(targetStep);
  };

  const handleCheckoutSubmit = async () => {
    setErrorMsg('');
    if (!acceptedTerms) {
      setErrorMsg('Confirme que leu e concorda com as condições de contratação da CERTI.');
      return;
    }
    if (paymentMethod === 'cartao' && (!cardHolder.trim() || cardLastFour.trim().length < 4)) {
      setErrorMsg('Preencha o nome do titular e os dados de identificação do cartão.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: selectedService.id,
          uf,
          city,
          notaryId: selectedService.requiresNotary ? notaryId : 'ALL_LOCAL',
          requestMode,
          registrationNumber: requestMode === 'matricula' ? registrationNumber.trim() : '',
          propertyAddress: propertyAddress.trim(),
          propertyNotes: propertyNotes.trim(),
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone.trim(),
          clientDocument: clientDocument.trim(),
          clientPassword: !clientUser && clientPassword.length >= 6 ? clientPassword : '',
          paymentMethod,
          simulatePaymentOutcome: simulateOutcome,
        }),
      });
      const data = await safeJsonResponse<{
        tracking: OrderTrackingSummary;
        clientSession?: { token: string; user: ClientAuthUser };
      }>(
        response,
        'Não foi possível concluir a solicitação.',
      );
      if (data.clientSession && onClientAuthenticated) {
        onClientAuthenticated(data.clientSession.token, data.clientSession.user);
      }
      onOrderCreated(data.tracking, Boolean(data.clientSession));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro inesperado ao processar pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  const steps = [
    { num: 1 as const, label: 'Serviço e Serventia' },
    { num: 2 as const, label: 'Dados do Imóvel' },
    { num: 3 as const, label: 'Solicitante' },
    { num: 4 as const, label: 'Resumo e Pagamento' },
  ];

  return (
    <div className="bg-slate-50 min-h-[80vh] py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <p className="text-xs font-semibold text-[#C9A227]">
            Fluxo de Solicitação CERTI
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#0A2540] mt-1">
            Solicitar certidão ou pesquisa imobiliária
          </h1>
        </div>

        {/* Rounded Stepper */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-8 bg-white border border-slate-200 p-2 rounded-2xl shadow-xs"
          role="tablist"
          aria-label="Etapas da solicitação"
        >
          {steps.map((st) => {
            const isActive = step === st.num;
            const isPast = step > st.num;
            return (
              <button
                key={st.num}
                type="button"
                disabled={!isPast}
                onClick={() => isPast && setStep(st.num)}
                className={`px-4 py-2.5 rounded-full text-xs font-semibold flex items-center justify-center sm:justify-start gap-2 transition-all duration-150 ${
                  isActive
                    ? 'bg-[#0A2540] text-white shadow-sm'
                    : isPast
                    ? 'bg-slate-100 text-[#0A2540] hover:bg-slate-200 cursor-pointer'
                    : 'text-slate-400 cursor-default'
                }`}
              >
                <span className="font-mono-tabular">0{st.num}.</span>
                <span className="truncate">{st.label}</span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-sm text-red-800"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Form Column */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
              >
                {step === 1 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[#0A2540]">
                        1. Escolha o serviço, localidade e serventia
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Filtramos automaticamente apenas os cartórios compatíveis com o documento escolhido.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="req-service" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                        Tipo de Certidão ou Serviço
                      </label>
                      <select
                        id="req-service"
                        value={serviceId}
                        onChange={(e) => setServiceId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                      >
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                      {selectedService && (
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                          {selectedService.shortDescription}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="req-uf" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          Estado (UF)
                        </label>
                        <select
                          id="req-uf"
                          value={uf}
                          onChange={(e) => setUf(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                        >
                          {BRAZILIAN_STATES.map((st) => (
                            <option key={st.uf} value={st.uf}>
                              {st.uf} — {st.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="req-city" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          Município
                        </label>
                        <select
                          id="req-city"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          disabled={citiesInUf.length === 0}
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-[#0A2540]"
                        >
                          {citiesInUf.length === 0 ? (
                            <option value="">Sem municípios cadastrados nesta UF</option>
                          ) : (
                            citiesInUf.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </div>

                    {selectedService?.requiresNotary ? (
                      <div>
                        <label htmlFor="req-notary" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          Cartório / Serventia Compatível
                        </label>
                        <select
                          id="req-notary"
                          value={notaryId}
                          onChange={(e) => setNotaryId(e.target.value)}
                          disabled={compatibleNotaries.length === 0}
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-[#0A2540]"
                        >
                          {compatibleNotaries.length === 0 ? (
                            <option value="">
                              Nenhuma serventia compatível cadastrada para {city || uf}
                            </option>
                          ) : (
                            compatibleNotaries.map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.name} {n.cns ? `(CNS ${n.cns})` : ''}
                              </option>
                            ))
                          )}
                        </select>
                        {selectedNotary && (
                          <p className="text-xs text-slate-500 mt-1.5">
                            Especialidade: {selectedNotary.specialties.join(', ')} · {selectedNotary.address}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                        Para <strong>{selectedService?.title}</strong>, não é necessário escolher o cartório previamente — realizamos a pesquisa abrangente na comarca selecionada.
                      </div>
                    )}

                    {activePricingRule ? (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-medium text-slate-500">Preço final CERTI para esta combinação</p>
                          <p className="font-mono-tabular text-2xl font-bold text-[#0A2540] mt-0.5">
                            {formatCurrencyBRL(activePricingRule.finalPriceCents)}
                          </p>
                        </div>
                        <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
                      </div>
                    ) : (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1.5">
                        <p className="font-semibold">
                          Serviço sem preço cadastrado para esta combinação
                        </p>
                        <p>
                          A contratação automática exige preço final previamente validado pela CERTI. Selecione outra serventia ou município (ex.: RJ — Rio de Janeiro, Niterói ou Campos dos Goytacazes; SP — São Paulo ou Campinas).
                        </p>
                      </div>
                    )}

                    <div className="pt-4 border-t border-slate-200 flex justify-end">
                      <button
                        type="button"
                        onClick={() => validateStepAndAdvance(2)}
                        disabled={!activePricingRule}
                        className="group certi-btn-primary inline-flex items-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-full"
                      >
                        <span>Continuar para Dados do Imóvel</span>
                        <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[#0A2540]">
                        2. Dados do Imóvel e Definição Automática de Prazo
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Solicitamos apenas as informações indispensáveis para este serviço.
                      </p>
                    </div>

                    {selectedService?.allowsRegistrationNumber && (
                      <div>
                        <p className="text-sm font-semibold text-[#0A2540] mb-2">
                          Como deseja identificar o imóvel?
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setRequestMode('matricula')}
                            className={`p-4 text-left border rounded-xl transition-all duration-150 ${
                              requestMode === 'matricula'
                                ? 'border-[#0A2540] bg-[#0A2540]/[0.05] shadow-xs'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <p className="text-sm font-semibold text-[#0A2540]">
                              Informar número da matrícula
                            </p>
                            <p className="text-xs text-slate-600 mt-1">
                              Prazo estimado: <strong className="text-[#0A2540]">até 4 horas úteis</strong>
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setRequestMode('endereco')}
                            className={`p-4 text-left border rounded-xl transition-all duration-150 ${
                              requestMode === 'endereco'
                                ? 'border-[#0A2540] bg-[#0A2540]/[0.05] shadow-xs'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <p className="text-sm font-semibold text-[#0A2540]">
                              Somente endereço completo
                            </p>
                            <p className="text-xs text-slate-600 mt-1">
                              Prazo estimado: <strong className="text-[#0A2540]">até 5 dias úteis</strong>
                            </p>
                          </button>
                        </div>
                      </div>
                    )}

                    {requestMode === 'matricula' && selectedService?.allowsRegistrationNumber && (
                      <div>
                        <label
                          htmlFor="req-matricula"
                          className="block text-sm font-semibold text-[#0A2540] mb-1.5"
                        >
                          Número da Matrícula (ou Transcrição)
                        </label>
                        <input
                          id="req-matricula"
                          type="text"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          placeholder="Ex.: 84.912"
                          maxLength={60}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="req-address"
                        className="block text-sm font-semibold text-[#0A2540] mb-1.5"
                      >
                        Endereço Completo do Imóvel{' '}
                        {requestMode === 'endereco' ? '(Obrigatório)' : '(Opcional para conferência)'}
                      </label>
                      <input
                        id="req-address"
                        type="text"
                        value={propertyAddress}
                        onChange={(e) => setPropertyAddress(e.target.value)}
                        placeholder="Rua, número, complemento, bairro e CEP"
                        maxLength={300}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="req-notes"
                        className="block text-sm font-semibold text-[#0A2540] mb-1.5"
                      >
                        Informações Complementares (Opcional)
                      </label>
                      <textarea
                        id="req-notes"
                        rows={3}
                        value={propertyNotes}
                        onChange={(e) => setPropertyNotes(e.target.value)}
                        placeholder="Ex.: Nome do proprietário atual, inscrição de IPTU, livro/folha ou observação relevante."
                        maxLength={800}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                      />
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                      <Clock className="w-5 h-5 text-[#C9A227] shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-700 leading-relaxed">
                        <p className="font-semibold text-[#0A2540]">
                          Regra de Prazo Aplicada: {deadlineRule.estimatedDeadlineLabel}
                        </p>
                        <p className="mt-1">{deadlineRule.ruleExplanation}</p>
                        <p className="mt-1 text-slate-500">
                          Previsão estimada (caso pago agora): {estimatedFinishDate}
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 hover:text-[#0A2540] rounded-full hover:bg-slate-100 transition-colors"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => validateStepAndAdvance(3)}
                        className="group certi-btn-primary inline-flex items-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full"
                      >
                        <span>Continuar para Identificação</span>
                        <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[#0A2540]">
                        3. Identificação e Contato do Solicitante
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Seus dados são protegidos conforme a LGPD e utilizados para emissão do protocolo e envio do documento.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label htmlFor="cli-name" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          Nome Completo ou Razão Social
                        </label>
                        <input
                          id="cli-name"
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Nome completo do solicitante"
                          maxLength={140}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>

                      <div>
                        <label htmlFor="cli-email" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          E-mail para Protocolo e Entrega
                        </label>
                        <input
                          id="cli-email"
                          type="email"
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          placeholder="seu@email.com.br"
                          maxLength={160}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>

                      <div>
                        <label htmlFor="cli-phone" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          Telefone / WhatsApp
                        </label>
                        <input
                          id="cli-phone"
                          type="tel"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="(21) 99999-0000"
                          maxLength={40}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor="cli-doc" className="block text-sm font-semibold text-[#0A2540] mb-1.5">
                          CPF ou CNPJ (Opcional / Para recibo)
                        </label>
                        <input
                          id="cli-doc"
                          type="text"
                          value={clientDocument}
                          onChange={(e) => setClientDocument(e.target.value)}
                          placeholder="000.000.000-00"
                          maxLength={30}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>

                      {clientUser ? (
                        <div className="sm:col-span-2 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                          Solicitação vinculada à sua conta <strong>{clientUser.email}</strong>. Após o pagamento, o pedido e o download final ficarão disponíveis no seu Painel do Cliente.
                        </div>
                      ) : (
                        <div className="sm:col-span-2 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                          <label htmlFor="cli-pass" className="block text-xs font-semibold text-[#0A2540]">
                            Criar senha para acessar o Painel do Cliente (Opcional)
                          </label>
                          <input
                            id="cli-pass"
                            type="password"
                            value={clientPassword}
                            onChange={(e) => setClientPassword(e.target.value)}
                            placeholder="Mínimo 6 caracteres para acompanhar e baixar no painel"
                            minLength={6}
                            className="w-full px-3.5 py-2 text-sm border border-slate-200 bg-white rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                          />
                          <p className="text-[11px] text-slate-500">
                            Com uma senha definida agora, sua conta é aberta automaticamente após o pagamento para você baixar a certidão quando emitida.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 hover:text-[#0A2540] rounded-full hover:bg-slate-100 transition-colors"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => validateStepAndAdvance(4)}
                        className="group certi-btn-primary inline-flex items-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full"
                      >
                        <span>Ir para Resumo e Pagamento</span>
                        <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 4 && activePricingRule && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[#0A2540]">
                        4. Resumo da Contratação e Pagamento Online
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Confira todas as informações antes de efetuar o pagamento diretamente pelo site.
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Tipo de certidão</span>
                        <span className="font-semibold text-[#0A2540] text-right">{selectedService.title}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Estado e Município</span>
                        <span className="font-medium text-[#0A2540] text-right">
                          {city} / {uf}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Cartório / Serventia</span>
                        <span className="font-medium text-[#0A2540] text-right">
                          {selectedNotary ? selectedNotary.name : activePricingRule.notaryName}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Forma de solicitação</span>
                        <span className="font-medium text-[#0A2540] text-right">
                          {requestMode === 'matricula'
                            ? `Com matrícula (${registrationNumber})`
                            : 'Somente por endereço completo'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Prazo estimado</span>
                        <span className="font-semibold text-[#0A2540] text-right">
                          {deadlineRule.estimatedDeadlineLabel}
                        </span>
                      </div>
                      <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline gap-4">
                        <span className="font-semibold text-[#0A2540]">Preço final</span>
                        <span className="font-mono-tabular text-2xl font-bold text-[#0A2540]">
                          {formatCurrencyBRL(activePricingRule.finalPriceCents)}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-[#0A2540] mb-2.5">
                        Forma de Pagamento
                      </p>
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('pix')}
                          className={`p-3.5 border rounded-full flex items-center justify-center gap-2 text-sm font-semibold transition-all duration-150 ${
                            paymentMethod === 'pix'
                              ? 'border-[#0A2540] bg-[#0A2540] text-white shadow-sm'
                              : 'border-slate-300 bg-white text-[#0A2540] hover:bg-slate-50'
                          }`}
                        >
                          <QrCode className="w-4 h-4 text-[#C9A227]" />
                          <span>Pix Instantâneo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPaymentMethod('cartao')}
                          className={`p-3.5 border rounded-full flex items-center justify-center gap-2 text-sm font-semibold transition-all duration-150 ${
                            paymentMethod === 'cartao'
                              ? 'border-[#0A2540] bg-[#0A2540] text-white shadow-sm'
                              : 'border-slate-300 bg-white text-[#0A2540] hover:bg-slate-50'
                          }`}
                        >
                          <CreditCard className="w-4 h-4 text-[#C9A227]" />
                          <span>Cartão de Crédito</span>
                        </button>
                      </div>

                      {paymentMethod === 'pix' ? (
                        <div className="border border-slate-200 rounded-xl p-5 bg-white flex flex-col sm:flex-row items-center gap-5">
                          <div className="w-28 h-28 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center shrink-0">
                            <QrCode className="w-20 h-20 text-[#0A2540]" strokeWidth={1.25} />
                          </div>
                          <div className="space-y-2.5 text-xs text-slate-600 flex-1">
                            <p className="text-sm font-semibold text-[#0A2540]">
                              Cobrança Pix · Compensação imediata
                            </p>
                            <p>
                              Ao confirmar abaixo, simularemos a liquidação imediata via intermediador seguro, gerando seu protocolo e iniciando a contagem do prazo.
                            </p>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                              <div className="flex-1 p-2.5 bg-slate-100 rounded-lg font-mono-tabular text-[11px] text-slate-700 break-all">
                                {PIX_CODE}
                              </div>
                              <button
                                type="button"
                                onClick={handleCopyPix}
                                className="certi-btn-outline inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[#0A2540] font-semibold rounded-full whitespace-nowrap shrink-0"
                              >
                                {pixCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>Copiado</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 text-[#0A2540]" />
                                    <span>Copiar Pix</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-4">
                          <div className="flex items-center gap-2 text-xs text-slate-600">
                            <Lock className="w-4 h-4 text-[#C9A227]" />
                            <span>
                              Ambiente tokenizado — a CERTI nunca armazena números completos de cartão de crédito.
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                              <label htmlFor="card-holder" className="block text-xs font-semibold text-[#0A2540] mb-1">
                                Nome impresso no cartão
                              </label>
                              <input
                                id="card-holder"
                                type="text"
                                value={cardHolder}
                                onChange={(e) => setCardHolder(e.target.value)}
                                placeholder="Como consta no cartão"
                                className="w-full px-3.5 py-2 text-sm border border-slate-200 bg-slate-50 rounded-xl"
                              />
                            </div>
                            <div>
                              <label htmlFor="card-last4" className="block text-xs font-semibold text-[#0A2540] mb-1">
                                4 últimos dígitos (Tokenização)
                              </label>
                              <input
                                id="card-last4"
                                type="text"
                                maxLength={4}
                                value={cardLastFour}
                                onChange={(e) => setCardLastFour(e.target.value.replace(/\D/g, ''))}
                                placeholder="Ex.: 4821"
                                className="w-full px-3.5 py-2 text-sm border border-slate-200 bg-slate-50 rounded-xl font-mono-tabular"
                              />
                            </div>
                            <div>
                              <label htmlFor="card-inst" className="block text-xs font-semibold text-[#0A2540] mb-1">
                                Parcelamento
                              </label>
                              <select
                                id="card-inst"
                                value={cardInstallments}
                                onChange={(e) => setCardInstallments(e.target.value)}
                                className="w-full px-3.5 py-2 text-sm border border-slate-200 bg-slate-50 rounded-xl"
                              >
                                <option value="1">
                                  1x de {formatCurrencyBRL(activePricingRule.finalPriceCents)} sem juros
                                </option>
                                <option value="2">
                                  2x de {formatCurrencyBRL(Math.round(activePricingRule.finalPriceCents / 2))} sem juros
                                </option>
                                <option value="3">
                                  3x de {formatCurrencyBRL(Math.round(activePricingRule.finalPriceCents / 3))} sem juros
                                </option>
                              </select>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="text-slate-600 font-medium">
                        Simulação do intermediador de pagamento:
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSimulateOutcome('confirmado')}
                          className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors ${
                            simulateOutcome === 'confirmado'
                              ? 'bg-[#0A2540] text-white'
                              : 'bg-white border border-slate-300 text-slate-700'
                          }`}
                        >
                          Aprovar Pagamento
                        </button>
                        <button
                          type="button"
                          onClick={() => setSimulateOutcome('recusado')}
                          className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors ${
                            simulateOutcome === 'recusado'
                              ? 'bg-red-700 text-white'
                              : 'bg-white border border-slate-300 text-slate-700'
                          }`}
                        >
                          Simular Recusa
                        </button>
                      </div>
                    </div>

                    <label className="flex items-start gap-3 text-xs text-slate-600 leading-relaxed cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#0A2540] focus:ring-[#0A2540]"
                      />
                      <span>
                        Declaro estar ciente de que a <strong>CERTI</strong> atua exclusivamente na intermediação operacional junto ao emissor competente, não sendo cartório nem emissora oficial. O prazo estimado inicia após confirmação do pagamento em horário comercial, sujeito à disponibilidade do órgão emissor e à ausência de pendências cadastrais.
                      </span>
                    </label>

                    <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        disabled={submitting}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 hover:text-[#0A2540] rounded-full hover:bg-slate-100 transition-colors"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCheckoutSubmit}
                        disabled={submitting}
                        className="certi-btn-gold inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#0A2540] bg-[#C9A227] hover:bg-[#d8b33b] disabled:opacity-60 rounded-full"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {submitting
                            ? 'Processando pedido...'
                            : `Pagar ${formatCurrencyBRL(activePricingRule.finalPriceCents)} e Gerar Protocolo`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Persistent Summary Sidebar */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-[#0A2540] text-white rounded-2xl p-6 space-y-5 shadow-lg">
            <div>
              <p className="text-xs font-semibold text-[#C9A227]">
                Resumo da Solicitação
              </p>
              <h3 className="font-display text-xl font-semibold text-white mt-1">
                {selectedService ? selectedService.title : 'Selecione um serviço'}
              </h3>
            </div>

            <div className="space-y-3 text-xs border-t border-white/15 pt-4">
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">Localidade</span>
                <span className="font-medium text-right">
                  {city ? `${city} / ${uf}` : uf}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">Serventia</span>
                <span className="font-medium text-right max-w-[60%]">
                  {selectedService?.requiresNotary
                    ? selectedNotary?.name || 'A selecionar'
                    : 'Pesquisa na comarca'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">Modalidade</span>
                <span className="font-medium text-right">
                  {requestMode === 'matricula' ? 'Com matrícula' : 'Por endereço'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">Prazo estimado</span>
                <span className="font-semibold text-[#C9A227] text-right">
                  {deadlineRule.estimatedDeadlineLabel}
                </span>
              </div>
            </div>

            <div className="border-t border-white/15 pt-4">
              <p className="text-xs text-slate-300">Preço final CERTI</p>
              <p className="font-mono-tabular text-2xl font-bold text-white mt-1">
                {activePricingRule
                  ? formatCurrencyBRL(activePricingRule.finalPriceCents)
                  : 'Indisponível para este filtro'}
              </p>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                Preço final único cadastrado pela CERTI. Sem taxas ocultas ou cálculos posteriores.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
