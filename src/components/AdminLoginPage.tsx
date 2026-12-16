import { useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import type { AuthUser } from '../types/certi.ts';
import { safeJsonResponse } from '../utils/http.ts';
import { BrandMark } from './BrandMark.tsx';

interface AdminLoginPageProps {
  initialError?: string;
  onLoginSuccess: (token: string, user: AuthUser) => void;
  onBackToSite: () => void;
}

export function AdminLoginPage({ initialError = '', onLoginSuccess, onBackToSite }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await safeJsonResponse<{ token: string; user: AuthUser }>(
        response,
        'Falha ao autenticar no painel administrativo.',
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

  return (
    <div className="min-h-[82vh] bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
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
          <p className="text-xs font-semibold text-[#C9A227]">
            Acesso Restrito
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#0A2540] mt-1">
            Área Administrativa CERTI
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Entre com suas credenciais de Administrador ou Operador para gerenciar pedidos, preços, serventias e conteúdos do site.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="adm-email" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
              E-mail
            </label>
            <input
              id="adm-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@dominio.com"
              required
              autoComplete="email"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          <div>
            <label htmlFor="adm-password" className="block text-xs font-semibold text-[#0A2540] mb-1.5">
              Senha
            </label>
            <input
              id="adm-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="certi-btn-primary w-full py-3 px-5 bg-[#0A2540] hover:bg-[#13385f] text-white text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Lock className="w-4 h-4 text-[#C9A227]" />
            <span>{loading ? 'Autenticando...' : 'Entrar no Painel'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
