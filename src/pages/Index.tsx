import { Component, lazy, Suspense, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dashboard } from "@/components/Dashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { OriginalContext } from "@/hooks/use-original-data";
import type { OriginalSection } from "@/hooks/use-original-data";
import { loadOriginalData, originalKeys } from "@/lib/original-data";
import { supabase } from "@/lib/household";

type View = "dashboard" | "category" | "grocery" | "cars";
const CategoryView = lazy(() => import("@/components/CategoryView").then(module => ({ default: module.CategoryView })));
const GroceryList = lazy(() => import("@/components/GroceryList").then(module => ({ default: module.GroceryList })));
const CarsView = lazy(() => import("@/components/CarsView").then(module => ({ default: module.CarsView })));

const affectedQueries = {
  home: [originalKeys.home, originalKeys.history],
  groceries: [originalKeys.groceries, originalKeys.groceryCounts],
  cars: [originalKeys.cars],
  feedback: [originalKeys.feedback],
};

class ViewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return <div className="space-y-3 p-4">
      <p role="alert">Não foi possível abrir esta secção. Verifica a ligação e volta a tentar.</p>
      <Button onClick={() => window.location.reload()}>Voltar ao painel</Button>
    </div>;
    return this.props.children;
  }
}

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
  const key = [...originalKeys.home, userId];
  const query = useQuery({
    queryKey: key, queryFn: ({ signal }) => loadOriginalData(signal),
    refetchInterval: 30_000, refetchOnWindowFocus: "always", refetchOnReconnect: "always", retry: false,
  });
  const [selected, setSelected] = useState(() => localStorage.getItem("homebase-member") ?? "");
  const [name, setName] = useState("");
  const pending = useRef(new Set<OriginalSection>());
  const data = query.data;
  const actor = data?.members.find(member => member.id === selected)?.id ?? "";
  const denied = (query.error as { code?: string } | null)?.code === "42501";

  async function write(operation: () => PromiseLike<{ error: { code?: string } | null }>, section: OriginalSection = "home") {
    if (pending.current.has(section)) {
      toast({ title: "Uma alteração está a ser guardada. Tenta novamente dentro de momentos." });
      return false;
    }
    pending.current.add(section);
    try {
      const { error } = await operation();
      if (error) throw error;
      return true;
    } catch (failure) {
      const code = (failure as { code?: string })?.code;
      const description = code === "23505" ? "Já existe um registo com esse nome."
        : code === "CHORE_ALREADY_COMPLETED" ? "Esta tarefa já foi concluída. Consulta o histórico."
        : "Verifica a ligação e volta a tentar.";
      toast({ title: "Não foi possível confirmar a gravação", description, variant: "destructive" });
      return false;
    } finally {
      pending.current.delete(section);
      for (const queryKey of affectedQueries[section]) {
        void client.cancelQueries({ queryKey }).then(() => client.invalidateQueries({ queryKey }));
      }
    }
  }

  if (!data || denied) return <main className="auth-card">
    <h1>Gestão Familiar</h1>
    <p role="status">{denied ? "Esta conta não tem acesso à casa." : query.isError ? "Não foi possível carregar os dados." : "A carregar…"}</p>
    {query.isError && !denied && <Button onClick={() => query.refetch()}>Tentar novamente</Button>}
    <Button variant="outline" onClick={signOut}>Sair</Button>
  </main>;

  return <OriginalContext.Provider value={{ data, actor, write }}>
    <div className="flex flex-wrap items-center justify-end gap-2 px-4 pt-2">
      <label htmlFor="active-person">Pessoa</label>
      <select id="active-person" className="field max-w-xs" value={actor} onChange={event => {
        setSelected(event.target.value);
        localStorage.setItem("homebase-member", event.target.value);
      }}>
        <option value="">Escolhe o teu nome</option>
        {data.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
      </select>
      <details>
        <summary className="min-h-11 cursor-pointer py-3">Adicionar pessoa</summary>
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
    {query.isError && <p className="px-4 text-destructive" role="alert">Não foi possível atualizar os dados.</p>}
    <ViewBoundary>
      <Suspense fallback={<p className="p-4" role="status">A carregar…</p>}>
        <OriginalViews />
      </Suspense>
    </ViewBoundary>
  </OriginalContext.Provider>;
}
