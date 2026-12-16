import { useOriginalData } from "@/hooks/use-original-data";
import { lazy, Suspense, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase, todayInLisbon } from "@/lib/household";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AddCategoryDialog } from "@/components/AddCategoryDialog";
import { DailyTasks } from "@/components/DailyTasks";
import { FamilyFeedback } from "@/components/FamilyFeedback";
import { loadGroceryCounts, originalKeys } from "@/lib/original-data";
import type { LucideIcon } from "lucide-react";
import { 
  Home, 
  Trees, 
  ChefHat, 
  Car, 
  Sparkles, 
  ShoppingCart, 
  CheckCircle2, 
  Trophy,
  Package
} from "lucide-react";

const CompletionHistoryDialog = lazy(() => import("@/components/CompletionHistoryDialog")
  .then(module => ({ default: module.CompletionHistoryDialog })));

interface Category {
  id: string;
  name: string;
  icon: LucideIcon;
  description: string;
  taskCount: number;
  completedCount: number;
}

interface DashboardProps {
  onCategoryClick: (categoryName: string) => void;
  onGroceryClick: () => void;
  onCarsClick: () => void;
}

export function Dashboard({ onCategoryClick, onGroceryClick, onCarsClick }: DashboardProps) {

  const { data, write } = useOriginalData();
  const icons = { Home, Trees, ChefHat, Car, Sparkles, Package };
  const categories: Category[] = data.categories.map(area => {
    const tasks = data.chores.filter(task => task.category_id === area.id);
    return { ...area, icon: icons[area.icon] ?? Package, taskCount: tasks.length,
      completedCount: tasks.filter(task => task.completed_at).length };
  }).sort((a, b) => {
    const originalOrder = ["Exterior", "Interior", "Cozinha", "Garagem", "Limpeza"];
    const rank = (name) => originalOrder.includes(name) ? originalOrder.indexOf(name) : originalOrder.length;
    return rank(a.name) - rank(b.name);
  });
  const addCategory = (area: { name: string; description: string; icon: string }) =>
    write(() => supabase.from("categories").insert({ ...area, name: area.name.trim() }));

  const [showHistory, setShowHistory] = useState(false);
  const [today, setToday] = useState(todayInLisbon);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayInLisbon()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const groceryCounts = useQuery({
    queryKey: originalKeys.groceryCounts, queryFn: ({ signal }) => loadGroceryCounts(signal),
    refetchInterval: 30_000, refetchOnWindowFocus: "always",
  });
  const groceryItems = groceryCounts.data;

  const totalTasks = data.chores.length;
  const completedTasks = data.chores.filter(task => task.completed_at).length;
  const completedToday = data.chores.filter(task => task.completed_at && todayInLisbon(new Date(task.completed_at)) === today).length;
  const completionPercentage = totalTasks ? (completedTasks / totalTasks) * 100 : 0;
  const familyMembers = data.members.map(member => ({
    name: member.name, avatar: member.name.slice(0, 1).toLocaleUpperCase("pt-PT"),
    points: data.chores.filter(task => task.completed_by === member.id).reduce((sum, task) => sum + task.points, 0),
  })).sort((a, b) => b.points - a.points);

  return (
    <div className="min-h-screen bg-background p-4 space-y-6">
      {showHistory && <Suspense fallback={<p role="status">A carregar o histórico…</p>}>
        <CompletionHistoryDialog open close={() => setShowHistory(false)} />
      </Suspense>}
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold bg-gradient-primary bg-clip-text text-transparent">
          Gestão Familiar
        </h1>
        <p className="text-muted-foreground">
          Organize a sua casa em família
        </p>
      </div>

      <DailyTasks today={today} />

      {/* Overall Progress */}
      <Card className="bg-gradient-card shadow-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-primary" />
            Progresso Geral
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span>Tarefas Concluídas</span>
              <span className="font-medium">{completedTasks}/{totalTasks}</span>
            </div>
            <Progress value={completionPercentage} className="h-3" />
            <div className="text-center text-muted-foreground">
              {Math.round(completionPercentage)}% concluído
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Categories Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Áreas da Casa</h2>
          <AddCategoryDialog onAddCategory={addCategory} />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((category) => {
            const progress = category.taskCount > 0 ? (category.completedCount / category.taskCount) * 100 : 0;
            const IconComponent = category.icon;
            
            return (
              <Card 
                key={category.id} 
                className="cursor-pointer hover:shadow-medium transition-all duration-200 hover:scale-105"
                onClick={() => onCategoryClick(category.id)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-primary text-white">
                      <IconComponent className="h-6 w-6" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{category.name}</CardTitle>
                      <p className="text-muted-foreground">
                        {category.completedCount}/{category.taskCount} tarefas
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <Progress value={progress} className="h-2" />
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Quick Actions Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Grocery List */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-primary" />
              Lista de Compras
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span>Itens Comprados</span>
                <span className="font-medium">{groceryItems ? `${groceryItems.bought}/${groceryItems.total}` : "—"}</span>
              </div>
              <Progress
                value={groceryItems?.total ? (groceryItems.bought / groceryItems.total) * 100 : 0}
                className="h-2"
              />
              {groceryCounts.isError && <p role="status">Total indisponível.</p>}
              <Button variant="outline" className="w-full" size="sm" onClick={onGroceryClick}>
                Ver Lista Completa
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Completed Tasks */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" />
              Tarefas Concluídas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="text-2xl font-bold text-success">
                {completedToday}
              </div>
              <p className="text-muted-foreground">
                Tarefas concluídas hoje
              </p>
              <Button 
                variant="outline" 
                className="w-full" 
                size="sm"
                onClick={() => setShowHistory(true)}
              >
                Ver Histórico
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Cars */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Car className="h-5 w-5 text-primary" />
              Carros
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <p className="text-muted-foreground">
                Gestão de manutenção e documentos dos carros da família
              </p>
              <Button 
                variant="outline" 
                className="w-full" 
                size="sm"
                onClick={onCarsClick}
              >
                Ver Carros
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Leaderboard */}
      <Card className="shadow-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-warning" />
            Classificação Familiar
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {familyMembers.map((member, index) => (
              <div key={member.name} className="flex items-center gap-3">
                <div className="flex items-center gap-2 min-w-[50px]">
                  <span className="text-lg font-bold text-muted-foreground">
                    #{index + 1}
                  </span>
                  {index === 0 && <Trophy className="h-4 w-4 text-warning" />}
                </div>
                <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-medium">
                  {member.avatar}
                </div>
                <div className="flex-1">
                  <div className="font-medium">{member.name}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-primary">{member.points}</div>
                  <div className="text-xs text-muted-foreground">pontos</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <FamilyFeedback />
    </div>
  );
}
