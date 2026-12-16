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
import { originalKeys } from "@/lib/original-data";

type Kind = "improvement" | "problem";
type Feedback = {
  id: string; kind: Kind; message: string; author_id: string; created_at: string;
  resolved_by: string | null; resolved_at: string | null;
};

const labels: Record<Kind, string> = { improvement: "Melhoria", problem: "Problema" };

export function FamilyFeedback() {
  const { data, actor, write } = useOriginalData();
  const [kind, setKind] = useState<Kind>("improvement");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [failedResolution, setFailedResolution] = useState<string | null>(null);
  const nameOf = (id: string) => data.members.find(member => member.id === id)?.name ?? "Pessoa da família";
  const feedback = useQuery({
    queryKey: originalKeys.feedback,
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("family_feedback")
        .select("id, kind, message, author_id, created_at, resolved_by, resolved_at")
        .order("created_at", { ascending: false }).order("id")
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
      }), "feedback");
      if (ok) {
        setMessage("");
        setSaved(true);
      }
    } finally {
      setSending(false);
    }
  }

  async function resolve(item: Feedback) {
    if (!actor || resolving || item.resolved_at) return;
    setResolving(item.id);
    setFailedResolution(null);
    const saved = await write(() => supabase.from("family_feedback").update({ resolved_by: actor })
      .eq("id", item.id).is("resolved_at", null).select("id").single(), "feedback");
    if (!saved) setFailedResolution(item.id);
    setResolving(null);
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
          <select id="feedback-kind" className="field block max-w-xs"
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
        {!actor && <p className="text-muted-foreground">Escolhe o teu nome no topo da página para adicionar ou resolver um registo.</p>}
        <Button disabled={!actor || !message.trim() || sending}>{sending ? "A guardar…" : "Adicionar"}</Button>
        {saved && <p className="text-success" role="status">Registo guardado.</p>}
      </form>
      {feedback.isPending && <p className="text-muted-foreground" role="status">A carregar os registos…</p>}
      {feedback.isError && <div className="space-y-2">
        <p className="text-destructive" role="alert">Não foi possível carregar os registos.</p>
        <Button variant="outline" size="sm" onClick={() => feedback.refetch()}>Tentar novamente</Button>
      </div>}
      {feedback.data && (feedback.data.length ? <ul className="divide-y">
        {feedback.data.map(item => <li className="space-y-2 py-3" key={item.id}>
          <div className="flex flex-wrap gap-2">
            <Badge variant={item.kind === "problem" ? "destructive" : "secondary"}>{labels[item.kind]}</Badge>
            <Badge variant={item.resolved_at ? "secondary" : "outline"}>{item.resolved_at ? "Resolvido" : "Aberto"}</Badge>
          </div>
          <p className="whitespace-pre-wrap break-words">{item.message}</p>
          <p className="text-muted-foreground">{nameOf(item.author_id)} · {formatCompletion(item.created_at)}</p>
          {item.resolved_at ? <p className="text-success">
            Resolvido por {nameOf(item.resolved_by)} · {formatCompletion(item.resolved_at)}
          </p> : <Button type="button" variant="outline" disabled={!actor || !!resolving} onClick={() => resolve(item)}>
            {resolving === item.id ? "A guardar…" : failedResolution === item.id ? "Tentar novamente" : "Marcar como resolvido"}
          </Button>}
        </li>)}
      </ul> : <p className="text-muted-foreground">Ainda não há melhorias ou problemas registados.</p>)}
    </CardContent>
  </Card>;
}
