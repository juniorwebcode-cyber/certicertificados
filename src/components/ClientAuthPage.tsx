import { useState } from 'react';
import { ArrowLeft, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import type { ClientAuthUser } from '../types/certi.ts';
import { safeJsonResponse } from '../utils/http.ts';
import { BrandMark } from './BrandMark.tsx';

interface ClientAuthPageProps {
  onLoginSuccess: (token: string, user: ClientAuthUser) => void;
  onBackToSite: () => void;
}

export function ClientAuthPage({ onLoginSuccess, onBackToSite }: ClientAuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const endpoint = mode === 'login' ? '/api/client/login' : '/api/client/register';
      const payload =
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim(),
              documentNumber: documentNumber.trim(),
              password,
            };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await safeJsonResponse<{ token: string; user: ClientAuthUser }>(
        response,
        mode === 'login'
          ? 'Não foi possível entrar na sua conta.'
          : 'Não foi possível concluir o cadastro.',
      );

      if (!data.token || !data.user) {
        throw new Error('Resposta de autenticação incompleta do servidor.');
      }

      onLoginSuccess(data.token, data.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao conectar ao servidor.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoAccount = (demoEmail: string) => {
    setMode('login');
    setErrorMsg('');
    setEmail(demoEmail);
    setPassword('cliente123');
  };

  return (
    <div className="min-h-[82vh] bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <BrandMark onClick={onBackToSite} />
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0A2540] px-3 py-1.5 rounded-full hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao site</span>
          </button>
        </div>

        <div className="pb-5 border-b border-slate-200">
          <p className="text-xs font-semibold text-[#C9A227]">Área do Cliente CERTI</p>
          <h1 className="font-display text-2xl font-semibold text-[#0A2540] mt-1">
            {mode === 'login' ? 'Acesse seus pedidos e certidões' : 'Crie sua conta na CERTI'}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            {mode === 'login'
              ? 'Acompanhe o andamento em tempo real e baixe os documentos emitidos diretamente no seu painel.'
              : 'Se você já fez pedidos com seu e-mail anteriormente, eles aparecerão automaticamente após o cadastro.'}
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-full mt-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg('');
            }}
            className={`py-2 px-4 text-xs font-semibold rounded-full transition-all ${
              mode === 'login'
                ? 'bg-[#0A2540] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0A2540]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg('');
            }}
            className={`py-2 px-4 text-xs font-semibold rounded-full transition-all ${
              mode === 'register'
                ? 'bg-[#0A2540] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0A2540]'
            }`}
          >
            Criar Conta
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="cli-auth-name" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                Nome Completo ou Razão Social
              </label>
              <input
                id="cli-auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome completo"
                required
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          )}

          <div>
            <label htmlFor="cli-auth-email" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
              E-mail
            </label>
            <input
              id="cli-auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com.br"
              required
              autoComplete="email"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cli-auth-phone" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                  Telefone / WhatsApp
                </label>
                <input
                  id="cli-auth-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(21) 99999-0000"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                />
              </div>

              <div>
                <label htmlFor="cli-auth-doc" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
                  CPF ou CNPJ (Opcional)
                </label>
                <input
                  id="cli-auth-doc"
                  type="text"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="000.000.000-00"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="cli-auth-password" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
              Senha {mode === 'register' && <span className="font-normal text-slate-500">(mín. 6 caracteres)</span>}
            </label>
            <input
              id="cli-auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={mode === 'register' ? 6 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="certi-btn-primary w-full py-3 px-5 bg-[#0A2540] hover:bg-[#13385f] text-white text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {mode === 'login' ? (
              <>
                <LogIn className="w-4 h-4 text-[#C9A227]" />
                <span>{loading ? 'Entrando...' : 'Entrar na Minha Conta'}</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 text-[#C9A227]" />
                <span>{loading ? 'Criando conta...' : 'Criar Conta e Acessar Painel'}</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 text-[#0A2540] font-medium">
            <ShieldCheck className="w-4 h-4 text-[#C9A227]" />
            <span>Contas de demonstração disponíveis para teste rápido:</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fillDemoAccount('mariana.duarte@exemplo.com.br')}
              className="text-[#0A2540] underline underline-offset-4 hover:text-[#C9A227]"
            >
              Mariana Duarte (RJ)
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => fillDemoAccount('ricardo.almeida@exemplo.com.br')}
              className="text-[#0A2540] underline underline-offset-4 hover:text-[#C9A227]"
            >
              Ricardo Almeida (SP)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
