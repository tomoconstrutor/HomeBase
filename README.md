# HomeBase

HomeBase é um quadro de tarefas e projetos para a família. A família entra com a mesma conta e escolhe o nome de cada pessoa dentro da aplicação. No tablet da sala, abre **Painel da casa** para ver as tarefas de hoje e em atraso.

## Desenvolvimento

1. Instala Node.js 24 e executa `npm ci`.
2. Copia `.env.example` para `.env.local` e preenche o URL do projeto Supabase e a chave **publishable**.
3. Executa `npm run dev`. Para verificar o projeto, executa `npm run lint`, `npm run typecheck` e `npm run build`.
4. Usa `npm run preview` para abrir a compilação em `/HomeBase/` e verificar os caminhos dos ficheiros.
5. Numa base de teste vazia com a migração aplicada, executa `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/household.sql` com a ligação à base de teste. O teste reverte os dados que cria.

## Configuração do Supabase

1. Cria um projeto HomeBase na organização da família. Aplica a migração em `supabase/migrations` ao projeto novo. A migração cria as tabelas, as políticas de acesso e o agendamento das tarefas recorrentes.
2. Em **Authentication → Users**, cria a conta de email e palavra-passe da família com o email confirmado. Em **Authentication**, desativa novos registos públicos e o acesso anónimo.
3. Copia o UUID da conta. No SQL Editor, executa o comando abaixo, substituindo o valor de exemplo pelo UUID. A tabela aceita uma conta.

   ```sql
   insert into homebase_private.household_account (user_id)
   values ('COLOCA-AQUI-O-UUID-DA-CONTA');
   ```

4. Guarda a palavra-passe num gestor de palavras-passe. Se precisar de ser recuperada, redefine-a no Supabase. O projeto só usa o URL e a chave **publishable** no browser.

## GitHub Pages

1. Em **Settings → Pages → Build and deployment**, escolhe **GitHub Actions**.
2. A publicação usa o URL e a chave pública do projeto HomeBase. Para usar outro projeto, substitui os valores em **Settings → Secrets and variables → Actions → Variables** através de `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Usa uma chave com o prefixo `sb_publishable_`.
3. O workflow HomeBase valida o código nos pull requests e publica a compilação em [tomoconstrutor.github.io/HomeBase](https://tomoconstrutor.github.io/HomeBase/) a partir de `main`.
4. Testa a publicação com dados fictícios num projeto de teste separado ou numa base ainda vazia. Antes de introduzir dados reais, limpa os dados de demonstração pela ordem `chores`, `projects`, `categories`, `members` no SQL Editor, preservando a conta da família. Troca as variáveis e republica se usaste um projeto separado.

## Verificação em casa

- Fora da conta, confirma que a página só mostra a entrada. Uma conta fora da lista autorizada deve receber a mensagem de acesso recusado.
- Num telefone, escolhe um nome e cria um projeto e uma tarefa. No tablet, abre **Painel da casa** e conclui a tarefa escolhendo outro nome. Depois de atualizar os dois dispositivos, confirma o responsável, o nome de quem concluiu, a hora e o progresso do projeto.
- Cria uma tarefa semanal vencida. Confirma que só aparece uma vez em atraso. Tenta concluí-la a partir dos dois dispositivos e verifica uma única conclusão e uma única próxima tarefa.
- Experimenta a página no telefone e no tablet com a ligação interrompida e depois restabelecida. Verifica o aviso e confirma que voltar a ligar atualiza o quadro.
- No tablet, adiciona o endereço ao ecrã principal. Abre o atalho, ativa o painel e confirma que o modo é mantido ao voltar a abrir.
