import { createContext, useContext } from "react";
import type { OriginalData } from "@/lib/original-data";

type Result = { error: { code?: string } | null };
export type OriginalSection = "home" | "groceries" | "cars" | "feedback";
export const OriginalContext = createContext<{
  data: OriginalData;
  actor: string;
  write: (operation: () => PromiseLike<Result>, section?: OriginalSection) => Promise<boolean>;
} | null>(null);

export function useOriginalData() {
  const context = useContext(OriginalContext);
  if (!context) throw new Error("HomeBase data provider is missing");
  return context;
}
