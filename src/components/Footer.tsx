import { memo, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { BrandMark } from './BrandMark.tsx';
import type { PublicRoute } from './Header.tsx';

interface FooterProps {
  onNavigate: (route: PublicRoute) => void;
}

export const Footer = memo(function Footer({ onNavigate }: FooterProps) {
  const [lgpdOpen, setLgpdOpen] = useState(false);

  return (
    <footer className="certi-cv-section bg-[#0A2540] text-white border-t border-[#C9A227]/30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          <div className="md:col-span-5 space-y-4">
            <BrandMark inverted onClick={() => onNavigate('home')} />
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              Central Nacional de Certidões e Inteligência Imobiliária. Seu imóvel merece atenção aos detalhes.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed max-w-md">
              Aviso institucional: A CERTI não é cartório nem emissora oficial de certidões. Atua exclusivamente na intermediação operacional da solicitação, obtenção e organização de documentos junto às fontes competentes.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="font-sans text-xs font-semibold tracking-wide text-[#C9A227]">
              Navegação
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-white transition-colors"
                >
                  Página Inicial
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="hover:text-white transition-colors"
                >
                  Catálogo de Serviços
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('request')}
                  className="hover:text-white transition-colors"
                >
                  Solicitar Certidão
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('tracking')}
                  className="hover:text-white transition-colors"
                >
                  Acompanhar Pedido
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="font-sans text-xs font-semibold tracking-wide text-[#C9A227]">
              Atendimento e Privacidade
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Atendimento nacional de segunda a sexta-feira, das 09h às 18h (horário de Brasília).
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <a
                href="https://wa.me/5521999990000?text=Ol%C3%A1%2C%20gostaria%20de%20atendimento%20da%20CERTI%20sobre%20certid%C3%B5es%20imobili%C3%A1rias."
                target="_blank"
                rel="noopener noreferrer"
                className="certi-btn-gold inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#0A2540] bg-[#C9A227] hover:bg-[#d8b33b] rounded-full whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Atendimento via WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => setLgpdOpen(true)}
                className="text-xs text-slate-300 hover:text-white underline underline-offset-4"
              >
                Política de Privacidade e LGPD
              </button>
            </div>
          </div>
        </div>

        {/* Bottom row with centered discreet Admin link */}
        <div className="pt-8 grid grid-cols-1 md:grid-cols-3 items-center gap-4 text-xs text-slate-400">
          <div className="text-center md:text-left">
            © {new Date().getFullYear()} CERTI · Todos os direitos reservados.
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => onNavigate('admin-login')}
              className="text-xs text-slate-400 hover:text-[#C9A227] transition-colors tracking-wide px-4 py-1.5 rounded-full hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#C9A227]"
            >
              Área Administrativa
            </button>
          </div>

          <div className="text-center md:text-right">
            Abrangência em todo o território brasileiro
          </div>
        </div>
      </div>

      {/* LGPD Modal */}
      {lgpdOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lgpd-title"
        >
          <div className="bg-white text-[#0A2540] max-w-2xl w-full p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-semibold text-[#C9A227]">
                  Conformidade LGPD · Lei nº 13.709/2018
                </p>
                <h2 id="lgpd-title" className="font-display text-2xl font-semibold text-[#0A2540] mt-1">
                  Política de Privacidade e Proteção de Dados
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLgpdOpen(false)}
                className="p-2 text-slate-500 hover:text-[#0A2540] rounded-full hover:bg-slate-100 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm text-slate-700 leading-relaxed">
              <p>
                A <strong>CERTI — Central Nacional de Certidões e Inteligência Imobiliária</strong> trata os dados pessoais informados exclusivamente para a execução operacional dos pedidos de intermediação de certidões imobiliárias, emissão de protocolos e entrega documental segura.
              </p>
              <p>
                <strong>Armazenamento e Acesso Restrito:</strong> Todos os documentos e certidões emitidos são armazenados com acesso restrito, protegidos por links assinados vinculados ao protocolo e e-mail do solicitante. Dados completos de cartão de crédito nunca são armazenados pela plataforma.
              </p>
              <p>
                <strong>Direitos do Titular:</strong> Você pode solicitar confirmação de tratamento, correção cadastral ou eliminação de dados não sujeitos a obrigação legal de guarda mediante solicitação ao suporte oficial.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setLgpdOpen(false)}
                className="certi-btn-primary px-6 py-2.5 bg-[#0A2540] text-white text-sm font-semibold rounded-full hover:bg-[#13365b]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
});
