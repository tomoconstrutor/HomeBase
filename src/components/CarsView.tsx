import { useOriginalData } from "@/hooks/use-original-data";
import { formatDueDate, supabase, todayInLisbon } from "@/lib/household";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadCars, originalKeys } from "@/lib/original-data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Car, Fuel, Wrench, FileText, Calendar, Edit2, Trash2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddCarDialog } from "./AddCarDialog";
import { EditCarDialog } from "./EditCarDialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";

interface CarItem {
  id: string;
  name: string;
  plate: string;
  owner: string;
  year?: string;
  color?: string;
  mileage?: string;
  nextService: string;
  nextInspection: string;
  fuelLevel: number;
}

interface CarsViewProps {
  onBack: () => void;
}

export function CarsView({ onBack }: CarsViewProps) {
  const { write } = useOriginalData();
  const query = useQuery({ queryKey: originalKeys.cars, queryFn: ({ signal }) => loadCars(signal),
    refetchInterval: 30_000, refetchOnWindowFocus: "always" });
  const cars: CarItem[] = (query.data ?? []).map(({ fuel_level, next_service, next_inspection, ...car }) => ({
    ...car, fuelLevel: fuel_level, nextService: next_service ?? "", nextInspection: next_inspection ?? "",
  }));
  const [editingCar, setEditingCar] = useState<CarItem | null>(null);
  const [deletingCarId, setDeletingCarId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<Pick<CarItem, "id" | "nextService" | "nextInspection"> | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const details = cars.find(car => car.id === detailsId);
  const scheduleCar = cars.find(car => car.id === schedule?.id);

  function carFields({ fuelLevel, nextService, nextInspection, name, plate, owner, year, color, mileage }: Omit<CarItem, "id">) {
    return { name: name.trim(), plate: plate.trim(), owner: owner.trim(), year, color, mileage,
      fuel_level: fuelLevel, next_service: nextService || null, next_inspection: nextInspection || null };
  }
  const addCar = (car: CarItem) => write(() => supabase.from("cars")
    .upsert({ id: car.id, ...carFields(car) }, { onConflict: "id", ignoreDuplicates: true }), "cars");
  const editCar = (car: CarItem) => write(() => supabase.from("cars").update(carFields(car)).eq("id", car.id).select("id").single(), "cars");
  async function deleteCar(id: string) {
    if (await write(() => supabase.from("cars").delete().eq("id", id).select("id").single(), "cars")) {
      toast({ title: "Carro removido", description: "O carro foi removido com sucesso" });
    }
  }

  async function saveSchedule(event: React.FormEvent) {
    event.preventDefault();
    if (!schedule || !scheduleCar || savingSchedule) return;
    setSavingSchedule(true);
    try {
      const saved = await write(() => supabase.from("cars").update({
        next_service: schedule.nextService || null,
        next_inspection: schedule.nextInspection || null,
      }).eq("id", schedule.id).select("id").single(), "cars");
      if (saved) setSchedule(null);
    } finally {
      setSavingSchedule(false);
    }
  }

  const today = todayInLisbon();
  const dateLabel = (date: string) => date ? formatDueDate(date) : "Por agendar";

  const getDateStatus = (dateString: string) => {
    if (!dateString) return "ok";
    const days = (Date.parse(dateString) - Date.parse(today)) / 86_400_000;
    if (days < 0) return "overdue";
    if (days <= 7) return "urgent";
    if (days <= 30) return "warning";
    return "ok";
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "overdue": return "text-destructive";
      case "urgent": return "text-orange-500";
      case "warning": return "text-yellow-600";
      default: return "text-foreground";
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "overdue": return <Badge variant="destructive" className="ml-2">Atrasado</Badge>;
      case "urgent": return <Badge className="ml-2 bg-orange-500">Urgente</Badge>;
      case "warning": return <Badge className="ml-2 bg-yellow-500">Em breve</Badge>;
      default: return null;
    }
  };

  if (!query.data) return <div className="space-y-3 p-4">
    <Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>
    {query.isError ? <div className="space-y-2">
      <p role="alert">Não foi possível carregar os carros.</p>
      <Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button>
    </div> : <p role="status">A carregar os carros…</p>}
  </div>;

  return (
    <div className="min-h-screen bg-background p-4 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={onBack}
          aria-label="Voltar"
          className="shrink-0"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold bg-gradient-primary bg-clip-text text-transparent">
            Gestão de Carros
          </h1>
          <p className="text-muted-foreground">
            Manutenção e documentos dos veículos
          </p>
        </div>
        <AddCarDialog onAddCar={addCar} />
      </div>

      {/* Cars Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cars.map((car) => (
          <Card key={car.id} className="shadow-soft">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-gradient-primary text-white">
                    <Car className="h-6 w-6" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">{car.name}</CardTitle>
                    <p className="text-muted-foreground">{car.plate}</p>
                    {car.year && car.color && (
                      <p className="text-xs text-muted-foreground">{car.year} • {car.color}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{car.owner}</Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${car.name}`}
                    onClick={() => setEditingCar(car)}
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    aria-label={`Remover ${car.name}`}
                    onClick={() => setDeletingCarId(car.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Alerts */}
              {(getDateStatus(car.nextService) !== "ok" || getDateStatus(car.nextInspection) !== "ok" || car.fuelLevel < 25) && (
                <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                  <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    {getDateStatus(car.nextService) !== "ok" && (
                      <p className="text-destructive">Revisão {getDateStatus(car.nextService) === "overdue" ? "atrasada" : "próxima"}</p>
                    )}
                    {getDateStatus(car.nextInspection) !== "ok" && (
                      <p className="text-destructive">Inspeção {getDateStatus(car.nextInspection) === "overdue" ? "atrasada" : "próxima"}</p>
                    )}
                    {car.fuelLevel < 25 && (
                      <p className="text-destructive">Combustível baixo</p>
                    )}
                  </div>
                </div>
              )}

              {/* Mileage */}
              {car.mileage && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Quilometragem</span>
                  <span className="font-medium">{parseInt(car.mileage).toLocaleString("pt-PT")} km</span>
                </div>
              )}

              {/* Fuel Level */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <Fuel className="h-4 w-4 text-primary" />
                    Combustível
                  </span>
                  <span className={`font-medium ${car.fuelLevel < 25 ? "text-destructive" : ""}`}>
                    {car.fuelLevel}%
                  </span>
                </div>
                <div className="w-full bg-secondary rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      car.fuelLevel < 25 ? "bg-destructive" : "bg-gradient-primary"
                    }`}
                    style={{ width: `${car.fuelLevel}%` }}
                  />
                </div>
              </div>

              {/* Next Service */}
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Wrench className="h-4 w-4" />
                  Próxima Revisão
                </span>
                <div className="flex items-center">
                  <span className={`font-medium ${getStatusColor(getDateStatus(car.nextService))}`}>
                    {dateLabel(car.nextService)}
                  </span>
                  {getStatusBadge(getDateStatus(car.nextService))}
                </div>
              </div>

              {/* Next Inspection */}
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <FileText className="h-4 w-4" />
                  Próxima Inspeção
                </span>
                <div className="flex items-center">
                  <span className={`font-medium ${getStatusColor(getDateStatus(car.nextInspection))}`}>
                    {dateLabel(car.nextInspection)}
                  </span>
                  {getStatusBadge(getDateStatus(car.nextInspection))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-2">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => setSchedule({
                  id: car.id, nextService: car.nextService, nextInspection: car.nextInspection,
                })}>
                  <Calendar className="h-4 w-4 mr-2" />
                  Agendar
                </Button>
                <Button variant="outline" size="sm" className="flex-1" onClick={() => setDetailsId(car.id)}>
                  Ver Detalhes
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {schedule && <Dialog open onOpenChange={open => { if (!open && !savingSchedule) setSchedule(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agendar manutenção</DialogTitle>
            <DialogDescription>{scheduleCar ? scheduleCar.name : "Este carro já não está disponível."}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={saveSchedule}>
            <div className="space-y-2">
              <Label htmlFor="schedule-service">Próxima revisão</Label>
              <Input id="schedule-service" type="date" value={schedule.nextService} disabled={savingSchedule}
                onChange={event => setSchedule({ ...schedule, nextService: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="schedule-inspection">Próxima inspeção</Label>
              <Input id="schedule-inspection" type="date" value={schedule.nextInspection} disabled={savingSchedule}
                onChange={event => setSchedule({ ...schedule, nextInspection: event.target.value })} />
            </div>
            <Button disabled={savingSchedule || !scheduleCar}>Guardar datas</Button>
          </form>
        </DialogContent>
      </Dialog>}

      {details && <Dialog open onOpenChange={open => { if (!open) setDetailsId(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{details.name}</DialogTitle>
            <DialogDescription>Detalhes do carro</DialogDescription>
          </DialogHeader>
          <dl className="space-y-2">
            {[
              ["Matrícula", details.plate], ["Proprietário", details.owner], ["Ano", details.year],
              ["Cor", details.color], ["Quilometragem", details.mileage],
              ["Combustível", `${details.fuelLevel}%`], ["Próxima revisão", dateLabel(details.nextService)],
              ["Próxima inspeção", dateLabel(details.nextInspection)],
            ].map(([label, value]) => <div className="flex justify-between gap-4" key={label}>
              <dt className="font-medium">{label}</dt><dd className="text-right">{value || "—"}</dd>
            </div>)}
          </dl>
          <Button variant="outline" onClick={() => setDetailsId(null)}>Fechar</Button>
        </DialogContent>
      </Dialog>}

      {/* Edit Dialog */}
      <EditCarDialog
        car={editingCar}
        open={!!editingCar}
        onOpenChange={(open) => !open && setEditingCar(null)}
        onEditCar={editCar}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingCarId} onOpenChange={(open) => !open && setDeletingCarId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover este carro? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deletingCarId && deleteCar(deletingCarId)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
