import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { HashRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/household";
import Index from "@/pages/Index";
import { Toaster } from "@/components/ui/toaster";
import "./household.css";

function SignIn() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = event.currentTarget.elements.namedItem("email");
    const password = event.currentTarget.elements.namedItem("password");
    if (!(email instanceof HTMLInputElement) || !(password instanceof HTMLInputElement)) return;

    setPending(true);
    setError("");
    try {
      const result = await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value,
      });
      if (result.error) {
        setError(result.error.status === 400 ? "Confirma o email e a palavra-passe." : "Não foi possível entrar. Tenta novamente.");
      }
    } catch {
      setError("Não foi possível ligar. Verifica a ligação e tenta novamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-card">
      <h1>HomeBase</h1>
      <p className="muted">Entra com a conta da família.</p>
      <form onSubmit={submit} className="stack">
        <label>Email <Input name="email" type="email" autoComplete="username" required /></label>
        <label>Palavra-passe <Input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="notice" role="alert">{error}</p>}
        <Button disabled={pending}>{pending ? "A entrar…" : "Entrar"}</Button>
      </form>
    </main>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [signOutError, setSignOutError] = useState(false);
  const [queryClient] = useState(() => new QueryClient());

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!nextSession) queryClient.clear();
      setSession(nextSession);
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  async function signOut() {
    setSignOutError(false);
    try {
      const result = await supabase.auth.signOut({ scope: "local" });
      if (result.error) setSignOutError(true);
    } catch {
      setSignOutError(true);
    }
  }

  if (!supabase) {
    return <main className="auth-card"><h1>HomeBase</h1><p role="status">A ligação à base de dados ainda precisa de ser configurada.</p></main>;
  }
  if (session === undefined) return <main className="auth-card" role="status">A carregar…</main>;
  if (!session) return <SignIn />;

  return (
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        {signOutError && <p className="notice" role="alert">Não foi possível sair. Tenta novamente.</p>}
        <Index key={session.user.id} userId={session.user.id} signOut={signOut} />
        <Toaster />
      </HashRouter>
    </QueryClientProvider>
  );
}
