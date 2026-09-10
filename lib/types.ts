export type ItemCategory =
  | "frutas_y_verduras"
  | "lacteos"
  | "carnes"
  | "despensa"
  | "bebidas"
  | "limpieza"
  | "higiene"
  | "otros";

export type PurchaseStatus = "pending" | "purchased" | "omitted";

export type ItemDraft = {
  name: string;
  quantity: string | null;
  unit: string;
  category: ItemCategory;
  note: string;
};

export type AiItem = Omit<ItemDraft, "quantity"> & {
  quantity: string;
  confidence: number;
  catalog_product_id?: string;
  matched_alias?: string;
  needs_review?: boolean;
};

export type ProductAlias = {
  id: string;
  household_id: string;
  alias: string;
  canonical_name: string;
  quantity: string;
  unit: string;
  category: ItemCategory;
  created_by: string;
  created_at: string;
};

export type AliasSuggestion = Pick<ProductAlias, "alias" | "canonical_name" | "quantity" | "unit" | "category">;

export type HouseholdProduct = {
  id: string;
  canonical_name: string;
  normalized_name: string;
  default_quantity: string;
  default_unit: string;
  default_category: ItemCategory;
  default_note: string;
  usage_count: number;
  last_used_at: string | null;
  matched_alias?: string;
};

export type HouseholdProductInput = {
  alias: string;
  canonical_name: string;
  quantity: string;
  unit: string;
  category: ItemCategory;
  note: string;
};

export type AiParseResponse = {
  items: AiItem[];
  needs_review: boolean;
  used_ai: boolean;
  message?: string;
  alias_suggestions?: AliasSuggestion[];
};

export type HistorySummaryData = {
  period: "30_days";
  totalPurchases: number;
  byCategory: Partial<Record<ItemCategory, number>>;
  frequentProducts: Array<{ name: string; count: number }>;
};

export type HistorySummaryResponse = HistorySummaryData & {
  summary: string;
  topCategory: ItemCategory | null;
  generatedAt: string;
  used_ai: boolean;
};

export type Profile = {
  id: string;
  display_name: string | null;
};

export type AuthUser = Profile & {
  email: string;
};

export type Household = {
  id: string;
  name: string;
  access_code: string;
  owner_id: string;
  created_at: string;
};

export type HouseholdMember = Profile & {
  household_id: string;
  role: "owner" | "member";
  created_at: string;
};

export type ShoppingItem = {
  id: string;
  shopping_list_id: string;
  name: string;
  quantity: string | null;
  unit: string;
  category: ItemCategory;
  note: string | null;
  status: PurchaseStatus;
  added_by: string;
  purchased_by: string | null;
  created_at: string;
  updated_at: string;
  purchased_at: string | null;
  added_by_profile?: Profile;
  purchased_by_profile?: Profile | null;
};

export type PurchaseHistoryItem = ShoppingItem & {
  list_title: string;
};

export type ReplenishmentPreference = {
  id: string;
  household_id: string;
  normalized_name: string;
  canonical_name: string;
  enabled: boolean;
  preferred_interval_days: number | null;
  snoozed_until: string | null;
  created_by: string;
  updated_at: string;
};

export type ReplenishmentSuggestion = ItemDraft & {
  normalized_name: string;
  purchase_count: number;
  typical_interval_days: number;
  days_since_last_purchase: number;
  confidence: "high" | "medium";
  reason: string;
};

export type ReplenishmentResponse = {
  suggestions: ReplenishmentSuggestion[];
  analyzed_purchases: number;
  generated_at: string;
  message?: string;
};

export type HistoryCleanupSuggestion = {
  item_id: string;
  current: ItemDraft;
  proposed: ItemDraft;
  reason: string;
  confidence: number;
};

export type HistoryCleanupResponse = {
  suggestions: HistoryCleanupSuggestion[];
  analyzed_items: number;
  used_ai: boolean;
  generated_at: string;
  message?: string;
};

export type ShoppingList = {
  id: string;
  household_id: string;
  title: string;
  status: "active" | "completed";
  note: string | null;
  created_by: string;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  created_by_profile?: Profile;
  completed_by_profile?: Profile | null;
};

export const categoryLabels: Record<ItemCategory, string> = {
  frutas_y_verduras: "Frutas y verduras",
  lacteos: "Lácteos",
  carnes: "Carnes",
  despensa: "Despensa",
  bebidas: "Bebidas",
  limpieza: "Limpieza",
  higiene: "Higiene",
  otros: "Otros",
};

export const categories = Object.keys(categoryLabels) as ItemCategory[];
