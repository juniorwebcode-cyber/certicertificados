export type NotarySpecialty =
  | 'Registro de Imóveis'
  | 'Tabelionato de Notas'
  | 'Ofícios de Protesto'
  | 'Registro Civil das Pessoas Naturais'
  | 'Registro de Títulos e Documentos e RCPJ';

export type OrderStatus =
  | 'pedido_criado'
  | 'aguardando_pagamento'
  | 'pagamento_confirmado'
  | 'em_processamento'
  | 'solicitado_emissor'
  | 'documento_recebido'
  | 'documento_disponibilizado'
  | 'documento_entregue'
  | 'pagamento_recusado'
  | 'cancelado'
  | 'reembolso'
  | 'pendencia_informacoes'
  | 'servico_indisponivel'
  | 'solicitacao_nao_concluida';

export type PaymentMethod = 'pix' | 'cartao';
export type PaymentStatus = 'pendente' | 'confirmado' | 'recusado' | 'reembolsado';
export type RequestMode = 'matricula' | 'endereco';
export type UserRole = 'administrador' | 'operador';

export interface ServiceItem {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  purpose: string;
  category: string;
  requiresNotary: boolean;
  allowsRegistrationNumber: boolean;
  active: boolean;
  sortOrder: number;
  baseTurnaroundNote: string;
  compatibleSpecialties: NotarySpecialty[];
  updatedAt: string;
}

export interface NotaryOffice {
  id: string;
  uf: string;
  city: string;
  name: string;
  cns: string;
  specialties: NotarySpecialty[];
  address: string;
  phone: string;
  active: boolean;
  updatedAt: string;
}

export interface PricingRule {
  id: string;
  uf: string;
  city: string;
  notaryId: string;
  notaryName: string;
  serviceId: string;
  serviceTitle: string;
  finalPriceCents: number;
  active: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  pricingRuleId: string;
  uf: string;
  city: string;
  notaryName: string;
  serviceTitle: string;
  previousPriceCents: number;
  newPriceCents: number;
  active: boolean;
  changedBy: string;
  changedAt: string;
}

export interface SiteHighlight {
  id: string;
  title: string;
  description: string;
  displayOrder: number;
  active: boolean;
  imageUrl: string;
  imagePathname: string;
  updatedAt: string;
}

export interface ClientRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  documentNumber: string;
  city: string;
  uf: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  label: string;
  note: string;
  actor: string;
  timestamp: string;
}

export interface EmailNotificationLog {
  id: string;
  event: string;
  recipient: string;
  subject: string;
  sentAt: string;
}

export interface OrderRecord {
  id: string;
  protocol: string;
  trackingHash: string;
  serviceId: string;
  serviceTitle: string;
  uf: string;
  city: string;
  notaryId: string;
  notaryName: string;
  pricingRuleId: string;
  priceCents: number;
  requestMode: RequestMode;
  registrationNumber: string;
  propertyAddress: string;
  propertyNotes: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientDocument: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  estimatedDeadlineLabel: string;
  estimatedHours: number;
  isPaused: boolean;
  pendingReason: string;
  documentBlobUrl: string;
  documentPathname: string;
  documentFileName: string;
  documentDownloadPath?: string;
  statusHistory: StatusHistoryEntry[];
  emailNotifications: EmailNotificationLog[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderTrackingSummary {
  trackingHash: string;
  protocol: string;
  serviceTitle: string;
  uf: string;
  city: string;
  notaryName: string;
  requestMode: RequestMode;
  priceCents: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  estimatedDeadlineLabel: string;
  isPaused: boolean;
  pendingReason: string;
  documentAvailable: boolean;
  documentFileName: string;
  documentDownloadPath: string;
  statusHistory: StatusHistoryEntry[];
  emailNotifications: EmailNotificationLog[];
  createdAt: string;
  updatedAt: string;
}

export interface OperatorUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface ClientAuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  documentNumber: string;
  city: string;
  uf: string;
  role: 'cliente';
}

export interface ClientOrderSummary extends OrderTrackingSummary {
  id: string;
  registrationNumber: string;
  propertyAddress: string;
  propertyNotes: string;
  paymentStatus: PaymentStatus;
}

export interface BlobFileRecord {
  url: string;
  pathname: string;
  size: number;
  uploadedAt: string;
  contentType?: string;
}

export interface ActivityLogEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  timestamp: string;
}

