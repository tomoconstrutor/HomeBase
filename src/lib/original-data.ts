import { supabase } from "./household";
import type { Chore, Named, Snapshot } from "./household";

export type Area = Named & { icon: string; description: string };
export type TaskRecord = Chore & {
  description: string; priority: "baixa" | "media" | "alta"; points: number;
  assigned_ids: string[] | null; needs_attention: boolean; comments: number;
};
export type GroceryRecord = {
  id: string; name: string; category: "comida" | "higiene" | "limpeza" | "outros";
  quantity: string; priority: "baixa" | "alta"; bought: boolean; added_by: string;
};
export type CarRecord = {
  id: string; name: string; plate: string; owner: string; year?: string;
  color?: string; mileage?: string; next_service: string | null;
  next_inspection: string | null; fuel_level: number;
};
export type OriginalData = Pick<Snapshot, "members"> & {
  categories: Area[]; chores: TaskRecord[];
};

export const originalKeys = {
  home: ["original-homebase"],
  groceryCounts: ["homebase-grocery-counts"],
  groceries: ["homebase-groceries"],
  cars: ["homebase-cars"],
  feedback: ["family-feedback"],
  history: ["completion-history"],
} as const;

export async function loadOriginalData(signal: AbortSignal): Promise<OriginalData> {
  const { data, error } = await supabase.rpc("home_dashboard").abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function loadGroceryCounts(signal: AbortSignal): Promise<{ total: number; bought: number }> {
  const { data, error } = await supabase.rpc("grocery_counts").abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function loadGroceries(signal: AbortSignal): Promise<GroceryRecord[]> {
  const { data, error } = await supabase.from("grocery_items").select("id, name, category, quantity, priority, bought, added_by")
    .order("created_at").order("id").abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function loadCars(signal: AbortSignal): Promise<CarRecord[]> {
  const { data, error } = await supabase.from("cars").select("*").order("created_at").abortSignal(signal);
  if (error) throw error;
  return data;
}
