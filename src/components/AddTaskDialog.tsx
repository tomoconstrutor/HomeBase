import { useOriginalData } from "@/hooks/use-original-data";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus } from "lucide-react";
import type { Recurrence } from "@/lib/household";

interface Task {
  id: string;
  name: string;
  description: string;
  category: string;
  assignedTo: string[];
  priority: "baixa" | "media" | "alta";
  dueDate?: string;
  recurrence: Recurrence;
  points: number;
  completed: boolean;
  needsAttention: boolean;
  comments: number;
}

interface AddTaskDialogProps {
  category: string;
  onAddTask: (task: Omit<Task, 'id' | 'completed' | 'needsAttention' | 'comments'>) => Promise<boolean>;
}

export function AddTaskDialog({ category, onAddTask }: AddTaskDialogProps) {
  const { data: { members } } = useOriginalData();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    assignedTo: [] as string[],
    priority: "media" as Task["priority"],
    dueDate: "",
    recurrence: "none" as Recurrence,
    points: 10
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.name.trim() && formData.assignedTo.length > 0 && !saving &&
      (formData.recurrence === "none" || formData.dueDate)) {
      setSaving(true);
      setFailed(false);
      const saved = await onAddTask({ ...formData, category });
      setSaving(false);
      if (!saved) {
        setFailed(true);
        return;
      }
      setFormData({
        name: "",
        description: "",
        assignedTo: [],
        priority: "media",
        dueDate: "",
        recurrence: "none",
        points: 10
      });
      setOpen(false);
    }
  };

  const handleMemberToggle = (member: string) => {
    setFormData(prev => ({
      ...prev,
      assignedTo: prev.assignedTo.includes(member)
        ? prev.assignedTo.filter(m => m !== member)
        : [...prev.assignedTo, member]
    }));
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DialogTrigger asChild>
        <Button className="bg-gradient-primary">
          <Plus className="h-4 w-4 mr-2" />
          Nova Tarefa
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Nova Tarefa - {category}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-4" disabled={saving}>
            <div className="space-y-2">
              <Label htmlFor="name">Nome da Tarefa</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Ex: Aspirar a sala..."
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

            <div className="space-y-2">
              <Label>Atribuir a</Label>
              <div className="grid grid-cols-2 gap-2">
                {members.map((member) => (
                  <div key={member.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={member.id}
                      checked={formData.assignedTo.includes(member.id)}
                      onCheckedChange={() => handleMemberToggle(member.id)}
                    />
                    <Label htmlFor={member.id} className="flex min-h-11 flex-1 items-center font-normal">
                      {member.name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="priority">Prioridade</Label>
                <Select value={formData.priority} onValueChange={value => setFormData({ ...formData, priority: value as Task["priority"] })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="baixa">Baixa</SelectItem>
                    <SelectItem value="media">Média</SelectItem>
                    <SelectItem value="alta">Alta</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="points">Pontos</Label>
                <Input
                  id="points"
                  type="number"
                  min="1"
                  max="100"
                  value={formData.points}
                  onChange={(e) => setFormData({ ...formData, points: parseInt(e.target.value) || 10 })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="task-recurrence">Repetição</Label>
              <select id="task-recurrence" className="field" value={formData.recurrence}
                onChange={event => setFormData({ ...formData, recurrence: event.target.value as Recurrence })}>
                <option value="none">Sem repetição</option>
                <option value="daily">Todos os dias</option>
                <option value="weekly">Todas as semanas</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dueDate">{formData.recurrence === "none" ? "Data Limite (opcional)" : "Data da primeira tarefa"}</Label>
              <Input
                id="dueDate"
                type="date"
                required={formData.recurrence !== "none"}
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
              />
            </div>
          </fieldset>

          {failed && <p className="text-destructive" role="alert">Verifica a ligação e tenta novamente. Os dados da tarefa continuam aqui.</p>}
          <div className="flex gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving} className="flex-1">
              Cancelar
            </Button>
            <Button type="submit" disabled={!formData.assignedTo.length || saving} className="flex-1">
              {saving ? "A guardar…" : failed ? "Tentar novamente" : "Criar Tarefa"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
