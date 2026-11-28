# HomeBase

HomeBase reúne as tarefas por área da casa, as compras e os carros da família. A família entra com a mesma conta e escolhe o nome de cada pessoa dentro da aplicação.

## Desenvolvimento

1. Instala Node.js 24 e executa `npm ci`.
2. Copia `.env.example` para `.env.local` e preenche o URL do projeto Supabase e a chave **publishable**.
3. Executa `npm run dev`. Para verificar o projeto, executa `npm run lint`, `npm run typecheck` e `npm run build`.
4. Usa `npm run preview` para abrir a compilação em `/HomeBase/` e verificar os caminhos dos ficheiros.
5. Numa base de teste vazia com a migração aplicada, executa `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/household.sql` com a ligação à base de teste. O teste reverte os dados que cria.

## Configuração do Supabase

1. Num projeto novo, aplica por ordem as migrações em `supabase/migrations`. Num projeto existente, aplica apenas as migrações pendentes.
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
4. Testa com dados fictícios num projeto separado. Mantém o projeto de produção reservado para os dados da família.

## Verificação em casa

- Fora da conta, confirma que a página só mostra a entrada. Uma conta fora da lista autorizada deve receber a mensagem de acesso recusado.
- Num telefone, escolhe um nome, cria uma área e atribui uma tarefa a duas pessoas. No tablet, abre a mesma área e conclui a tarefa. Depois de atualizar os dois dispositivos, confirma os responsáveis e os totais no painel. Reabre a tarefa e confirma que fica pendente nos dois.
- Adiciona uma compra, assinala-a como comprada e edita um carro. Confirma que as alterações aparecem nos dois dispositivos.
- Experimenta a página no telefone e no tablet com a ligação interrompida e depois restabelecida. Verifica o aviso e confirma que voltar a ligar atualiza o quadro.
- No tablet, adiciona o endereço ao ecrã principal e confirma que o atalho abre o painel familiar.
