import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { newRecordId } from "@/lib/utils";

interface CarFormData {
  name: string;
  plate: string;
  owner: string;
  year: string;
  color: string;
  mileage: string;
  nextService: string;
  nextInspection: string;
  fuelLevel: number;
}

interface AddCarDialogProps {
  onAddCar: (car: CarFormData & { id: string }) => Promise<boolean>;
}

export function AddCarDialog({ onAddCar }: AddCarDialogProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const attempt = useRef<{ values: string; id: string } | null>(null);
  const [formData, setFormData] = useState<CarFormData>({
    name: "",
    plate: "",
    owner: "",
    year: "",
    color: "",
    mileage: "",
    nextService: "",
    nextInspection: "",
    fuelLevel: 100,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const values = { ...formData, name: formData.name.trim(), plate: formData.plate.trim(), owner: formData.owner.trim() };
    if (!values.name || !values.plate || !values.owner) {
      toast({
        title: "Erro",
        description: "Por favor preencha os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }

    // Keep the same ID while retrying the same car after a lost response.
    const serialized = JSON.stringify(values);
    if (attempt.current?.values !== serialized) {
      attempt.current = { id: newRecordId(), values: serialized };
    }
    setSaving(true);
    setFailed(false);
    const saved = await onAddCar({ ...values, id: attempt.current.id });
    setSaving(false);
    if (!saved) {
      setFailed(true);
      return;
    }
    attempt.current = null;

    toast({
      title: "Sucesso",
      description: "Carro adicionado com sucesso",
    });

    setFormData({
      name: "",
      plate: "",
      owner: "",
      year: "",
      color: "",
      mileage: "",
      nextService: "",
      nextInspection: "",
      fuelLevel: 100,
    });
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4 mr-2" />
          Adicionar Carro
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adicionar Novo Carro</DialogTitle>
          <DialogDescription>Preenche o nome, a matrícula e o proprietário.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-4" disabled={saving}>
            <div className="space-y-2">
              <Label htmlFor="name">Nome do Carro *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Ex: Toyota Corolla"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="plate">Matrícula *</Label>
              <Input
                id="plate"
                value={formData.plate}
                onChange={(e) => setFormData({ ...formData, plate: e.target.value })}
                placeholder="Ex: AA-00-BB"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="owner">Proprietário *</Label>
              <Input
                id="owner"
                value={formData.owner}
                onChange={(e) => setFormData({ ...formData, owner: e.target.value })}
                placeholder="Ex: Pai"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="year">Ano</Label>
                <Input
                  id="year"
                  value={formData.year}
                  onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                  placeholder="Ex: 2020"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="color">Cor</Label>
                <Input
                  id="color"
                  value={formData.color}
                  onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                  placeholder="Ex: Preto"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mileage">Quilometragem</Label>
              <Input
                id="mileage"
                value={formData.mileage}
                onChange={(e) => setFormData({ ...formData, mileage: e.target.value })}
                placeholder="Ex: 50000"
                type="number"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="nextService">Próxima Revisão</Label>
              <Input
                id="nextService"
                type="date"
                value={formData.nextService}
                onChange={(e) => setFormData({ ...formData, nextService: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="nextInspection">Próxima Inspeção</Label>
              <Input
                id="nextInspection"
                type="date"
                value={formData.nextInspection}
                onChange={(e) => setFormData({ ...formData, nextInspection: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fuelLevel">Nível de Combustível (%)</Label>
              <Input
                id="fuelLevel"
                type="number"
                min="0"
                max="100"
                value={formData.fuelLevel}
                onChange={(e) => setFormData({ ...formData, fuelLevel: parseInt(e.target.value) || 0 })}
              />
            </div>

          </fieldset>
          {failed && <p className="text-destructive" role="alert">Verifica a ligação e tenta novamente. Os dados do carro continuam aqui.</p>}
          <div className="flex gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving} className="flex-1">
              Cancelar
            </Button>
            <Button type="submit" disabled={saving} className="flex-1">
              {saving ? "A guardar…" : failed ? "Tentar novamente" : "Adicionar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
