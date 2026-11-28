import { supabase, readHousehold } from "./household";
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
export type OriginalData = Omit<Snapshot, "categories" | "chores"> & {
  categories: Area[]; chores: TaskRecord[]; groceries: GroceryRecord[]; cars: CarRecord[];
};

export async function loadOriginalData(signal: AbortSignal): Promise<OriginalData> {
  const [base, groceries, cars] = await Promise.all([
    readHousehold(signal),
    supabase.from("grocery_items").select("*").order("created_at").abortSignal(signal),
    supabase.from("cars").select("*").order("created_at").abortSignal(signal),
  ]);
  if (groceries.error) throw groceries.error;
  if (cars.error) throw cars.error;
  return { ...base, categories: base.categories as Area[], chores: base.chores as TaskRecord[],
    groceries: groceries.data, cars: cars.data };
}
