import { toast as notify } from "sonner";

export function toast({ title, description, variant }: {
  title: string;
  description?: string;
  variant?: "destructive";
}) {
  return variant === "destructive" ? notify.error(title, { description }) : notify(title, { description });
}
