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
  is_purchased: boolean;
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
