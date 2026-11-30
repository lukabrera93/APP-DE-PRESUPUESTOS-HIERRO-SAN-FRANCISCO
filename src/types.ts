export type ThemePreference = 'auto' | 'light' | 'dark';

export type TabId = 'presupuesto' | 'historial' | 'materiales' | 'inventario' | 'respaldo';

export type BudgetStatus = 'draft' | 'confirmed';

export interface UserProfile {
  ownerId: string;
  displayName?: string;
  defaultMaker?: string;
  themePreference: ThemePreference;
  lastBackupAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Material {
  id: string;
  ownerId: string;
  name: string;
  price: number;
  margin: number;
  stock: number;
  createdAt: number;
  updatedAt: number;
}

export interface BudgetLine {
  id: string;
  ownerId: string;
  budgetId: string;
  materialId: string;
  name: string;
  qty: number;
  price: number;
  margin: number;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface Budget {
  id: string;
  ownerId: string;
  client: string;
  maker: string;
  date: string;
  status: BudgetStatus;
  totalAmount: number;
  lineCount: number;
  stockShortages?: string[];
  confirmedAt?: number;
  createdAt: number;
  updatedAt: number;
}

// Blueprint boundary constants synced verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  NAME_MAX: 120,
  CLIENT_MAX: 120,
  MAKER_MAX: 120,
  DISPLAY_NAME_MAX: 100,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  MAX_LINES_PER_BUDGET: 500,
  MAX_SHORTAGES: 50,
} as const;

// Legacy v1 JSON backup structure from Presupuestos HTML app
export interface LegacyBackupDoc {
  client?: string;
  maker?: string;
  date?: string;
  confirmed?: boolean;
  lines?: Array<{
    id?: string;
    name?: string;
    qty?: number;
    price?: number;
    margin?: number;
  }>;
}

export interface LegacyBackupMaterial {
  id?: string;
  name?: string;
  price?: number;
  margin?: number;
  stock?: number;
}

export interface AppBackupPayload {
  app: 'presupuestos';
  v: 1 | 2;
  exportedAt?: string;
  mats: LegacyBackupMaterial[];
  doc?: LegacyBackupDoc;
  budgets?: Array<{
    client: string;
    maker: string;
    date: string;
    status: BudgetStatus;
    lines: Array<{
      materialId: string;
      name: string;
      qty: number;
      price: number;
      margin: number;
      order: number;
    }>;
  }>;
}
