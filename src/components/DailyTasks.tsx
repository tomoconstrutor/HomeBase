import { useState } from "react";
import { CalendarDays, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EditTaskDialog } from "@/components/TaskDialog";
import { useOriginalData } from "@/hooks/use-original-data";
import { finishChore, formatDueDate } from "@/lib/household";
import { taskAssignees } from "@/lib/original-data";
import type { TaskRecord } from "@/lib/original-data";

export function DailyTasks({ today }: { today: string }) {
  const { data: { chores, members }, write } = useOriginalData();
  const [person, setPerson] = useState("");
  const [task, setTask] = useState<TaskRecord | null>(null);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [completedBy, setCompletedBy] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const filters = [{ id: "", name: "Todos" }, ...members];
  const peopleById = new Map(members.map(member => [member.id, member.name]));
  const pending = chores.filter(task => task.due_on && task.due_on <= today && !task.completed_at &&
    (!person || taskAssignees(task).includes(person)));
  const groups = [
    { title: "Hoje", tasks: pending.filter(task => task.due_on === today), empty: "Sem tarefas para hoje." },
    { title: "Em atraso", tasks: pending.filter(task => task.due_on < today), empty: "Sem tarefas em atraso." },
  ];

  async function complete(event: React.FormEvent) {
    event.preventDefault();
    if (!task || !completedBy || saving) return;
    setSaving(true);
    setFailed(false);
    const saved = await write(async () => ({
      error: await finishChore(task.id, completedBy) ? null : { code: "CHORE_ALREADY_COMPLETED" },
    }));
    setSaving(false);
    if (saved) {
      setConfirmation(`Guardado. ${task.title} foi concluída por ${peopleById.get(completedBy) ?? "Pessoa da família"}.`);
      setTask(null);
    } else {
      setFailed(true);
    }
  }

  return <Card className="bg-gradient-card shadow-soft">
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
        Tarefas da família
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-4">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">Filtrar por pessoa</legend>
        <div className="flex flex-wrap">
          {filters.map(filter => <label key={filter.id} className="person-filter">
            <input className="sr-only" type="radio" name="daily-person" value={filter.id}
              checked={person === filter.id} onChange={() => setPerson(filter.id)} />
            <span className="person-filter-option">
              {person === filter.id && <Check className="person-filter-check" aria-hidden="true" />}
              <span>{filter.name}</span>
            </span>
          </label>)}
        </div>
      </fieldset>
      <div role="status" aria-live="polite">
        {confirmation && <p className="text-success">{confirmation}</p>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map(group => <section key={group.title} className="min-w-0 space-y-2">
          <h2 className="text-xl font-semibold">{group.title}</h2>
          {group.tasks.length ? <ul className="task-list">
            {group.tasks.map(task => <li key={task.id} className="task-row">
              <div>
                <p className="font-semibold">{task.title}</p>
                <p className="text-muted-foreground">{taskAssignees(task).map(id => peopleById.get(id)).filter(Boolean).join(", ")}</p>
                {task.due_on < today && <p className="text-destructive">Em atraso · {formatDueDate(task.due_on)}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" aria-label={`Editar ${task.title}`} onClick={() => setEditingTask(task)}>Editar</Button>
                <Button className="min-h-12" aria-label={`Concluir ${task.title}`} onClick={() => {
                  setCompletedBy("");
                  setFailed(false);
                  setTask(task);
                }}>Concluir</Button>
              </div>
            </li>)}
          </ul> : <p className="text-muted-foreground">{group.empty}</p>}
        </section>)}
      </div>
      {editingTask && <EditTaskDialog task={editingTask} onClose={() => setEditingTask(null)} />}
      <Dialog open={task !== null} onOpenChange={open => { if (!open && !saving) setTask(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quem fez a tarefa?</DialogTitle>
            <DialogDescription>{task?.title}</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={complete}>
            <label htmlFor="daily-completed-by" className="font-medium">Pessoa que concluiu</label>
            <select id="daily-completed-by" className="field" value={completedBy}
              onChange={event => setCompletedBy(event.target.value)} required disabled={saving}>
              <option value="">Escolhe um nome</option>
              {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
            {failed && <p role="alert" className="text-destructive">Se a tarefa ainda estiver pendente, verifica a ligação e tenta novamente.</p>}
            <Button className="min-h-12 w-full" disabled={saving || !completedBy} type="submit">
              {saving ? "A guardar…" : failed ? "Tentar novamente" : "Confirmar conclusão"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}
