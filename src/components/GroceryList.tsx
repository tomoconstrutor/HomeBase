import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Coffee, Heart, Package, ShoppingCart, Sparkles } from "lucide-react";
import { AddItemDialog } from "@/components/AddItemDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOriginalData } from "@/hooks/use-original-data";
import { supabase } from "@/lib/household";
import { loadGroceries, originalKeys } from "@/lib/original-data";
import type { GroceryRecord } from "@/lib/original-data";

const categories = {
  comida: { icon: Coffee, color: "bg-orange-100 text-orange-800" },
  higiene: { icon: Heart, color: "bg-blue-100 text-blue-800" },
  limpeza: { icon: Sparkles, color: "bg-purple-100 text-purple-800" },
  outros: { icon: Package, color: "bg-gray-100 text-gray-800" },
};

export function GroceryList({ onBack }: { onBack: () => void }) {
  const { data: { members }, write } = useOriginalData();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: originalKeys.groceries, queryFn: ({ signal }) => loadGroceries(signal),
    refetchInterval: 30_000, refetchOnWindowFocus: "always",
  });
  const [activeTab, setActiveTab] = useState("todos");
  const [savingItem, setSavingItem] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState("");
  const [lastBoughtId, setLastBoughtId] = useState("");
  const [failedItem, setFailedItem] = useState<string | null>(null);
  const items = query.data ?? [];
  const pending = items.filter(item => !item.bought);
  const bought = items.filter(item => item.bought);
  const lastBought = bought.find(item => item.id === lastBoughtId);
  const priority = pending.filter(item => item.priority === "alta");
  const percentage = items.length ? Math.round(bought.length / items.length * 100) : 0;
  const lists = [
    { key: "todos", label: "Todos", items: [...pending, ...bought] },
    { key: "pendentes", label: "Pendentes", items: pending },
    { key: "comprados", label: "Comprados", items: bought },
    { key: "prioridade", label: "Prioridade", items: priority },
  ];

  async function addItem(item: Omit<GroceryRecord, "bought">) {
    const saved = await write(() => supabase.from("grocery_items")
      .upsert(item, { onConflict: "id", ignoreDuplicates: true }), "groceries");
    if (saved) setMessage(`${item.name} · Guardado.`);
    return saved;
  }

  async function toggleBought(item: GroceryRecord) {
    if (savingItem || clearing) return;
    setSavingItem(item.id);
    setFailedItem(null);
    setMessage("");
    const saved = await write(() => supabase.from("grocery_items").update({ bought: !item.bought })
      .eq("id", item.id).eq("bought", item.bought).select("id").single(), "groceries");
    if (saved) {
      queryClient.setQueryData<GroceryRecord[]>(originalKeys.groceries, current => current?.map(row =>
        row.id === item.id ? { ...row, bought: !item.bought } : row));
      setLastBoughtId(item.bought ? "" : item.id);
      setMessage(item.bought ? `${item.name} · Voltou aos pendentes. Guardado.` : `${item.name} · Comprado. Guardado.`);
    } else {
      setFailedItem(item.id);
    }
    setSavingItem(null);
  }

  async function clearBought() {
    if (clearing || savingItem || !bought.length) return;
    setClearing(true);
    const ids = bought.map(item => item.id);
    const saved = await write(() => supabase.from("grocery_items").delete().eq("bought", true).in("id", ids), "groceries");
    if (saved) setMessage("Compras concluídas removidas. Guardado.");
    setClearing(false);
  }

  return <div className="min-h-screen space-y-6 bg-background p-4">
    <div className="flex flex-wrap items-center gap-4">
      <Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ShoppingCart className="h-6 w-6 text-primary" />Lista de Compras
        </h1>
        {query.data && <p className="text-muted-foreground">{pending.length} itens pendentes · {bought.length} comprados</p>}
      </div>
    </div>

    {query.isPending && <p role="status">A carregar as compras…</p>}
    {query.isError && <div className="space-y-2">
      <p role="alert">Não foi possível atualizar as compras.</p>
      <Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button>
    </div>}
    {query.data && <>
      <Card className="bg-gradient-card shadow-soft">
        <CardContent className="space-y-3 pt-6">
          <div className="flex justify-between">
            <span>Progresso das Compras</span><span className="font-medium">{bought.length}/{items.length}</span>
          </div>
          <Progress value={percentage} className="h-3" />
          <p className="text-center text-muted-foreground">{percentage}% concluído</p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: "Total", value: items.length, color: "text-foreground" },
          { label: "Pendentes", value: pending.length, color: "text-warning" },
          { label: "Comprados", value: bought.length, color: "text-success" },
          { label: "Prioridade", value: priority.length, color: "text-destructive" },
        ].map(stat => <Card key={stat.label} className="text-center">
          <CardContent className="pt-4">
            <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
            <p className="text-muted-foreground">{stat.label}</p>
          </CardContent>
        </Card>)}
      </div>

      <div className="flex flex-wrap gap-2">
        <AddItemDialog onAddItem={addItem} />
        <Button variant="outline" onClick={clearBought} disabled={!bought.length || clearing || !!savingItem}>
          {clearing ? "A limpar…" : "Limpar Comprados"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-success" role="status">{message}</p>
        {lastBought && (activeTab === "pendentes" || activeTab === "prioridade") &&
          <Button variant="outline" disabled={!!savingItem || clearing} onClick={() => toggleBought(lastBought)}>Desfazer</Button>}
      </div>
      {failedItem && <p className="text-destructive" role="alert">Verifica a ligação. Se o estado da compra não mudou, volta a tocar no botão.</p>}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 md:grid-cols-4">
          {lists.map(list => <TabsTrigger key={list.key} value={list.key}>{list.label} ({list.items.length})</TabsTrigger>)}
        </TabsList>
        {lists.map(list => <TabsContent key={list.key} value={list.key} className="space-y-3">
          {activeTab === list.key && (list.items.length ? list.items.map(item => {
            const category = categories[item.category];
            const Icon = category.icon;
            const author = members.find(member => member.id === item.added_by)?.name;
            return <Card key={item.id} className={item.bought ? "border-success/20 bg-success/5" : "hover:shadow-soft"}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4">
                <div className="min-w-0 flex-1 basis-44 space-y-2 break-words">
                  <h3 className="font-medium">{item.name}</h3>
                  <p className="text-muted-foreground">{[item.quantity, author && `Por ${author}`].filter(Boolean).join(" · ")}</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge className={category.color} variant="secondary">
                      <Icon className="mr-1 h-4 w-4" />
                      <span className="capitalize">{item.category}</span>
                    </Badge>
                    {item.priority === "alta" && <Badge variant="destructive">Prioridade alta</Badge>}
                    {item.bought && <Badge variant="secondary">Comprado</Badge>}
                  </div>
                </div>
                <Button variant={item.bought ? "outline" : "default"} className="min-h-12"
                  aria-label={item.bought ? `Desfazer compra de ${item.name}` : `Comprado: ${item.name}`}
                  disabled={!!savingItem || clearing} onClick={() => toggleBought(item)}>
                  {savingItem === item.id ? "A guardar…" : item.bought ? "Desfazer" : "Comprado"}
                </Button>
              </CardContent>
            </Card>;
          }) : <Card className="py-12">
            <CardContent className="text-center text-muted-foreground">Nenhum item encontrado</CardContent>
          </Card>)}
        </TabsContent>)}
      </Tabs>
    </>}
  </div>;
}
