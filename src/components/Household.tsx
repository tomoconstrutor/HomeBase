import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { Check, House, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HouseholdForm } from "@/components/HouseholdForms";
import type { HouseholdAction } from "@/components/HouseholdForms";
import { formatCompletion, formatDueDate, readHousehold, todayInLisbon } from "@/lib/household";
import type { Chore, Snapshot } from "@/lib/household";

type OpenAction = (action: HouseholdAction) => void;

function ChoreList({ chores, data, open, board = false }: {
  chores: Chore[];
  data: Snapshot;
  open: OpenAction;
  board?: boolean;
}) {
  if (!chores.length) return <p className="empty">Sem tarefas nesta lista.</p>;

  return <ul className="task-list">
    {chores.map(chore => (
      <li className="task-row" key={chore.id}>
        <div>
          <strong>{chore.title}</strong>
          <p className="muted">{[
            data.members.find(member => member.id === chore.member_id)?.name,
            chore.due_on && formatDueDate(chore.due_on),
            data.categories.find(category => category.id === chore.category_id)?.name,
            data.projects.find(project => project.id === chore.project_id)?.name,
            chore.recurrence === "daily" && "Diária",
            chore.recurrence === "weekly" && "Semanal",
          ].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="actions">
          {!board && <Button variant="outline" aria-label={`Editar ${chore.title}`} onClick={() => open({ kind: "chore", chore })}><Pencil aria-hidden="true" /></Button>}
          <Button aria-label={`Concluir ${chore.title}`} onClick={() => open({ kind: "finish", chore })}><Check aria-hidden="true" /> Concluir</Button>
        </div>
      </li>
    ))}
  </ul>;
}

function ProjectList({ data, open }: { data: Snapshot; open: OpenAction }) {
  return <>
    <div className="section-heading">
      <h1>Projetos</h1>
      <Button disabled={!data.members.length} onClick={() => open({ kind: "project" })}><Plus aria-hidden="true" /> Novo projeto</Button>
    </div>
    {!data.projects.length && <p className="empty">Ainda não há projetos.</p>}
    <div className="cards">
      {data.projects.map(project => {
        const chores = data.chores.filter(chore => chore.project_id === project.id);
        const done = chores.filter(chore => chore.completed_at).length;
        return <article className="panel stack" key={project.id}>
          <div className="section-heading">
            <h2><NavLink to={`/projetos/${project.id}`}>{project.name}</NavLink></h2>
            <Button variant="outline" aria-label={`Editar ${project.name}`} onClick={() => open({ kind: "project", project })}><Pencil aria-hidden="true" /></Button>
          </div>
          <p className="muted">{data.members.find(member => member.id === project.owner_id)?.name} · {done}/{chores.length} tarefas concluídas</p>
          <progress aria-label={`Progresso de ${project.name}`} max={chores.length || 1} value={done} />
          <NavLink className="text-link" to={`/projetos/${project.id}`}>Ver tarefas</NavLink>
        </article>;
      })}
    </div>
  </>;
}

function ProjectDetail({ data, open }: { data: Snapshot; open: OpenAction }) {
  const { id } = useParams();
  const project = data.projects.find(project => project.id === id);
  if (!project) return <p className="empty">Projeto indisponível. <NavLink className="text-link" to="/projetos">Voltar aos projetos</NavLink></p>;

  const chores = data.chores.filter(chore => chore.project_id === id);
  const pending = chores.filter(chore => !chore.completed_at);
  return <>
    <NavLink className="text-link" to="/projetos">Todos os projetos</NavLink>
    <div className="section-heading">
      <div><h1>{project.name}</h1><p className="muted">{chores.length - pending.length}/{chores.length} tarefas concluídas</p></div>
      <Button onClick={() => open({ kind: "chore", projectId: id })}><Plus aria-hidden="true" /> Nova tarefa</Button>
    </div>
    <ChoreList chores={pending} data={data} open={open} />
  </>;
}

function History({ data, today }: { data: Snapshot; today: string }) {
  const done = data.chores.filter(chore => chore.completed_at)
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  return <>
    <h1>Histórico</h1>
    <ul className="cards">
      {data.members.map(member => {
        const completed = done.filter(chore => chore.completed_by === member.id).length;
        const overdue = data.chores.filter(chore => chore.member_id === member.id && !chore.completed_at && chore.due_on && chore.due_on < today).length;
        return <li className="panel" key={member.id}><strong>{member.name}</strong><p className="muted">{completed} concluídas · {overdue} em atraso</p></li>;
      })}
    </ul>
    <h2>Concluídas</h2>
    {!done.length && <p className="empty">Ainda não há tarefas concluídas.</p>}
    <ul className="task-list">
      {done.map(chore => (
        <li className="task-row" key={chore.id}>
          <div>
            <strong>{chore.title}</strong>
            <p className="muted">Atribuída a {data.members.find(member => member.id === chore.member_id)?.name}
              {chore.due_on && ` · Prazo ${formatDueDate(chore.due_on)}`}</p>
            <p>Concluída por {data.members.find(member => member.id === chore.completed_by)?.name} · {formatCompletion(chore.completed_at)}</p>
          </div>
        </li>
      ))}
    </ul>
  </>;
}

export function Household({ userId, signOut }: { userId: string; signOut: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(() => localStorage.getItem("homebase-member"));
  const [board, setBoard] = useState(() => localStorage.getItem("homebase-mode") === "board");
  const [category, setCategory] = useState("");
  const [mine, setMine] = useState(true);
  const [today, setToday] = useState(todayInLisbon);
  const [action, setAction] = useState<HouseholdAction | null>(null);
  const [status, setStatus] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const query = useQuery({
    queryKey: ["household", userId],
    queryFn: ({ signal }) => readHousehold(signal),
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    retry: false,
  });

  useEffect(() => {
    const update = () => {
      setToday(todayInLisbon());
      setOnline(navigator.onLine);
    };
    const timer = window.setInterval(update, 15_000);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  function changeMode() {
    setBoard(!board);
    localStorage.setItem("homebase-mode", board ? "app" : "board");
    navigate("/");
  }

  function open(nextAction: HouseholdAction) {
    setStatus("");
    setAction(nextAction);
  }

  async function saved(message?: string) {
    setAction(null);
    setStatus(message ?? "");
    // Drop any snapshot request that started before the write acknowledged.
    await queryClient.cancelQueries({ queryKey: ["household", userId] });
    await queryClient.invalidateQueries({ queryKey: ["household", userId] });
  }

  const data = query.data;
  const denied = (query.error as { code?: string } | null)?.code === "42501";
  if (!data || denied) {
    return <main className="auth-card stack">
      <h1>HomeBase</h1>
      <p role={query.isError ? "alert" : "status"}>{denied ? "Esta conta não tem acesso à casa."
        : !online ? "Sem ligação à internet."
        : query.isError ? "Não foi possível carregar os dados da casa." : "A carregar a casa…"}</p>
      {query.isError && !denied && <Button onClick={() => query.refetch()}>Tentar novamente</Button>}
      <Button variant="outline" onClick={signOut}>Sair</Button>
    </main>;
  }

  const member = data.members.find(member => member.id === selected);
  const pending = data.chores.filter(chore => !chore.completed_at);
  const visible = pending.filter(chore => (!mine || chore.member_id === member?.id) && (!category || chore.category_id === category));

  return (
    <div className={board ? "homebase board" : "homebase"}>
      <header className="homebase-header">
        <div className="header-inner">
          <NavLink className="brand" to="/"><House aria-hidden="true" /> HomeBase</NavLink>
          <div className="actions">
            <Button variant="outline" onClick={changeMode}>{board ? "Abrir aplicação" : "Painel da casa"}</Button>
            <Button variant="ghost" onClick={signOut}>Sair</Button>
          </div>
        </div>
        {!board && member && <nav className="nav" aria-label="Menu principal">
          <NavLink to="/" end>Tarefas</NavLink>
          <NavLink to="/projetos">Projetos</NavLink>
          <NavLink to="/historico">Histórico</NavLink>
          <NavLink to="/casa">Pessoas e categorias</NavLink>
        </nav>}
      </header>
      <main className="homebase-main stack">
        {(!online || query.isError) && <p className="notice" role="alert">Sem ligação atualizada. Os dados podem estar desatualizados.</p>}
        {status && <p className="confirmation" role="status">{status}</p>}
        {board ? <>
          <h1>Painel da casa</h1>
          <div className="board-grid">
            <section className="panel stack"><h2>Hoje</h2><ChoreList chores={pending.filter(chore => chore.due_on === today)} data={data} open={open} board /></section>
            <section className="panel stack"><h2>Em atraso</h2><ChoreList chores={pending.filter(chore => chore.due_on && chore.due_on < today)} data={data} open={open} board /></section>
          </div>
        </> : <>
          <div className="member-control">
            <label htmlFor="active-member">Quem está a usar a aplicação?</label>
            <select id="active-member" className="field" value={member?.id ?? ""} onChange={event => {
              setSelected(event.target.value);
              localStorage.setItem("homebase-member", event.target.value);
              setMine(true);
            }}>
              <option value="">Escolhe o teu nome</option>
              {data.members.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}
            </select>
          </div>
          {!member ? <section className="panel stack">
            <h1>{data.members.length ? "Escolhe o teu nome" : "Adiciona a primeira pessoa"}</h1>
            <div><Button onClick={() => open({ kind: "member" })}><Plus aria-hidden="true" /> Adicionar pessoa</Button></div>
          </section> : <Routes>
            <Route path="/" element={<>
              <div className="section-heading">
                <h1>{mine ? "As minhas tarefas" : "Todas as tarefas"}</h1>
                <Button onClick={() => open({ kind: "chore", categoryId: category || undefined })}><Plus aria-hidden="true" /> Nova tarefa</Button>
              </div>
              <div className="filters">
                <label>Mostrar <select className="field" value={mine ? "mine" : "all"} onChange={event => setMine(event.target.value === "mine")}>
                  <option value="mine">As minhas tarefas</option><option value="all">Todas as tarefas</option>
                </select></label>
                <label>Categoria <select className="field" value={category} onChange={event => setCategory(event.target.value)}>
                  <option value="">Todas as categorias</option>
                  {data.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></label>
              </div>
              <ChoreList chores={visible} data={data} open={open} />
            </>} />
            <Route path="/projetos" element={<ProjectList data={data} open={open} />} />
            <Route path="/projetos/:id" element={<ProjectDetail data={data} open={open} />} />
            <Route path="/historico" element={<History data={data} today={today} />} />
            <Route path="/casa" element={<div className="cards">
              <section className="panel stack">
                <h1>Pessoas</h1>
                <ul>{data.members.map(person => <li key={person.id}>{person.name}</li>)}</ul>
                <Button onClick={() => open({ kind: "member" })}>Adicionar pessoa</Button>
              </section>
              <section className="panel stack">
                <h2>Categorias</h2>
                {data.categories.length ? <ul>{data.categories.map(item => <li key={item.id}>{item.name}</li>)}</ul> : <p className="muted">Ainda não há categorias.</p>}
                <Button onClick={() => open({ kind: "category" })}>Adicionar categoria</Button>
              </section>
            </div>} />
            <Route path="*" element={<p className="empty">Página indisponível. <NavLink className="text-link" to="/">Voltar às tarefas</NavLink></p>} />
          </Routes>}
        </>}
      </main>
      {action && <HouseholdForm action={action} data={data} selected={board ? null : member?.id ?? null} close={() => setAction(null)} saved={saved} />}
    </div>
  );
}
