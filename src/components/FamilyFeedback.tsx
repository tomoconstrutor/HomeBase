import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useOriginalData } from "@/hooks/use-original-data";
import { formatCompletion, supabase } from "@/lib/household";

type Kind = "improvement" | "problem";
type Feedback = { id: string; kind: Kind; message: string; author_id: string; created_at: string };

const labels: Record<Kind, string> = { improvement: "Melhoria", problem: "Problema" };

export function FamilyFeedback() {
  const { data, actor, write } = useOriginalData();
  const [kind, setKind] = useState<Kind>("improvement");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(false);
  const feedback = useQuery({
    queryKey: ["family-feedback"],
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("family_feedback")
        .select("id, kind, message, author_id, created_at").order("created_at", { ascending: false }).order("id")
        .abortSignal(signal);
      if (error) throw error;
      return data as Feedback[];
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || !message.trim() || sending) return;
    setSending(true);
    setSaved(false);
    try {
      const ok = await write(() => supabase.from("family_feedback").insert({
        kind, message: message.trim(), author_id: actor,
      }));
      if (ok) {
        setMessage("");
        setSaved(true);
        await feedback.refetch();
      }
    } finally {
      setSending(false);
    }
  }

  return <Card className="shadow-soft">
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <MessageSquarePlus className="h-5 w-5 text-primary" aria-hidden="true" />
        Melhorias e problemas
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-4">
      <form className="space-y-3" onSubmit={submit}>
        <div className="space-y-1">
          <Label htmlFor="feedback-kind">Tipo</Label>
          <select id="feedback-kind" className="block rounded-md border bg-background p-2 text-sm"
            value={kind} disabled={sending} onChange={event => setKind(event.target.value === "problem" ? "problem" : "improvement")}>
            <option value="improvement">Melhoria</option>
            <option value="problem">Problema</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="feedback-message">Descrição</Label>
          <Textarea id="feedback-message" rows={3} maxLength={1000} required value={message} disabled={sending}
            onChange={event => { setMessage(event.target.value); setSaved(false); }} />
        </div>
        {!actor && <p className="text-sm text-muted-foreground">Escolhe o teu nome no topo da página para enviar.</p>}
        <Button disabled={!actor || !message.trim() || sending}>{sending ? "A guardar…" : "Adicionar"}</Button>
        {saved && <p className="text-sm text-success" role="status">Registo guardado.</p>}
      </form>
      {feedback.isPending && <p className="text-sm text-muted-foreground" role="status">A carregar os registos…</p>}
      {feedback.isError && <div className="space-y-2">
        <p className="text-sm text-destructive" role="alert">Não foi possível carregar os registos.</p>
        <Button variant="outline" size="sm" onClick={() => feedback.refetch()}>Tentar novamente</Button>
      </div>}
      {feedback.isSuccess && (feedback.data.length ? <ul className="divide-y">
        {feedback.data.map(item => <li className="space-y-2 py-3" key={item.id}>
          <Badge variant={item.kind === "problem" ? "destructive" : "secondary"}>{labels[item.kind]}</Badge>
          <p className="whitespace-pre-wrap break-words text-sm">{item.message}</p>
          <p className="text-xs text-muted-foreground">
            {data.members.find(member => member.id === item.author_id)?.name ?? "Pessoa da família"} · {formatCompletion(item.created_at)}
          </p>
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">Ainda não há melhorias ou problemas registados.</p>)}
    </CardContent>
  </Card>;
}
