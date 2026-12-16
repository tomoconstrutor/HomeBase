import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOriginalData } from "@/hooks/use-original-data";
import { formatCompletion, supabase } from "@/lib/household";
import { originalKeys } from "@/lib/original-data";

type Completion = { chore_id: string; completed_at: string; completed_by: string; reopened: boolean };

export function CompletionHistoryDialog({ open, close }: { open: boolean; close: () => void }) {
  const { data } = useOriginalData();
  const history = useQuery({
    queryKey: originalKeys.history,
    enabled: open,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc("completion_history").abortSignal(signal);
      if (error) throw error;
      return data as Completion[];
    },
  });

  return <Dialog open={open} onOpenChange={value => { if (!value) close(); }}>
    <DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Histórico de tarefas</DialogTitle>
        <DialogDescription>Tarefas concluídas, da mais recente para a mais antiga.</DialogDescription>
      </DialogHeader>
      {history.isPending && <p role="status">A carregar o histórico…</p>}
      {history.isError && <div className="space-y-2">
        <p role="alert">Não foi possível carregar o histórico.</p>
        <Button variant="outline" onClick={() => history.refetch()}>Tentar novamente</Button>
      </div>}
      {history.isSuccess && (history.data.length ? <ul className="divide-y">
        {history.data.map(event => {
          const task = data.chores.find(chore => chore.id === event.chore_id);
          const person = data.members.find(member => member.id === event.completed_by)?.name;
          return <li className="space-y-1 py-3" key={`${event.chore_id}-${event.completed_at}`}>
            <p className="font-medium">{task?.title ?? "Tarefa"}{event.reopened && <span className="ml-2 font-normal text-muted-foreground">Reaberta</span>}</p>
            <p className="text-muted-foreground">{person ?? "Pessoa da família"} · {formatCompletion(event.completed_at)}</p>
          </li>;
        })}
      </ul> : <p>Ainda não há tarefas concluídas.</p>)}
      <Button variant="outline" onClick={close}>Fechar</Button>
    </DialogContent>
  </Dialog>;
}
