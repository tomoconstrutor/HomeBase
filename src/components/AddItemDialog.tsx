import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOriginalData } from "@/hooks/use-original-data";
import type { GroceryRecord } from "@/lib/original-data";

type NewItem = Omit<GroceryRecord, "id" | "bought">;
const emptyItem: NewItem = { name: "", category: "outros", quantity: "", priority: "baixa", added_by: "" };

function purchaseId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => ("0" + byte.toString(16)).slice(-2)).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function AddItemDialog({ onAddItem }: { onAddItem: (item: NewItem & { id: string }) => Promise<boolean> }) {
  const { data: { members }, actor } = useOriginalData();
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState(emptyItem);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const attempt = useRef<{ values: string; id: string } | null>(null);
  const author = item.added_by || actor || members[0]?.id || "";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!item.name.trim() || !author || saving) return;
    setSaving(true);
    setFailed(false);
    const values = { ...item, name: item.name.trim(), quantity: item.quantity.trim(), added_by: author };
    const serialized = JSON.stringify(values);
    if (attempt.current?.values !== serialized) {
      attempt.current = { id: purchaseId(), values: serialized };
    }
    const saved = await onAddItem({ ...values, id: attempt.current.id });
    setSaving(false);
    if (saved) {
      attempt.current = null;
      setItem(emptyItem);
      setOpen(false);
    } else {
      setFailed(true);
    }
  }

  return <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
    <DialogTrigger asChild>
      <Button className="bg-gradient-primary"><Plus className="mr-2 h-4 w-4" />Adicionar Item</Button>
    </DialogTrigger>
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[425px]">
      <DialogHeader>
        <DialogTitle>Adicionar Novo Item</DialogTitle>
        <DialogDescription>Escreve o nome para adicionar à lista.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        <fieldset className="space-y-3" disabled={saving}>
          <div className="space-y-1">
            <Label htmlFor="grocery-name">Nome do Item</Label>
            <Input id="grocery-name" value={item.name} placeholder="Ex. leite ou pão" required
              onChange={event => setItem({ ...item, name: event.target.value })} />
          </div>
          <details className="space-y-3">
            <summary className="min-h-11 cursor-pointer py-3 font-medium">Mais opções</summary>
            <div className="space-y-1">
              <Label htmlFor="grocery-quantity">Quantidade</Label>
              <Input id="grocery-quantity" value={item.quantity} placeholder="Ex. 2 litros"
                onChange={event => setItem({ ...item, quantity: event.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="grocery-category">Categoria</Label>
              <select id="grocery-category" className="field" value={item.category}
                onChange={event => setItem({ ...item, category: event.target.value as NewItem["category"] })}>
                <option value="comida">Comida</option>
                <option value="higiene">Higiene</option>
                <option value="limpeza">Limpeza</option>
                <option value="outros">Outros</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="grocery-priority">Prioridade</Label>
              <select id="grocery-priority" className="field" value={item.priority}
                onChange={event => setItem({ ...item, priority: event.target.value as NewItem["priority"] })}>
                <option value="baixa">Baixa</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="grocery-author">Adicionado por</Label>
              <select id="grocery-author" className="field" value={author}
                onChange={event => setItem({ ...item, added_by: event.target.value })}>
                {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </div>
          </details>
        </fieldset>
        {!author && <p>Adiciona uma pessoa da família no topo da página.</p>}
        {failed && <p className="text-destructive" role="alert">Verifica a ligação e tenta novamente. O que escreveste continua aqui.</p>}
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)} className="flex-1">Cancelar</Button>
          <Button type="submit" disabled={!author || !item.name.trim() || saving} className="flex-1">
            {saving ? "A guardar…" : failed ? "Tentar novamente" : "Adicionar"}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
