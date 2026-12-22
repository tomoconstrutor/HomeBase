import { useOriginalData } from "@/hooks/use-original-data";
import { finishChore, formatDueDate, supabase, todayInLisbon } from "@/lib/household";
import type { Recurrence } from "@/lib/household";
import { toast } from "@/hooks/use-toast";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EditTaskDialog, TaskDialog } from "@/components/TaskDialog";
import { taskAssignees, taskFields } from "@/lib/original-data";
import type { TaskDraft, TaskRecord } from "@/lib/original-data";
import { 
  ArrowLeft,
  Plus,
  Calendar,
  User,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare
} from "lucide-react";

interface Task {
  id: string;
  name: string;
  description: string;
  category: string;
  assignedTo: string[];
  priority: "baixa" | "media" | "alta";
  dueDate?: string;
  points: number;
  completed: boolean;
  needsAttention: boolean;
  comments: number;
  recurrence: Recurrence;
}

const priorityColors = {
  baixa: "bg-green-100 text-green-800",
  media: "bg-yellow-100 text-yellow-800", 
  alta: "bg-red-100 text-red-800"
};

interface CategoryViewProps {
  categoryId: string;
  onBack: () => void;
}

export function CategoryView({ categoryId, onBack }: CategoryViewProps) {
  const [activeTab, setActiveTab] = useState("todas");
  const [schedule, setSchedule] = useState<{ id: string; date: string } | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);

  const { data, actor, write } = useOriginalData();
  const categoryName = data.categories.find(category => category.id === categoryId)?.name ?? "Tarefas";
  const tasks: Task[] = data.chores.filter(task => task.category_id === categoryId).map(task => ({
    id: task.id, name: task.title, description: task.description, category: categoryName,
    assignedTo: taskAssignees(task).map(id => data.members.find(member => member.id === id)?.name).filter(Boolean),
    priority: task.priority, dueDate: task.due_on, points: task.points, completed: Boolean(task.completed_at),
    needsAttention: task.needs_attention, comments: task.comments, recurrence: task.recurrence,
  }));
  function addTask(task: TaskDraft) {
    return write(() => supabase.from("chores").insert({
      ...taskFields(task), category_id: categoryId,
    }));
  }

  function editTask(id: string) {
    const task = data.chores.find(chore => chore.id === id && !chore.completed_at);
    if (task) setEditingTask(task);
  }
  function assignRandomTask() {
    const available = tasks.filter(task => !task.completed);
    if (!available.length || !data.members.length) return;
    const task = available[Math.floor(Math.random() * available.length)];
    const member = data.members[Math.floor(Math.random() * data.members.length)];
    return write(() => supabase.from("chores").update({ member_id: member.id, assigned_ids: [member.id] }).eq("id", task.id).select("id").single());
  }

  function toggleTaskComplete(taskId: string) {
    const task = data.chores.find(item => item.id === taskId);
    if (!task) return;
    if (task.completed_at) {
      if (task.recurrence !== "none") return;
      return write(async () => {
        const result = await supabase.rpc("reopen_chore", { chore: task.id, last_completion: task.completed_at });
        return { error: result.error ?? (result.data === false ? { code: "stale" } : null) };
      });
    }
    if (!actor) {
      toast({ title: "Escolhe o teu nome antes de concluir a tarefa", variant: "destructive" });
      return;
    }
    return write(async () => ({
      error: await finishChore(task.id, actor) ? null : { code: "CHORE_ALREADY_COMPLETED" },
    }));
  }
  
  const completedTasks = tasks.filter(task => task.completed);
  const pendingTasks = tasks.filter(task => !task.completed);
  const attentionTasks = tasks.filter(task => task.needsAttention);

  function scheduleTask() {
    const task = pendingTasks.find(task => !task.dueDate) ?? pendingTasks[0];
    if (task) setSchedule({ id: task.id, date: task.dueDate ?? "" });
  }

  async function saveSchedule(event: React.FormEvent) {
    event.preventDefault();
    if (!schedule?.date || savingSchedule) return;
    setSavingSchedule(true);
    try {
      const saved = await write(() => supabase.from("chores").update({ due_on: schedule.date })
        .eq("id", schedule.id).eq("category_id", categoryId).is("completed_at", null).select("id").single());
      if (saved) setSchedule(null);
    } finally {
      setSavingSchedule(false);
    }
  }

  const getFilteredTasks = () => {
    switch (activeTab) {
      case "pendentes":
        return pendingTasks;
      case "concluidas":
        return completedTasks;
      case "atencao":
        return attentionTasks;
      default:
        return tasks;
    }
  };

  const TaskCard = ({ task }: { task: Task }) => (
    <Card className={`cursor-pointer hover:shadow-medium transition-all duration-200 ${
      task.completed ? 'bg-success/5 border-success/20' : 
      task.needsAttention ? 'bg-destructive/5 border-destructive/20' : ''
    }`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <CardTitle className={`text-lg ${task.completed ? 'line-through text-muted-foreground' : ''}`}>
              {task.name}
            </CardTitle>
            {task.description && (
              <p className="text-sm text-muted-foreground">{task.description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {task.completed && <CheckCircle2 className="h-5 w-5 text-success" />}
            {task.needsAttention && <AlertCircle className="h-5 w-5 text-destructive" />}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Badge className={priorityColors[task.priority]} variant="secondary">
            {task.priority}
          </Badge>
          {task.assignedTo.map((person) => (
            <Badge key={person} variant="outline">
              <User className="h-3 w-3 mr-1" />
              {person}
            </Badge>
          ))}
        </div>
        
        <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
          <div className="flex flex-wrap items-center gap-3">
            {task.dueDate && (
              <div className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {!task.completed && task.dueDate < todayInLisbon() ? "Em atraso · " : ""}{formatDueDate(task.dueDate)}
              </div>
            )}
            {task.recurrence !== "none" && <span>{task.recurrence === "daily" ? "Todos os dias" : "Todas as semanas"}</span>}
            {task.comments > 0 && (
              <div className="flex items-center gap-1">
                <MessageSquare className="h-4 w-4" />
                {task.comments}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {!task.completed && <Button variant="outline" aria-label={`Editar ${task.name}`} onClick={() => editTask(task.id)}>
              Editar
            </Button>}
            <Button
              variant={task.completed ? "outline" : "default"}
              size="sm"
              disabled={task.completed && task.recurrence !== "none"} onClick={() => toggleTaskComplete(task.id)}
            >
              {task.completed ? "Concluída" : "Marcar como Feita"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background p-4 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Voltar
        </Button>
        <div>
          <h1 className="text-2xl font-bold">{categoryName}</h1>
          <p className="text-muted-foreground">
            {pendingTasks.length} tarefas pendentes • {completedTasks.length} concluídas
          </p>
        </div>
      </div>

      {/* Progress Overview */}
      <Card className="bg-gradient-card shadow-soft">
        <CardContent className="pt-6">
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span>Progresso das Tarefas</span>
              <span className="font-medium">
                {completedTasks.length}/{tasks.length}
              </span>
            </div>
            <Progress 
              value={tasks.length ? (completedTasks.length / tasks.length) * 100 : 0}
              className="h-3" 
            />
          </div>
        </CardContent>
      </Card>

      {/* Action Buttons */}
      <div className="flex gap-2 flex-wrap">
        <TaskDialog category={categoryName} onSave={addTask} />
        <Button 
          variant="outline"
          onClick={assignRandomTask}
        >
          <User className="h-4 w-4 mr-2" />
          Atribuir Aleatório
        </Button>
        <Button 
          variant="outline"
          onClick={scheduleTask}
          disabled={!pendingTasks.length}
        >
          <Clock className="h-4 w-4 mr-2" />
          Agendar
        </Button>
      </div>

      {editingTask && <EditTaskDialog task={editingTask} onClose={() => setEditingTask(null)} />}

      {schedule && <Dialog open onOpenChange={open => { if (!open && !savingSchedule) setSchedule(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agendar tarefa</DialogTitle>
            <DialogDescription>Escolhe uma tarefa pendente e define a data limite.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={saveSchedule}>
            <div className="space-y-2">
              <Label htmlFor="schedule-task">Tarefa</Label>
              <select id="schedule-task" required className="field"
                value={schedule.id} disabled={savingSchedule} onChange={event => {
                  const task = pendingTasks.find(item => item.id === event.target.value);
                  if (task) setSchedule({ id: task.id, date: task.dueDate ?? "" });
                }}>
                {pendingTasks.map(task => <option key={task.id} value={task.id}>{task.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="schedule-task-date">Data limite</Label>
              <Input id="schedule-task-date" type="date" required value={schedule.date} disabled={savingSchedule}
                onChange={event => setSchedule({ ...schedule, date: event.target.value })} />
            </div>
            <Button disabled={savingSchedule || !pendingTasks.some(task => task.id === schedule.id)}>Guardar data</Button>
          </form>
        </DialogContent>
      </Dialog>}

      {/* Tasks Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="todas">Todas ({tasks.length})</TabsTrigger>
          <TabsTrigger value="pendentes">Pendentes ({pendingTasks.length})</TabsTrigger>
          <TabsTrigger value="concluidas">Concluídas ({completedTasks.length})</TabsTrigger>
          <TabsTrigger value="atencao">Atenção ({attentionTasks.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="todas" className="space-y-4">
          {getFilteredTasks().map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </TabsContent>

        <TabsContent value="pendentes" className="space-y-4">
          {getFilteredTasks().map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </TabsContent>

        <TabsContent value="concluidas" className="space-y-4">
          {getFilteredTasks().map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </TabsContent>

        <TabsContent value="atencao" className="space-y-4">
          {getFilteredTasks().map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </TabsContent>
      </Tabs>

      {getFilteredTasks().length === 0 && (
        <Card className="py-12">
          <CardContent className="text-center">
            <p className="text-muted-foreground">Nenhuma tarefa encontrada</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
