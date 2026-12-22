import { supabase } from "./household";
import type { Chore, Named, Snapshot } from "./household";

export type Area = Named & { icon: string; description: string };
export type TaskRecord = Chore & {
  description: string; priority: "baixa" | "media" | "alta"; points: number;
  assigned_ids: string[] | null; needs_attention: boolean; comments: number;
};
export type TaskDraft = {
  name: string; description: string; assignedTo: string[]; priority: TaskRecord["priority"];
  dueDate: string; recurrence: TaskRecord["recurrence"]; points: number;
};

export function taskAssignees(task: TaskRecord) {
  return task.assigned_ids?.length ? task.assigned_ids : [task.member_id];
}

export function taskFields(draft: TaskDraft) {
  return {
    title: draft.name.trim(), description: draft.description,
    member_id: draft.assignedTo[0], assigned_ids: draft.assignedTo,
    priority: draft.priority, due_on: draft.dueDate || null, recurrence: draft.recurrence, points: draft.points,
  };
}

export function changedTaskFields(task: TaskRecord, draft: TaskDraft) {
  const fields = taskFields(draft);
  const assignees = taskAssignees(task);
  const assignmentsChanged = assignees.length !== fields.assigned_ids.length ||
    assignees.some((id, index) => id !== fields.assigned_ids[index]);

  return {
    ...(fields.title !== task.title && { title: fields.title }),
    ...(fields.description !== task.description && { description: fields.description }),
    ...(assignmentsChanged && { member_id: fields.member_id, assigned_ids: fields.assigned_ids }),
    ...(fields.priority !== task.priority && { priority: fields.priority }),
    ...(fields.due_on !== task.due_on && { due_on: fields.due_on }),
    ...(fields.recurrence !== task.recurrence && { recurrence: fields.recurrence }),
    ...(fields.points !== task.points && { points: fields.points }),
  };
}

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
