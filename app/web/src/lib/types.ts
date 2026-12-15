export interface User {
  id: string;
  email: string;
  name: string;
  displayName?: string | null;
  role: "USER" | "ADMIN" | "PROFESSIONAL" | "PRESIDENT" | "CONTABILIDADE" | "EDITOR";
  cpf: string | null;
  rg: string | null;
  matricula: string | null;
  status: string;
  org: string | null;
  since: string;
  createdAt: string;
  updatedAt: string;
  photoUrl: string | null;
  avatarUrl: string | null;
  specialty: string | null;
  tokenVersion?: number;
  mustChangePassword?: boolean;
  twoFactorEnabled?: boolean;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  content: string;
  read: boolean;
  createdAt: string;
}

export interface ScheduleSlot {
  id: string;
  professionalId: string;
  professional?: User;
  date: string;
  time: string;
  status: string;
  schedule?: Schedule;
  createdAt: string;
  updatedAt: string;
}

export interface Schedule {
  id: string;
  userId: string;
  user?: User;
  slotId: string | null;
  slot?: ScheduleSlot;
  professionalId?: string | null;
  professionalName?: string | null;
  professionalEmail?: string | null;
  type: string;
  title: string;
  date: string;
  time: string;
  info: string | null;
  status: string;
  rawStatus?: string;
  isExpired?: boolean;
  canCancel?: boolean;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleSummary {
  total: number;
  upcoming: number;
  completed: number;
  expired: number;
  cancelled: number;
  noShow: number;
}

export interface PaginatedSchedulesResponse {
  items: Schedule[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: ScheduleSummary;
}

export type FinancialType = 'INCOME' | 'EXPENSE';

export interface FinancialRecord {
  id: string;
  description: string;
  amount: number;
  type: FinancialType;
  category: string;
  date: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MonthlyStats {
  month: string;
  income: number;
  expense: number;
}

export interface FinancialStats {
  balance: number;
  totalIncome: number;
  totalExpense: number;
  monthly: MonthlyStats[];
}

export interface Benefit {
  id: string;
  title: string;
  tag: string;
  description: string;
  details: string | null;
  image: string | null;
  icon: string | null;
  location: string | null;
  amenities: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Notice {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  type: string;
  tags: string[];
  coverImage: string | null;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type Article = Notice;

export type DependentRelationship =
  | "CONJUGE"
  | "COMPANHEIRO"
  | "FILHO"
  | "FILHA"
  | "ENTEADO"
  | "PAI"
  | "MAE"
  | "OUTRO";

export type DependentStatus = "PENDENTE" | "APROVADO" | "REJEITADO";

export interface Dependent {
  id: string;
  userId: string;
  name: string;
  relationship: DependentRelationship;
  birthDate: string;
  cpf: string | null;
  status: DependentStatus;
  active: boolean;
  documentKey: string | null;
  documentMimeType: string | null;
  reviewNotes: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DependentReviewItem extends Dependent {
  user: {
    id: string;
    name: string;
    email: string;
    matricula: string | null;
    org: string | null;
    cpf: string | null;
  };
  reviewedBy: {
    id: string;
    name: string;
    role: string;
  } | null;
}

export interface DependentReviewQueueResponse {
  items: DependentReviewItem[];
  counts: {
    pending: number;
    approved: number;
    rejected: number;
  };
}

export interface PublicDependent {
  name: string;
  relationship: DependentRelationship;
}

