import { memo, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Clock,
  FileText,
  Info,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BRAZILIAN_STATES } from '../data/seedCatalog.ts';
import type { NotaryOffice, PricingRule, ServiceItem, SiteHighlight } from '../types/certi.ts';
import { formatCurrencyBRL } from '../utils/businessTime.ts';

interface HomePageProps {
  services: ServiceItem[];
  notaries: NotaryOffice[];
  pricingRules: PricingRule[];
  siteHighlights: SiteHighlight[];
  onStartRequest: (serviceId?: string, uf?: string, city?: string) => void;
  onViewServices: () => void;
  onGoTracking: () => void;
}

const TARGET_AUDIENCES = [
  'Corretores de imóveis',
  'Imobiliárias',
  'Advogados e escritórios jurídicos',
  'Despachantes imobiliários',
  'Avaliadores de imóveis',
  'Compradores e vendedores',
  'Investidores imobiliários',
  'Construtoras e incorporadoras',
  'Empresas e profissionais do setor',
];

const QUICK_STATE_SHORTCUTS = [
  { uf: 'RJ', label: 'Rio de Janeiro' },
  { uf: 'SP', label: 'São Paulo' },
  { uf: 'MG', label: 'Minas Gerais' },
  { uf: 'DF', label: 'Distrito Federal' },
  { uf: 'PR', label: 'Paraná' },
  { uf: 'RS', label: 'Rio Grande do Sul' },
  { uf: 'BA', label: 'Bahia' },
  { uf: 'SC', label: 'Santa Catarina' },
];

const WORKFLOW_STEPS = [
  {
    code: '01',
    tag: 'Localização',
    title: 'Estado, Município e Serventia',
    summary: 'Seleção hierárquica inteligente sem digitar nomes manualmente.',
    detail:
      'Escolha o serviço desejado, o Estado (UF) e o Município. Nossa base nacional previamente organizada exibe apenas as serventias compatíveis com aquele tipo de certidão, eliminando pesquisas externas ou erros de encaminhamento.',
  },
  {
    code: '02',
    tag: 'Dados e Prazo',
    title: 'Regra objetiva de atendimento',
    summary: 'Prazo exibido antes do pagamento conforme os dados do imóvel.',
    detail:
      'Pedidos com número da matrícula contam com prazo de até 4 horas úteis. Pedidos informando apenas o endereço completo contam com prazo de até 5 dias úteis para pesquisa e obtenção junto à circunscrição competente.',
  },
  {
    code: '03',
    tag: 'Pagamento Online',
    title: 'Pix ou Cartão com preço fechado',
    summary: 'Valor final cadastrado pela CERTI, sem orçamentos tardios.',
    detail:
      'Antes de confirmar, você visualiza o preço final completo e o prazo estimado. O pagamento é feito diretamente pelo site via Pix instantâneo ou Cartão de Crédito tokenizado, gerando o protocolo na hora.',
  },
  {
    code: '04',
    tag: 'Entrega Segura',
    title: 'Acompanhamento e download protegido',
    summary: 'Histórico transparente por protocolo e link assinado.',
    detail:
      'Acompanhe cada movimentação na Área de Acompanhamento usando seu protocolo e e-mail. Assim que o documento é recebido e conferido pela equipe CERTI, o download seguro é liberado diretamente no portal.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'A CERTI é um cartório ou entidade emissora oficial?',
    answer:
      'Não. A CERTI é uma Central Nacional de Certidões e Inteligência Imobiliária que atua exclusivamente na intermediação operacional da solicitação, obtenção e organização de documentos junto às serventias e órgãos competentes em todo o Brasil.',
  },
  {
    question: 'Como funciona a regra de prazo de 4 horas úteis e 5 dias úteis?',
    answer:
      'Para solicitações em que o cliente informa o número da matrícula, o prazo estimado padrão é de até 4 horas úteis. Quando a solicitação possui apenas o endereço completo do imóvel, o prazo estimado é de até 5 dias úteis. A contagem ocorre em dias e horários úteis após a confirmação do pagamento, podendo ser pausada caso haja pendência de informações.',
  },
  {
    question: 'O preço exibido no site já é o valor final?',
    answer:
      'Sim. Cada combinação de Estado, Município, Cartório/Serventia e Tipo de Certidão possui preço final previamente definido pela CERTI. O cliente visualiza o valor total fechado antes do pagamento, sem custos ocultos ou etapas manuais de orçamento.',
  },
  {
    question: 'Como funciona a seleção de cartórios sem saber o nome exato?',
    answer:
      'Nossa base nacional de cartórios e serventias está previamente cadastrada por Estado, Município e especialidade (Registro de Imóveis, Notas, Protesto, Civil, Títulos e Documentos). Ao escolher o documento, filtramos automaticamente apenas as serventias compatíveis na localidade selecionada.',
  },
  {
    question: 'Como acompanho meu pedido e recebo o documento emitido?',
    answer:
      'Logo após a conclusão do pagamento via Pix ou Cartão de Crédito, o sistema gera um número de protocolo único. Na aba Acompanhar, basta informar protocolo e e-mail para consultar o andamento em tempo real e realizar o download seguro quando o documento for disponibilizado.',
  },
  {
    question: 'Meus dados e documentos ficam protegidos conforme a LGPD?',
    answer:
      'Sim. A CERTI adota armazenamento privado com acesso restrito por link assinado vinculado ao pedido, registro de auditoria das operações administrativas e nunca armazena dados completos de cartão de crédito.',
  },
];

function HighlightImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full aspect-[4/3] bg-[#0A2540] flex flex-col items-center justify-center p-6 text-center border-b border-slate-200">
        <Building2 className="w-8 h-8 text-[#C9A227] mb-3" strokeWidth={1.5} />
        <span className="font-display text-sm text-white/90">{alt}</span>
      </div>
    );
  }

  return (
    <div className="w-full aspect-[4/3] overflow-hidden bg-slate-100 border-b border-slate-200">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}

export const HomePage = memo(function HomePage({
  services,
  notaries,
  pricingRules,
  siteHighlights,
  onStartRequest,
  onViewServices,
  onGoTracking,
}: HomePageProps) {
  const [heroFailed, setHeroFailed] = useState(false);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [detailService, setDetailService] = useState<ServiceItem | null>(null);

  // Quick Request Simulator State
  const [simServiceId, setSimServiceId] = useState<string>(services[0]?.id || '');
  const [simUf, setSimUf] = useState<string>('RJ');
  const [simCity, setSimCity] = useState<string>('Rio de Janeiro');
  const [simHasMatricula, setSimHasMatricula] = useState<boolean>(true);

  const simService = useMemo(
    () => services.find((s) => s.id === simServiceId) || services[0],
    [services, simServiceId],
  );

  const availableUfs = useMemo(() => {
    const ufs = new Set(notaries.map((n) => n.uf));
    return BRAZILIAN_STATES.filter((st) => ufs.has(st.uf));
  }, [notaries]);

  const availableCities = useMemo(() => {
    const list = new Set(notaries.filter((n) => n.uf === simUf).map((n) => n.city));
    return Array.from(list).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [notaries, simUf]);

  const effectiveSimCity = useMemo(() => {
    if (availableCities.length === 0) return '';
    return availableCities.includes(simCity) ? simCity : availableCities[0];
  }, [availableCities, simCity]);

  const simPriceSummary = useMemo(() => {
    if (!simService) return null;
    const matches = pricingRules.filter(
      (r) =>
        r.active &&
        r.serviceId === simService.id &&
        r.uf === simUf &&
        (!effectiveSimCity || r.city.toLowerCase() === effectiveSimCity.toLowerCase()),
    );
    if (matches.length === 0) return null;
    const min = Math.min(...matches.map((m) => m.finalPriceCents));
    const max = Math.max(...matches.map((m) => m.finalPriceCents));
    return {
      min,
      max,
      count: matches.length,
      label:
        min === max
          ? formatCurrencyBRL(min)
          : `${formatCurrencyBRL(min)} a ${formatCurrencyBRL(max)}`,
    };
  }, [pricingRules, simService, simUf, effectiveSimCity]);

  const minPricesByService = useMemo(() => {
    const map = new Map<string, number>();
    for (const rule of pricingRules) {
      if (!rule.active) continue;
      const prev = map.get(rule.serviceId);
      if (prev === undefined || rule.finalPriceCents < prev) {
        map.set(rule.serviceId, rule.finalPriceCents);
      }
    }
    return map;
  }, [pricingRules]);

  const featuredLeadService = services[0];
  const featuredSecondService = services[1];
  const secondaryServices = services.slice(2, 6);
  const activeWorkflow = WORKFLOW_STEPS[activeWorkflowIdx] || WORKFLOW_STEPS[0];

  return (
    <div className="bg-white text-[#0A2540]">
      {/* Hero Section: Architectural Navy Canvas + Quick Contratação Simulator */}
      <section className="relative overflow-hidden bg-[#0A2540] certi-hero-grid text-white border-b border-[#C9A227]/25">
        {!heroFailed && (
          <div className="absolute inset-0 pointer-events-none">
            <img
              src="/src/assets/images/hero_certi_architecture_1797354882782.jpg"
              alt=""
              aria-hidden="true"
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="w-full h-full object-cover opacity-15"
            />
            <div className="absolute inset-0 bg-gradient-to-br from-[#06182b]/95 via-[#0A2540]/92 to-[#0A2540]/85" />
          </div>
        )}
        <div
          aria-hidden="true"
          className="absolute -top-24 right-0 w-[540px] h-[540px] rounded-full pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(201,162,39,0.14) 0%, transparent 68%)',
          }}
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy & Rounded Action Buttons */}
            <div className="lg:col-span-7 space-y-6 certi-fade-in">
              <div className="flex flex-wrap items-center gap-2.5 text-sm font-medium text-slate-200">
                <span className="w-6 h-0.5 bg-[#C9A227] inline-block" aria-hidden="true" />
                <span className="text-[#C9A227] font-semibold">
                  Central Nacional de Certidões e Inteligência Imobiliária
                </span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-300">Todo o Brasil</span>
              </div>

              <h1
                className="font-display font-semibold tracking-tight text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.3vw, 3.7rem)' }}
              >
                Seu imóvel merece atenção aos detalhes.
              </h1>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
                Plataforma especializada na intermediação operacional da solicitação, obtenção e organização de certidões imobiliárias em cartórios e serventias de todo o território brasileiro — com preço final fechado e prazo objetivo antes do pagamento.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => onStartRequest()}
                  className="group certi-btn-gold inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-[#0A2540] bg-[#C9A227] hover:bg-[#d8b33b] rounded-full whitespace-nowrap shrink-0"
                >
                  <span>Solicitar Certidão</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>

                <a
                  href="https://wa.me/5521999990000?text=Ol%C3%A1%2C%20gostaria%20de%20solicitar%20atendimento%20via%20WhatsApp%20na%20CERTI."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="certi-btn-outline inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-white/10 hover:bg-white/18 border border-white/30 rounded-full whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-[#C9A227]" />
                  <span>Atendimento via WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={onGoTracking}
                  className="certi-btn-outline inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-medium text-slate-200 hover:text-white border border-transparent hover:border-white/20 rounded-full whitespace-nowrap shrink-0"
                >
                  <Search className="w-4 h-4 text-[#C9A227]" />
                  <span>Acompanhar pedido</span>
                </button>
              </div>

              <p className="text-xs text-slate-300/90 leading-relaxed pt-4 border-t border-white/15 max-w-2xl">
                A CERTI não é cartório nem entidade emissora oficial de certidões. Atuamos exclusivamente na intermediação operacional junto às serventias competentes.
              </p>
            </div>

            {/* Right Interactive Quick-Launch Simulator Card (Clean Elevated Radius, Zero Template Stripes) */}
            <div
              className="lg:col-span-5 certi-fade-in"
              style={{ animationDelay: '50ms' }}
            >
              <div className="bg-white text-[#0A2540] rounded-2xl shadow-[0_28px_60px_-14px_rgba(6,24,43,0.55)] border border-slate-100 p-6 sm:p-7 space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#C9A227]">
                      Simulador de Contratação
                    </p>
                    <h2 className="font-display text-xl font-semibold text-[#0A2540] mt-0.5">
                      Consulte prazo e preço final
                    </h2>
                  </div>
                  <ShieldCheck className="w-6 h-6 text-[#0A2540] shrink-0" />
                </div>

                <div>
                  <label htmlFor="sim-service" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                    1. Tipo de Certidão ou Serviço
                  </label>
                  <select
                    id="sim-service"
                    value={simServiceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSimServiceId(nextId);
                      const target = services.find((s) => s.id === nextId);
                      if (target && !target.allowsRegistrationNumber) {
                        setSimHasMatricula(false);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540] transition-colors"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sim-uf" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                      2. Estado (UF)
                    </label>
                    <select
                      id="sim-uf"
                      value={simUf}
                      onChange={(e) => {
                        setSimUf(e.target.value);
                        setSimCity('');
                      }}
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540] transition-colors"
                    >
                      {availableUfs.map((st) => (
                        <option key={st.uf} value={st.uf}>
                          {st.uf} — {st.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sim-city" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                      3. Município
                    </label>
                    <select
                      id="sim-city"
                      value={effectiveSimCity}
                      onChange={(e) => setSimCity(e.target.value)}
                      disabled={availableCities.length === 0}
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] disabled:bg-slate-100 focus:outline-none focus:border-[#0A2540] transition-colors"
                    >
                      {availableCities.length === 0 ? (
                        <option value="">Sem municípios cadastrados</option>
                      ) : (
                        availableCities.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {simService?.allowsRegistrationNumber && (
                  <div>
                    <span className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                      4. Você possui o número da matrícula?
                    </span>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-full">
                      <button
                        type="button"
                        onClick={() => setSimHasMatricula(true)}
                        className={`px-3 py-2 text-xs font-semibold rounded-full transition-all duration-150 ${
                          simHasMatricula
                            ? 'bg-[#0A2540] text-white shadow-sm'
                            : 'text-slate-600 hover:text-[#0A2540]'
                        }`}
                      >
                        Sim (Até 4h úteis)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimHasMatricula(false)}
                        className={`px-3 py-2 text-xs font-semibold rounded-full transition-all duration-150 ${
                          !simHasMatricula
                            ? 'bg-[#0A2540] text-white shadow-sm'
                            : 'text-slate-600 hover:text-[#0A2540]'
                        }`}
                      >
                        Só endereço (5d úteis)
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Preço final ({effectiveSimCity || simUf})
                    </p>
                    <p className="font-mono-tabular text-lg font-bold text-[#0A2540] mt-0.5">
                      {simPriceSummary ? simPriceSummary.label : 'Sob consulta local'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-slate-500">Prazo estimado</p>
                    <p className="text-xs font-semibold text-[#0A2540] mt-0.5 flex items-center justify-end gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C9A227]" />
                      <span>
                        {simService?.allowsRegistrationNumber && simHasMatricula
                          ? 'Até 4 horas úteis'
                          : 'Até 5 dias úteis'}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartRequest(simService?.id, simUf, effectiveSimCity || undefined)}
                  className="group certi-btn-primary w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full"
                >
                  <span>Selecionar Serventia e Solicitar</span>
                  <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-column SLA Strip + Instant State Launch Bar */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="pt-3 border-t border-slate-200 hover:border-[#C9A227] transition-colors">
              <p className="text-xs font-medium text-slate-500">Abrangência Operacional</p>
              <p className="font-display text-2xl font-semibold text-[#0A2540] mt-1 tabular-nums">
                27 UFs do Brasil
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Base nacional de cartórios pré-organizada por especialidade.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 hover:border-[#C9A227] transition-colors">
              <p className="text-xs font-medium text-slate-500">Com Número de Matrícula</p>
              <p className="font-display text-2xl font-semibold text-[#0A2540] mt-1 tabular-nums">
                Até 4 horas úteis
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Início imediato em horário comercial após confirmação do pagamento.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 hover:border-[#C9A227] transition-colors">
              <p className="text-xs font-medium text-slate-500">Apenas com Endereço</p>
              <p className="font-display text-2xl font-semibold text-[#0A2540] mt-1 tabular-nums">
                Até 5 dias úteis
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Fluxo estruturado de pesquisa e localização na circunscrição.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 hover:border-[#C9A227] transition-colors">
              <p className="text-xs font-medium text-slate-500">Transparência Comercial</p>
              <p className="font-display text-2xl font-semibold text-[#0A2540] mt-1">
                Preço Final Fechado
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Valor visível antes do pagamento via Pix ou Cartão de Crédito.
              </p>
            </div>
          </div>

          {/* Direct State Shortcuts */}
          <div className="pt-6 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0A2540]">
              <MapPin className="w-4 h-4 text-[#C9A227] shrink-0" />
              <span>Acesso rápido por Estado:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_STATE_SHORTCUTS.map((st) => (
                <button
                  key={st.uf}
                  type="button"
                  onClick={() => onStartRequest(services[0]?.id, st.uf)}
                  className="certi-btn-outline px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] bg-slate-50 hover:bg-[#0A2540] hover:text-white border border-slate-200 hover:border-[#0A2540] rounded-full whitespace-nowrap shrink-0"
                >
                  {st.uf} · {st.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onStartRequest()}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] hover:text-[#C9A227] rounded-full transition-colors whitespace-nowrap shrink-0"
              >
                Todos os 27 estados
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Principais Serviços: Asymmetric Editorial Layout */}
      <section className="certi-cv-section py-16 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-[#C9A227]">
                Catálogo Nacional de Serviços
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#0A2540] mt-1">
                Principais certidões e pesquisas imobiliárias
              </h2>
            </div>
            <button
              type="button"
              onClick={onViewServices}
              className="group certi-btn-outline inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0A2540] bg-white border border-slate-300 hover:border-[#0A2540] rounded-full self-start md:self-auto whitespace-nowrap shrink-0"
            >
              <span>Ver todos os {services.length} serviços</span>
              <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-1" />
            </button>
          </div>

          {/* Asymmetric Top Row (Featured Services 01 & 02) */}
          {featuredLeadService && featuredSecondService && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
              {/* Featured 01 — Light Elevated Card */}
              <div className="lg:col-span-7 certi-card-interactive bg-white border border-slate-200 rounded-2xl p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-3">
                    <span>01 · {featuredLeadService.category}</span>
                    <span className="text-[#0A2540] font-medium">
                      {featuredLeadService.compatibleSpecialties.join(' / ')}
                    </span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A2540]">
                    {featuredLeadService.title}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed mt-3">
                    {featuredLeadService.fullDescription || featuredLeadService.shortDescription}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 mt-4 pt-4 border-t border-slate-100 leading-relaxed">
                    <strong className="text-[#0A2540] font-semibold">Finalidade:</strong>{' '}
                    {featuredLeadService.purpose}
                  </p>
                </div>

                <div className="mt-7 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Valor a partir de</p>
                    <p className="font-mono-tabular text-xl font-bold text-[#0A2540]">
                      {minPricesByService.get(featuredLeadService.id)
                        ? formatCurrencyBRL(minPricesByService.get(featuredLeadService.id)!)
                        : 'Sob consulta local'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailService(featuredLeadService)}
                      className="certi-btn-outline px-4 py-2.5 text-xs font-semibold text-[#0A2540] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-full whitespace-nowrap"
                    >
                      Ver detalhes
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartRequest(featuredLeadService.id)}
                      className="group certi-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full whitespace-nowrap"
                    >
                      <span>Solicitar agora</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Featured 02 — Executive Navy Contrast Card */}
              <div className="lg:col-span-5 certi-card-interactive bg-[#0A2540] text-white border border-[#0A2540] rounded-2xl p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-300 mb-3">
                    <span>02 · {featuredSecondService.category}</span>
                    <FileText className="w-4 h-4 text-[#C9A227] shrink-0" />
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-white">
                    {featuredSecondService.title}
                  </h3>
                  <p className="text-sm text-slate-200 leading-relaxed mt-3">
                    {featuredSecondService.shortDescription}
                  </p>
                  <p className="text-xs text-slate-300 mt-4 pt-4 border-t border-white/15 leading-relaxed">
                    <strong className="text-[#C9A227] font-semibold">Finalidade:</strong>{' '}
                    {featuredSecondService.purpose}
                  </p>
                </div>

                <div className="mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-300">Valor a partir de</p>
                    <p className="font-mono-tabular text-xl font-bold text-white">
                      {minPricesByService.get(featuredSecondService.id)
                        ? formatCurrencyBRL(minPricesByService.get(featuredSecondService.id)!)
                        : 'Sob consulta local'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailService(featuredSecondService)}
                      className="certi-btn-outline p-2.5 text-slate-200 hover:text-white border border-white/20 rounded-full"
                      aria-label={`Ver detalhes de ${featuredSecondService.title}`}
                      title="Ver detalhes"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartRequest(featuredSecondService.id)}
                      className="group certi-btn-gold inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#0A2540] bg-[#C9A227] hover:bg-[#d8b33b] rounded-full whitespace-nowrap"
                    >
                      <span>Solicitar</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Secondary Services 2x2 Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {secondaryServices.map((service, idx) => {
              const minPrice = minPricesByService.get(service.id);
              return (
                <div
                  key={service.id}
                  className="group certi-card-interactive bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2.5">
                      <span>
                        {String(idx + 3).padStart(2, '0')} · {service.category}
                      </span>
                      <FileText className="w-4 h-4 text-[#C9A227] shrink-0" />
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#0A2540]">
                      {service.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mt-2">
                      {service.shortDescription}
                    </p>
                    <p className="text-xs text-slate-500 mt-4 pt-3.5 border-t border-slate-100 leading-relaxed">
                      <strong className="text-[#0A2540] font-semibold">Finalidade:</strong>{' '}
                      {service.purpose}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Valor a partir de</p>
                      <p className="font-mono-tabular text-base font-semibold text-[#0A2540]">
                        {minPrice ? formatCurrencyBRL(minPrice) : 'Sob consulta local'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDetailService(service)}
                        aria-label={`Ver detalhes de ${service.title}`}
                        className="certi-btn-outline p-2.5 text-slate-500 hover:text-[#0A2540] border border-slate-200 hover:border-slate-300 rounded-full"
                        title="Ver detalhes do serviço"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartRequest(service.id)}
                        className="group/btn certi-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full whitespace-nowrap"
                      >
                        <span>Solicitar</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#C9A227] transition-transform duration-200 group-hover/btn:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pontos Importantes do Site (Dynamic CRUD Section from Admin) */}
      {siteHighlights.length > 0 && (
        <section className="certi-cv-section bg-white border-b border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-semibold text-[#C9A227]">
                  Diferenciais e Padrão Operacional
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#0A2540] mt-1">
                  Por que contratar certidões com a CERTI
                </h2>
              </div>
              <button
                type="button"
                onClick={onGoTracking}
                className="group certi-btn-outline text-xs font-semibold text-[#0A2540] bg-slate-50 hover:bg-slate-100 border border-slate-200 px-4 py-2 rounded-full transition-colors inline-flex items-center gap-1.5 self-start md:self-auto"
              >
                <span>Já possui protocolo? Acompanhar pedido</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {siteHighlights.map((hl, index) => (
                <article
                  key={hl.id}
                  className="group certi-card-interactive bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
                >
                  <HighlightImage src={hl.imageUrl} alt={hl.title} />
                  <div className="p-6 flex-1 flex flex-col">
                    <p className="text-xs font-medium text-slate-500 tabular-nums mb-2">
                      {String(index + 1).padStart(2, '0')} · Destaque institucional
                    </p>
                    <h3 className="font-display text-xl font-semibold text-[#0A2540] leading-snug">
                      {hl.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mt-3 flex-1">
                      {hl.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Como Funciona Interativo + Público-alvo */}
      <section className="certi-cv-section py-16 bg-[#0A2540] text-white border-b border-[#C9A227]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#C9A227]">
                  Fluxo de Ponta a Ponta
                </p>
                <h2 className="font-display text-3xl font-semibold text-white mt-1">
                  Da solicitação ao recebimento em 4 etapas claras
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {WORKFLOW_STEPS.map((stepItem, idx) => {
                  const isActive = activeWorkflowIdx === idx;
                  return (
                    <button
                      key={stepItem.code}
                      type="button"
                      onClick={() => setActiveWorkflowIdx(idx)}
                      className={`text-left border p-5 rounded-2xl transition-all duration-150 ${
                        isActive
                          ? 'border-[#C9A227] bg-white/[0.11] shadow-lg'
                          : 'border-white/15 bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/30'
                      }`}
                    >
                      <p className="font-mono-tabular text-xs text-[#C9A227] mb-1.5">
                        {stepItem.code} · {stepItem.tag}
                      </p>
                      <h3 className="font-sans text-base font-semibold text-white">
                        {stepItem.title}
                      </h3>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                        {stepItem.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div
                key={activeWorkflow.code}
                className="p-6 border border-[#C9A227]/40 bg-white/[0.05] rounded-2xl certi-fade-in"
              >
                <p className="text-xs font-semibold text-[#C9A227]">
                  Etapa {activeWorkflow.code} · {activeWorkflow.title}
                </p>
                <p className="text-sm text-slate-200 leading-relaxed mt-2">
                  {activeWorkflow.detail}
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 border border-white/15 p-8 rounded-2xl bg-white/[0.04] flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#C9A227]">
                  Quem Atendemos
                </p>
                <h3 className="font-display text-2xl font-semibold text-white mt-1.5">
                  Feito para quem exige precisão documental
                </h3>
                <ul className="mt-6 grid grid-cols-1 gap-2.5">
                  {TARGET_AUDIENCES.map((item) => (
                    <li key={item} className="flex items-center gap-3 text-sm text-slate-200">
                      <Check className="w-4 h-4 text-[#C9A227] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-white/10 space-y-3">
                <button
                  type="button"
                  onClick={() => onStartRequest()}
                  className="certi-btn-gold w-full py-3.5 px-6 bg-[#C9A227] hover:bg-[#d8b33b] text-[#0A2540] text-sm font-semibold rounded-full"
                >
                  Iniciar Solicitação Agora
                </button>
                <button
                  type="button"
                  onClick={onGoTracking}
                  className="certi-btn-outline w-full py-3 px-6 border border-white/25 hover:bg-white/10 text-white text-xs font-semibold rounded-full"
                >
                  Consultar Pedido Existente
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive FAQ Accordion */}
      <section className="certi-cv-section py-16 bg-slate-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <p className="text-xs font-semibold text-[#C9A227]">
              Esclarecimentos Operacionais
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#0A2540] mt-1">
              Perguntas Frequentes sobre a CERTI
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.question}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden transition-colors hover:border-slate-300"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <span className="font-sans text-sm sm:text-base font-semibold text-[#0A2540]">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#C9A227] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <div className="certi-accordion-panel" data-open={isOpen ? 'true' : 'false'}>
                    <div className="certi-accordion-inner">
                      <div className="px-6 pb-5 pt-2 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                        {item.answer}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Service Detail Modal */}
      {detailService && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-svc-title"
        >
          <div className="bg-white text-[#0A2540] max-w-xl w-full p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#C9A227]">
                  {detailService.category}
                </p>
                <h3 id="modal-svc-title" className="font-display text-2xl font-semibold text-[#0A2540] mt-1">
                  {detailService.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailService(null)}
                className="p-2 text-slate-500 hover:text-[#0A2540] rounded-full hover:bg-slate-100 transition-colors"
                aria-label="Fechar detalhes"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <p>{detailService.fullDescription || detailService.shortDescription}</p>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                <p>
                  <strong className="text-[#0A2540]">Finalidade:</strong> {detailService.purpose}
                </p>
                <p>
                  <strong className="text-[#0A2540]">Especialidades compatíveis:</strong>{' '}
                  {detailService.compatibleSpecialties.join(' / ')}
                </p>
                <p>
                  <strong className="text-[#0A2540]">Regra de prazo:</strong>{' '}
                  {detailService.baseTurnaroundNote}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDetailService(null)}
                className="px-5 py-2.5 text-sm font-medium text-slate-600 hover:text-[#0A2540] rounded-full hover:bg-slate-100 transition-colors"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = detailService.id;
                  setDetailService(null);
                  onStartRequest(targetId);
                }}
                className="certi-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full"
              >
                <span>Solicitar este serviço</span>
                <ArrowRight className="w-4 h-4 text-[#C9A227]" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
