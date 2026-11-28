import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addName, finishChore, saveChore, saveProject } from "@/lib/household";
import type { Chore, Named, Project, Recurrence, Snapshot } from "@/lib/household";

export type HouseholdAction =
  | { kind: "member" | "category" }
  | { kind: "project"; project?: Project }
  | { kind: "chore"; chore?: Chore; projectId?: string; categoryId?: string }
  | { kind: "finish"; chore: Chore };

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

function Choice({ label, name, options, value, required = false, placeholder = "Nenhum" }: {
  label: string;
  name: string;
  options: Named[];
  value?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label>{label}
      <select className="field" name={name} defaultValue={value ?? ""} required={required}>
        <option value="">{placeholder}</option>
        {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    </label>
  );
}

export function HouseholdForm({ action, data, selected, close, saved }: {
  action: HouseholdAction;
  data: Snapshot;
  selected: string | null;
  close: () => void;
  saved: (message?: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [repeat, setRepeat] = useState<Recurrence>(action.kind === "chore" ? action.chore?.recurrence ?? "none" : "none");

  let title: string;
  let fields: ReactNode;
  let submit: (form: FormData) => Promise<string | void>;
  switch (action.kind) {
    case "member":
    case "category":
      title = action.kind === "member" ? "Adicionar pessoa" : "Adicionar categoria";
      fields = <label>Nome<Input name="name" maxLength={60} required /></label>;
      submit = form => addName(action.kind === "member" ? "members" : "categories", field(form, "name"));
      break;
    case "project":
      title = action.project ? "Editar projeto" : "Novo projeto";
      fields = <>
        <label>Nome<Input name="name" defaultValue={action.project?.name} maxLength={120} required /></label>
        <Choice label="Responsável" name="owner" options={data.members} value={action.project?.owner_id ?? selected} required placeholder="Escolhe uma pessoa" />
      </>;
      submit = form => saveProject({ name: field(form, "name"), owner_id: field(form, "owner") }, action.project?.id);
      break;
    case "chore":
      title = action.chore ? "Editar tarefa" : "Nova tarefa";
      fields = <>
        <label>Tarefa<Input name="title" defaultValue={action.chore?.title} maxLength={120} required /></label>
        <Choice label="Atribuída a" name="member" options={data.members} value={action.chore?.member_id ?? selected} required placeholder="Escolhe uma pessoa" />
        <Choice label="Categoria" name="category" options={data.categories} value={action.chore?.category_id ?? action.categoryId} />
        <Choice label="Projeto" name="project" options={data.projects} value={action.chore?.project_id ?? action.projectId} />
        <label>Repetição
          <select className="field" value={repeat} onChange={event => setRepeat(event.target.value as Recurrence)}>
            <option value="none">Não repetir</option>
            <option value="daily">Todos os dias</option>
            <option value="weekly">Todas as semanas</option>
          </select>
        </label>
        <label>Data limite<Input name="due" type="date" defaultValue={action.chore?.due_on ?? ""} required={repeat !== "none"} /></label>
      </>;
      submit = form => saveChore({
        title: field(form, "title"),
        member_id: field(form, "member"),
        category_id: field(form, "category") || null,
        project_id: field(form, "project") || null,
        due_on: field(form, "due") || null,
        recurrence: repeat,
      }, action.chore?.id);
      break;
    case "finish":
      title = "Quem fez esta tarefa?";
      fields = <Choice label="Concluída por" name="member" options={data.members} value={selected} required placeholder="Escolhe uma pessoa" />;
      submit = async form => await finishChore(action.chore.id, field(form, "member"))
        ? "Tarefa concluída." : "Esta tarefa já foi concluída.";
      break;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (["name", "title"].some(key => form.has(key) && !field(form, key))) {
      setError("Preenche o nome antes de guardar.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const message = await submit(form);
      saved(typeof message === "string" ? message : "Alteração guardada.");
    } catch (failure) {
      const code = typeof failure === "object" && failure && "code" in failure ? failure.code : "";
      setError(code === "23505" ? "Já existe um registo com esse nome."
        : code === "PGRST116" ? "O registo foi alterado noutro dispositivo. Fecha e volta a abrir."
        : "Não foi possível confirmar a alteração. Verifica a ligação e tenta novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
      <DialogContent className="household-dialog">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className={action.kind === "finish" ? undefined : "sr-only"}>
          {action.kind === "finish" ? action.chore.title : title}
        </DialogDescription>
        <form className="stack" onSubmit={handleSubmit}>
          <fieldset className="stack" disabled={busy}>{fields}</fieldset>
          {error && <p className="notice" role="alert">{error}</p>}
          <div className="actions">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
            <Button disabled={busy}>{busy ? "A guardar…" : action.kind === "finish" ? "Confirmar" : "Guardar"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
