import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Clock, FileText, MapPin } from 'lucide-react';
import { BRAZILIAN_STATES } from '../data/seedCatalog.ts';
import type { NotaryOffice, PricingRule, ServiceItem } from '../types/certi.ts';
import { formatCurrencyBRL } from '../utils/businessTime.ts';

interface ServicesPageProps {
  services: ServiceItem[];
  notaries: NotaryOffice[];
  pricingRules: PricingRule[];
  onSelectService: (serviceId: string, presetUf?: string, presetCity?: string) => void;
}

export function ServicesPage({
  services,
  notaries,
  pricingRules,
  onSelectService,
}: ServicesPageProps) {
  const [filterUf, setFilterUf] = useState<string>('');
  const [filterCity, setFilterCity] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map((s) => s.category)));
    return ['Todos', ...unique];
  }, [services]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'Todos') return services;
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory]);

  const availableUfs = useMemo(() => {
    const ufs = new Set(notaries.map((n) => n.uf));
    return BRAZILIAN_STATES.filter((st) => ufs.has(st.uf));
  }, [notaries]);

  const availableCities = useMemo(() => {
    if (!filterUf) return [];
    const cities = new Set(
      notaries.filter((n) => n.uf === filterUf).map((n) => n.city),
    );
    return Array.from(cities).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [notaries, filterUf]);

  const rulesByService = useMemo(() => {
    const map = new Map<string, PricingRule[]>();
    for (const rule of pricingRules) {
      if (!rule.active) continue;
      const list = map.get(rule.serviceId);
      if (list) {
        list.push(rule);
      } else {
        map.set(rule.serviceId, [rule]);
      }
    }
    return map;
  }, [pricingRules]);

  const getPriceSummary = (serviceId: string) => {
    let matches = rulesByService.get(serviceId) || [];
    if (filterUf) {
      matches = matches.filter((r) => r.uf === filterUf);
    }
    if (filterCity) {
      matches = matches.filter((r) => r.city === filterCity);
    }
    if (matches.length === 0) {
      return {
        available: false,
        label: filterUf
          ? 'Sem preço cadastrado para este filtro'
          : 'Selecione estado e município na contratação',
      };
    }
    let min = matches[0].finalPriceCents;
    let max = matches[0].finalPriceCents;
    for (let i = 1; i < matches.length; i += 1) {
      const val = matches[i].finalPriceCents;
      if (val < min) min = val;
      if (val > max) max = val;
    }
    return {
      available: true,
      label:
        min === max
          ? formatCurrencyBRL(min)
          : `${formatCurrencyBRL(min)} a ${formatCurrencyBRL(max)}`,
    };
  };

  return (
    <div className="bg-slate-50 min-h-[75vh] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header & Location Price Preview Filter */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 mb-8 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold text-[#C9A227]">
                Catálogo Oficial CERTI
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A2540] mt-1">
                Certidões e serviços documentais disponíveis
              </h1>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-2xl">
                Cada serviço apresenta descrição, finalidade, prazo padrão e valor final definido pela CERTI conforme Estado, Município e Serventia selecionados.
              </p>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="svc-filter-uf"
                  className="block text-xs font-semibold text-[#0A2540] mb-1.5"
                >
                  Consultar por Estado (UF)
                </label>
                <select
                  id="svc-filter-uf"
                  value={filterUf}
                  onChange={(e) => {
                    setFilterUf(e.target.value);
                    setFilterCity('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                >
                  <option value="">Todos os Estados</option>
                  {availableUfs.map((st) => (
                    <option key={st.uf} value={st.uf}>
                      {st.uf} — {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="svc-filter-city"
                  className="block text-xs font-semibold text-[#0A2540] mb-1.5"
                >
                  Município
                </label>
                <select
                  id="svc-filter-city"
                  value={filterCity}
                  disabled={!filterUf}
                  onChange={(e) => setFilterCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0A2540] disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-[#0A2540]"
                >
                  <option value="">Todos os municípios</option>
                  {availableCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Interactive Category Filter Buttons */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-2">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 text-xs font-semibold rounded-full border transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-[#0A2540] text-white border-[#0A2540] shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#0A2540] hover:text-[#0A2540]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Service Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredServices.map((service, index) => {
            const priceInfo = getPriceSummary(service.id);
            return (
              <motion.article
                key={service.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: index * 0.025 }}
                className="certi-card-interactive bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 mb-3">
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#C9A227]" />
                      {String(index + 1).padStart(2, '0')} · {service.category}
                    </span>
                    <span className="text-[#0A2540] font-medium text-right">
                      {service.compatibleSpecialties.join(' / ')}
                    </span>
                  </div>

                  <h2 className="font-display text-2xl font-semibold text-[#0A2540]">
                    {service.title}
                  </h2>

                  <p className="text-sm text-slate-600 leading-relaxed mt-3">
                    {service.fullDescription || service.shortDescription}
                  </p>

                  <div className="mt-5 pt-5 border-t border-slate-100 space-y-2.5 text-sm">
                    <p className="text-slate-700 leading-relaxed">
                      <strong className="font-semibold text-[#0A2540]">Finalidade:</strong>{' '}
                      {service.purpose}
                    </p>
                    <p className="flex items-center gap-2 text-slate-600 text-xs">
                      <Clock className="w-4 h-4 text-[#C9A227] shrink-0" />
                      <span>{service.baseTurnaroundNote}</span>
                    </p>
                    {filterUf && (
                      <p className="flex items-center gap-2 text-slate-600 text-xs">
                        <MapPin className="w-4 h-4 text-[#0A2540] shrink-0" />
                        <span>
                          Filtro aplicado: {filterUf}
                          {filterCity ? ` · ${filterCity}` : ''}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Preço final CERTI</p>
                    <p
                      className={`font-mono-tabular text-lg font-semibold ${
                        priceInfo.available ? 'text-[#0A2540]' : 'text-amber-700 text-sm'
                      }`}
                    >
                      {priceInfo.label}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectService(service.id, filterUf || undefined, filterCity || undefined)
                    }
                    className="group certi-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13385f] rounded-full whitespace-nowrap shrink-0"
                  >
                    <span>Contratar Serviço</span>
                    <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
