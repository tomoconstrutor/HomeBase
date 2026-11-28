import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dashboard } from "@/components/Dashboard";
import { CategoryView } from "@/components/CategoryView";
import { GroceryList } from "@/components/GroceryList";
import { CarsView } from "@/components/CarsView";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { OriginalContext } from "@/hooks/use-original-data";
import { loadOriginalData } from "@/lib/original-data";
import { supabase } from "@/lib/household";

type View = "dashboard" | "category" | "grocery" | "cars";

function OriginalViews() {
  const [currentView, setCurrentView] = useState<View>("dashboard");
  const [selectedCategory, setSelectedCategory] = useState<string>("");

  const handleCategoryClick = (categoryName: string) => {
    setSelectedCategory(categoryName);
    setCurrentView("category");
  };

  const handleBackToDashboard = () => {
    setCurrentView("dashboard");
    setSelectedCategory("");
  };

  const handleGroceryListClick = () => {
    setCurrentView("grocery");
  };

  const handleCarsClick = () => {
    setCurrentView("cars");
  };

  if (currentView === "category") {
    return (
      <CategoryView 
        categoryId={selectedCategory}
        onBack={handleBackToDashboard}
      />
    );
  }

  if (currentView === "grocery") {
    return (
      <GroceryList onBack={handleBackToDashboard} />
    );
  }

  if (currentView === "cars") {
    return (
      <CarsView onBack={handleBackToDashboard} />
    );
  }

  return (
    <Dashboard 
      onCategoryClick={handleCategoryClick}
      onGroceryClick={handleGroceryListClick}
      onCarsClick={handleCarsClick}
    />
  );
}

export default function Index({ userId, signOut }: { userId: string; signOut: () => void }) {
  const client = useQueryClient();
  const key = ["original-homebase", userId];
  const query = useQuery({
    queryKey: key, queryFn: ({ signal }) => loadOriginalData(signal),
    refetchInterval: 30_000, refetchOnWindowFocus: "always", refetchOnReconnect: "always", retry: false,
  });
  const [selected, setSelected] = useState(() => localStorage.getItem("homebase-member") ?? "");
  const [name, setName] = useState("");
  const pending = useRef(false);
  const data = query.data;
  const actor = data?.members.find(member => member.id === selected)?.id ?? "";
  const denied = (query.error as { code?: string } | null)?.code === "42501";

  async function write(operation: () => PromiseLike<{ error: { code?: string } | null }>) {
    if (pending.current) return false;
    pending.current = true;
    try {
      const { error } = await operation();
      if (error) throw error;
    } catch (failure) {
      const code = (failure as { code?: string })?.code;
      toast({ title: "Alteração não guardada", description: code === "23505" ? "Já existe um registo com esse nome." : "Atualiza os dados e volta a tentar.", variant: "destructive" });
      return false;
    } finally {
      pending.current = false;
      await client.cancelQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: key });
    }
    return true;
  }

  if (!data || denied) return <main className="auth-card">
    <h1>Gestão Familiar</h1>
    <p role="status">{denied ? "Esta conta não tem acesso à casa." : query.isError ? "Não foi possível carregar os dados." : "A carregar…"}</p>
    {query.isError && !denied && <Button onClick={() => query.refetch()}>Tentar novamente</Button>}
    <Button variant="outline" onClick={signOut}>Sair</Button>
  </main>;

  return <OriginalContext.Provider value={{ data, actor, write }}>
    <div className="flex flex-wrap items-center justify-end gap-2 px-4 pt-2 text-sm">
      <label htmlFor="active-person">Pessoa</label>
      <select id="active-person" className="rounded-md border bg-background p-2" value={actor} onChange={event => {
        setSelected(event.target.value);
        localStorage.setItem("homebase-member", event.target.value);
      }}>
        <option value="">Escolhe o teu nome</option>
        {data.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
      </select>
      <details>
        <summary className="cursor-pointer">Adicionar pessoa</summary>
        <form className="flex flex-wrap items-center gap-2" onSubmit={async event => {
          event.preventDefault();
          if (name.trim() && await write(() => supabase.from("members").insert({ name: name.trim() }))) setName("");
        }}>
          <Input aria-label="Nome da pessoa" maxLength={60} value={name} onChange={event => setName(event.target.value)} required />
          <Button size="sm">Guardar</Button>
        </form>
      </details>
      <Button size="sm" variant="ghost" onClick={signOut}>Sair</Button>
    </div>
    {query.isError && <p className="px-4 text-sm text-destructive" role="alert">Não foi possível atualizar os dados.</p>}
    <OriginalViews />
  </OriginalContext.Provider>;
}
