import { useOriginalData } from "@/hooks/use-original-data";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Check, Plus } from "lucide-react";
import { supabase } from "@/lib/household";
import { changedTaskFields, taskAssignees } from "@/lib/original-data";
import type { TaskDraft, TaskRecord } from "@/lib/original-data";

type TaskDialogProps = { onSave: (draft: TaskDraft) => Promise<boolean> } & (
  { category: string; task?: never; onClose?: never } |
  { category?: never; task: TaskRecord; onClose: () => void }
);

const emptyDraft: Omit<TaskDraft, "points"> & { points: string } = {
  name: "", description: "", assignedTo: [], priority: "media", dueDate: "", recurrence: "none", points: "10",
};

export function TaskDialog({ category, task, onClose, onSave }: TaskDialogProps) {
  const { data: { members, chores } } = useOriginalData();
  const [open, setOpen] = useState(Boolean(task));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [formData, setFormData] = useState(() => task ? {
    name: task.title, description: task.description, assignedTo: taskAssignees(task),
    priority: task.priority, dueDate: task.due_on ?? "", recurrence: task.recurrence, points: String(task.points),
  } : emptyDraft);
  const unavailable = task && !chores.some(chore => chore.id === task.id && !chore.completed_at);

  function close() {
    setOpen(false);
    onClose?.();
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!formData.name.trim() || !formData.assignedTo.length || saving || unavailable ||
      (formData.recurrence !== "none" && !formData.dueDate)) return;

    setSaving(true);
    setFailed(false);
    const saved = await onSave({ ...formData, points: Number(formData.points) });
    setSaving(false);
    if (!saved) {
      setFailed(true);
      return;
    }
    setFormData(emptyDraft);
    close();
  }

  const handleMemberToggle = (member: string) => {
    setFormData(prev => ({
      ...prev,
      assignedTo: prev.assignedTo.includes(member)
        ? prev.assignedTo.filter(m => m !== member)
        : [...prev.assignedTo, member]
    }));
  };

  return (
    <Dialog open={open} onOpenChange={value => {
      if (saving) return;
      if (value) setOpen(true);
      else close();
    }}>
      {!task && <DialogTrigger asChild>
        <Button className="bg-gradient-primary">
          <Plus className="h-4 w-4 mr-2" />
          Nova Tarefa
        </Button>
      </DialogTrigger>}
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{task ? "Editar tarefa" : `Nova Tarefa - ${category}`}</DialogTitle>
          <DialogDescription>{task ? task.title : "Indica quem fica responsável pela tarefa."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-4" disabled={saving || unavailable}>
            <div className="space-y-2">
              <Label htmlFor="name">Nome da Tarefa</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Ex: Aspirar a sala..."
                maxLength={120}
                required
              />
            </div>
          
            <div className="space-y-2">
              <Label htmlFor="description">Descrição</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Detalhes sobre a tarefa..."
                rows={3}
              />
            </div>

            <fieldset className="min-w-0">
              <legend className="mb-2 font-medium">Atribuir a</legend>
              <div className="flex flex-wrap">
                {members.map(member => {
                  const checked = formData.assignedTo.includes(member.id);
                  return <label key={member.id} className="person-filter">
                    <input className="sr-only" type="checkbox" checked={checked} onChange={() => handleMemberToggle(member.id)} />
                    <span className="person-filter-option">
                      {checked && <Check className="person-filter-check" aria-hidden="true" />}
                      <span>{member.name}</span>
                    </span>
                  </label>;
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="priority">Prioridade</Label>
                <select id="priority" className="field" value={formData.priority}
                  onChange={event => setFormData({ ...formData, priority: event.target.value as TaskDraft["priority"] })}>
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="points">Pontos</Label>
                <Input
                  id="points"
                  type="number"
                  min={task ? 0 : 1}
                  max={Math.max(task?.points ?? 0, 100)}
                  required
                  value={formData.points}
                  onChange={(e) => setFormData({ ...formData, points: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="task-recurrence">Repetição</Label>
              <select id="task-recurrence" className="field" value={formData.recurrence}
                onChange={event => setFormData({ ...formData, recurrence: event.target.value as TaskDraft["recurrence"] })}>
                <option value="none">Sem repetição</option>
                <option value="daily">Todos os dias</option>
                <option value="weekly">Todas as semanas</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dueDate">{formData.recurrence === "none" ? "Data Limite (opcional)" : task ? "Data desta tarefa" : "Data da primeira tarefa"}</Label>
              <Input
                id="dueDate"
                type="date"
                required={formData.recurrence !== "none"}
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
              />
            </div>
          </fieldset>

          {unavailable && <p className="text-destructive" role="alert">Esta tarefa já não está pendente.</p>}
          {failed && !unavailable && <p className="text-destructive" role="alert">Verifica a ligação e tenta novamente. Os dados da tarefa continuam aqui.</p>}
          <div className="flex gap-2 pt-4">
            <Button type="button" variant="outline" onClick={close} disabled={saving} className="flex-1">
              Cancelar
            </Button>
            <Button type="submit" disabled={!formData.assignedTo.length || saving || unavailable} className="flex-1">
              {saving ? "A guardar…" : failed ? "Tentar novamente" : task ? "Guardar alterações" : "Criar Tarefa"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditTaskDialog({ task, onClose }: { task: TaskRecord; onClose: () => void }) {
  const { write } = useOriginalData();

  async function save(draft: TaskDraft) {
    const changes = changedTaskFields(task, draft);
    if (!Object.keys(changes).length) return true;
    const saved = await write(() => supabase.from("chores").update(changes)
      .eq("id", task.id).is("completed_at", null).select("id").single());
    if (saved) toast({ title: "Alterações guardadas" });
    return saved;
  }

  return <TaskDialog key={task.id} task={task} onClose={onClose} onSave={save} />;
}
