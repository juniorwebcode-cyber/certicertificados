import { OrderStatus, RequestMode } from '../types/certi.ts';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger'; stepIndex: number }
> = {
  pedido_criado: { label: 'Pedido criado', tone: 'neutral', stepIndex: 1 },
  aguardando_pagamento: { label: 'Aguardando pagamento', tone: 'warning', stepIndex: 2 },
  pagamento_confirmado: { label: 'Pagamento confirmado', tone: 'info', stepIndex: 3 },
  em_processamento: { label: 'Solicitação em processamento', tone: 'info', stepIndex: 4 },
  solicitado_emissor: { label: 'Solicitação realizada junto ao emissor', tone: 'info', stepIndex: 5 },
  documento_recebido: { label: 'Documento recebido', tone: 'info', stepIndex: 6 },
  documento_disponibilizado: { label: 'Documento disponibilizado', tone: 'success', stepIndex: 7 },
  documento_entregue: { label: 'Documento entregue', tone: 'success', stepIndex: 8 },
  pagamento_recusado: { label: 'Pagamento recusado', tone: 'danger', stepIndex: 0 },
  cancelado: { label: 'Cancelado', tone: 'danger', stepIndex: 0 },
  reembolso: { label: 'Reembolso processado', tone: 'neutral', stepIndex: 0 },
  pendencia_informacoes: { label: 'Pendência de informações (Prazo pausado)', tone: 'warning', stepIndex: 0 },
  servico_indisponivel: { label: 'Serviço indisponível', tone: 'danger', stepIndex: 0 },
  solicitacao_nao_concluida: { label: 'Solicitação não concluída', tone: 'danger', stepIndex: 0 },
};

export const PRIMARY_PIPELINE_STATUSES: OrderStatus[] = [
  'pedido_criado',
  'aguardando_pagamento',
  'pagamento_confirmado',
  'em_processamento',
  'solicitado_emissor',
  'documento_recebido',
  'documento_disponibilizado',
  'documento_entregue',
];

export const EXCEPTION_STATUSES: OrderStatus[] = [
  'pendencia_informacoes',
  'pagamento_recusado',
  'cancelado',
  'reembolso',
  'servico_indisponivel',
  'solicitacao_nao_concluida',
];

export function formatCurrencyBRL(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100);
}

export function formatDateTimeBR(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Calcula regra automática de prazo CERTI:
 * - Com número de matrícula -> até 4 horas úteis (dias úteis seg-sex, 09h às 18h)
 * - Apenas com endereço -> até 5 dias úteis
 */
export function calculateDeadlineRule(requestMode: RequestMode): {
  estimatedDeadlineLabel: string;
  estimatedHours: number;
  ruleExplanation: string;
} {
  if (requestMode === 'matricula') {
    return {
      estimatedDeadlineLabel: 'Até 4 horas úteis',
      estimatedHours: 4,
      ruleExplanation:
        'Contagem em horário comercial (segunda a sexta, das 09h às 18h, exceto feriados) a partir da confirmação do pagamento.',
    };
  }
  return {
    estimatedDeadlineLabel: 'Até 5 dias úteis',
    estimatedHours: 40,
    ruleExplanation:
      'Prazo aplicado para solicitações sem número de matrícula (pesquisa e localização por endereço completo). Contagem em dias úteis.',
  };
}

export function estimateDeliveryDateLabel(requestMode: RequestMode, startDate = new Date()): string {
  const result = new Date(startDate.getTime());
  if (requestMode === 'matricula') {
    // Advance 4 business hours (09:00 - 18:00)
    let remainingMinutes = 4 * 60;
    while (remainingMinutes > 0) {
      const day = result.getDay();
      const hour = result.getHours();
      if (day === 0 || day === 6) {
        result.setDate(result.getDate() + 1);
        result.setHours(9, 0, 0, 0);
        continue;
      }
      if (hour < 9) {
        result.setHours(9, 0, 0, 0);
        continue;
      }
      if (hour >= 18) {
        result.setDate(result.getDate() + 1);
        result.setHours(9, 0, 0, 0);
        continue;
      }
      const minsLeftToday = (18 - hour) * 60 - result.getMinutes();
      if (remainingMinutes <= minsLeftToday) {
        result.setMinutes(result.getMinutes() + remainingMinutes);
        remainingMinutes = 0;
      } else {
        remainingMinutes -= minsLeftToday;
        result.setDate(result.getDate() + 1);
        result.setHours(9, 0, 0, 0);
      }
    }
  } else {
    // Advance 5 business days
    let businessDays = 5;
    while (businessDays > 0) {
      result.setDate(result.getDate() + 1);
      const day = result.getDay();
      if (day !== 0 && day !== 6) {
        businessDays -= 1;
      }
    }
    result.setHours(18, 0, 0, 0);
  }
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(result);
}
