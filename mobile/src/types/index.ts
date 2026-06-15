// Papéis de usuário
export type UserRole = 'idoso' | 'familiar' | 'cuidador';

// Canal de mensagem
export type MessageChannel = 'chat' | 'lembrete' | 'alerta';

// Contexto de mensagem
export type MessageContext = 'medicacao' | 'consulta' | 'objeto' | 'geral';

// Categoria de lembrete
export type ReminderCategory = 'medicacao' | 'consulta' | 'alimentacao' | 'geral';

// Origem do lembrete
export type ReminderOrigin = 'manual' | 'ocr' | 'ia';

// Tipo de evento de risco
export type RiskEventType = 'queda' | 'inatividade' | 'anomalia';

// Entidades de domínio
export interface Usuario {
  usuarioId: string;
  nome: string;
  email: string;
  telefone?: string;
  dataNascimento?: string;
  papel: UserRole;
  ativo: boolean;
  criadoEm: string;
}

export interface Lembrete {
  lembreteId: string;
  usuarioId: string;
  titulo: string;
  descricao?: string;
  categoria: ReminderCategory;
  dataHora: string;
  recorrencia?: string;
  origem: ReminderOrigin;
  notificado: boolean;
  criadoEm: string;
}

export interface Mensagem {
  mensagemId: string;
  remetenteId: string;
  destinatarioId: string;
  canal: MessageChannel;
  conteudo: string;
  enviadaEm: string;
  lida: boolean;
  imagemRelacionadaId?: string;
  contexto: MessageContext;
}

export interface Imagem {
  imagemId: string;
  usuarioId: string;
  caminhoArquivo: string;
  capturadaEm: string;
  finalidade: 'reconhecimento-objeto' | 'ajuda-memoria' | 'incidente';
  rotulosIA?: string[];
  confiancaMedia?: number;
  privada: boolean;
}

export interface EventoRisco {
  eventoId: string;
  usuarioId: string;
  tipo: RiskEventType;
  confianca: number;
  framesConfirmacao: number;
  imagemRelacionadaId?: string;
  detectadoEm: string;
  notificadoEm?: string;
  falsoPositivo: boolean;
}

// Autenticação
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginCredentials {
  email: string;
  senha: string;
}
