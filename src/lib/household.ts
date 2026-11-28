import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null;

export type Named = { id: string; name: string };
export type Project = Named & { owner_id: string };
export type Recurrence = "none" | "daily" | "weekly";
export type ChoreFields = {
  title: string;
  member_id: string;
  category_id: string | null;
  project_id: string | null;
  due_on: string | null;
  recurrence: Recurrence;
};
export type Chore = ChoreFields & {
  id: string;
  completed_by: string | null;
  completed_at: string | null;
};
export type Snapshot = {
  members: Named[];
  categories: Named[];
  projects: Project[];
  chores: Chore[];
};

export async function readHousehold(signal: AbortSignal): Promise<Snapshot> {
  const { data, error } = await supabase.rpc("household_snapshot").abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function addName(table: "members" | "categories", name: string) {
  const { error } = await supabase.from(table).insert({ name });
  if (error) throw error;
}

export async function saveProject(values: Omit<Project, "id">, id?: string) {
  const table = supabase.from("projects");
  const { error } = await (id ? table.update(values).eq("id", id).select("id").single() : table.insert(values));
  if (error) throw error;
}

export async function saveChore(values: ChoreFields, id?: string) {
  const table = supabase.from("chores");
  const { error } = await (id ? table.update(values).eq("id", id).select("id").single() : table.insert(values));
  if (error) throw error;
}

export async function finishChore(id: string, memberId: string) {
  const { data, error } = await supabase.from("chores").update({ completed_by: memberId })
    .eq("id", id).is("completed_at", null).select("id").maybeSingle();
  if (error) throw error;
  return data !== null;
}

const lisbonDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit",
});
const dueDate = new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", dateStyle: "medium" });
const completionDate = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon", dateStyle: "medium", timeStyle: "short",
});

export function todayInLisbon(now = new Date()) {
  const parts = Object.fromEntries(lisbonDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatDueDate(date: string) {
  return dueDate.format(new Date(`${date}T00:00:00Z`));
}

export function formatCompletion(date: string) {
  return completionDate.format(new Date(date));
}
