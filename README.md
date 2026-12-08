# ScalaMeat (Supabase + Vercel)

App de escala de embaladores (React + Vite + Tailwind + shadcn/ui), migrado do Base44 para
**Supabase** (banco Postgres + login) e pronto para hospedar na **Vercel**.

```
supabase/schema.sql             tabelas, RLS, perfis (admin/user), gatilhos
supabase/import_from_base44.sql conversão dos CSVs exportados do Base44
src/api/supabaseClient.js       adaptador Supabase com a mesma "cara" do SDK do Base44
src/lib/AuthContext.jsx         login com Supabase Auth
src/pages/LoginPage.jsx         tela de entrar / cadastrar
vercel.json                     rewrite de SPA (todas as rotas -> index.html)
.env.example                    variáveis de ambiente necessárias
```

---

## 1. Criar o projeto no Supabase

1. Acesse <https://supabase.com>, entre (pode ser com o GitHub) e clique em **New project**.
2. Escolha um nome (ex.: `scalameat`), crie uma senha do banco (guarde-a) e a região
   **South America (São Paulo)**.
3. Espere o projeto terminar de ser criado (1–2 minutos).

## 2. Criar as tabelas (schema.sql)

1. No painel do Supabase, abra **SQL Editor** > **New query**.
2. Copie todo o conteúdo de `supabase/schema.sql`, cole e clique em **Run**.
3. Confira em **Table Editor**: devem aparecer `pessoa`, `tipo_carne`, `escala_historico` e `profiles`.

O que o script cria:

| Tabela (Supabase)   | Entidade Base44  | Campos                                                                 |
|---------------------|------------------|------------------------------------------------------------------------|
| `pessoa`            | Pessoa           | `nome`, `carnes_atribuidas` (Seg–Qua), `carnes_atribuidas_quisa` (Qui–Sáb), `observacao` |
| `tipo_carne`        | TipoCarne        | `nome`, `descricao`, `cor`                                             |
| `escala_historico`  | EscalaHistorico  | `pessoa_nome`, `carne_nome`, `turno` (`seg_qua`/`qui_sab`), `data_inicio`, `data_fim` |
| `profiles`          | User             | `role` (`admin` ou `user`), `email`, `full_name`                       |

Todas têm `id` (uuid), `created_date` e `updated_date`, como no Base44.

**Permissões (RLS):**
- **Ler:** qualquer usuário logado. (No Base44 a leitura era aberta a todos; aqui exigimos login,
  porque o app já pede login e a chave pública fica visível no navegador. Para liberar a leitura
  sem login, troque `to authenticated` por `to anon, authenticated` nas policies `*_select`.)
- **Criar, editar, excluir:** apenas quem tem `role = 'admin'` em `profiles`.
- Todo cadastro novo vira `user` automaticamente (gatilho `on_auth_user_created`).
  Um usuário comum não consegue se promover a admin.

## 3. Configurar o login (Supabase Auth)

Em **Authentication** > **Sign In / Providers** > **Email**:
- Deixe **Email** habilitado.
- **Confirm email** ligado (padrão): quem se cadastra recebe um link e só entra depois de confirmar.
  Se preferir entrar direto (uso interno), desligue essa opção.

Em **Authentication** > **URL Configuration**:
- **Site URL**: o endereço da Vercel (ex.: `https://scalameat.vercel.app`). Volte aqui depois do passo 6.
- **Redirect URLs**: adicione também `http://localhost:5173` para testar no computador.

> O servidor de e-mail gratuito do Supabase manda poucos e-mails por hora. Para muitos usuários,
> configure um SMTP próprio em **Authentication** > **Emails** > **SMTP Settings**.

## 4. Tornar o primeiro usuário admin

1. Abra o app (no computador ou já na Vercel), clique em **Cadastre-se** e crie sua conta.
2. Confirme o e-mail, se pedido.
3. No **SQL Editor** do Supabase, rode (troque o e-mail):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'seu-email@exemplo.com');
```

4. Saia e entre de novo no app. Para promover outras pessoas, rode o mesmo comando com o e-mail delas
   (ou edite a coluna `role` em **Table Editor** > `profiles`).

## 5. Variáveis de ambiente

Pegue os valores em **Project Settings** > **API** (ou o botão **Connect** no topo do painel):

| Variável                 | Onde achar                                   |
|--------------------------|----------------------------------------------|
| `VITE_SUPABASE_URL`      | Project URL (ex.: `https://abcd1234.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | chave **anon / public** (ou "publishable key") |

Nunca use a chave `service_role` / secret no app: ela ignora todas as permissões.

Para rodar no computador:

```bash
cp .env.example .env.local     # e preencha os dois valores
npm install
npm run dev                    # abre em http://localhost:5173
```

## 6. Publicar na Vercel

1. Suba esta pasta para um repositório no GitHub (o `.gitignore` já ignora `node_modules`, `dist` e `.env*`).
2. Em <https://vercel.com>, clique em **Add New…** > **Project** e importe o repositório.
3. A Vercel detecta **Vite** sozinha (build `npm run build`, saída `dist`). Não precisa mudar nada.
4. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
   (marque Production, Preview e Development).
5. Clique em **Deploy**.
6. Copie o endereço final (ex.: `https://scalameat.vercel.app`) e coloque-o em **Site URL** no Supabase (passo 3).

O `vercel.json` manda todas as rotas (`/escala`, `/carnes`, `/historico`…) para o `index.html`,
então recarregar a página em qualquer tela funciona.

Se mudar uma variável de ambiente depois, faça **Redeploy**: o Vite grava as variáveis no build.

## 7. Importar os dados do Base44 (CSV)

### 7.1 Exportar do Base44
No editor do Base44, abra **Dashboard** > **Data**, escolha cada entidade
(**Pessoa**, **TipoCarne**, **EscalaHistorico**) e exporte como **CSV**. Você terá 3 arquivos.
(Usuários do Base44 não são migrados: cada pessoa cria a própria conta no app novo.)

### 7.2 Mapeamento das colunas

| CSV do Base44                   | Coluna no Supabase                | Observação |
|---------------------------------|-----------------------------------|------------|
| `id`                            | (ignorado)                        | ids do Base44 não são uuid; cada linha ganha um id novo. O app liga tudo por **nome**, então nada quebra. |
| `created_date`                  | `created_date`                    | preservado |
| `updated_date`                  | (ignorado)                        | vira a data da importação |
| `created_by`                    | `created_by`                      | e-mail de quem criou |
| `nome`                          | `nome`                            | |
| `carnes_atribuidas`             | `carnes_atribuidas` (`text[]`)    | vem como `["Picanha","Alcatra"]`; o script converte para array |
| `carnes_atribuidas_quisa`       | `carnes_atribuidas_quisa` (`text[]`) | idem |
| `observacao`, `descricao`, `cor`| mesmos nomes                      | |
| `pessoa_nome`, `carne_nome`     | mesmos nomes                      | |
| `turno`                         | `turno`                           | só `seg_qua` ou `qui_sab` |
| `data_inicio`, `data_fim`       | `date`                            | `YYYY-MM-DD`; `data_fim` vazia vira nula |

Colunas extras do CSV (ex.: `created_by_id`, `is_sample`) são simplesmente ignoradas.

### 7.3 Passo a passo

1. No Supabase, **Table Editor** > **New table** > **Import data from CSV** e envie o CSV de **Pessoa**.
   Dê à tabela o nome **`base44_pessoa`**. Se o Supabase perguntar tipos, deixe as colunas como `text`.
   Pode desmarcar "Enable Row Level Security" nessa tabela temporária (ou deixar; tanto faz para o script).
2. Repita para **TipoCarne** -> **`base44_tipo_carne`** e **EscalaHistorico** -> **`base44_escala_historico`**.
3. Abra o **SQL Editor**, cole todo o `supabase/import_from_base44.sql` e clique em **Run**.
4. O resultado mostra quantas linhas há em cada tabela. Compare com os CSVs. A última consulta lista
   linhas do histórico que ficaram de fora (turno inválido ou sem `data_inicio`).
5. Abra o app e confira as telas **Escala**, **Carnes** e **Histórico**.
6. Se estiver tudo certo, apague as tabelas temporárias (comandos no final do script).

Se o CSV de alguma entidade não tiver uma coluna (ex.: `observacao` vazia em todas as linhas e omitida),
adicione essa coluna como `text` na tabela temporária antes de rodar o script.

Para só cadastrar nomes novos, sem CSV, use a tela **Escala** > **Importar Escala** (um nome por linha).

---

## Diferenças em relação ao Base44

- **Login:** e-mail e senha pelo Supabase (tela própria em português). Não há login com Google
  nem a tela de consentimento OAuth do Base44. Dá para ativar Google em
  **Authentication** > **Providers** no futuro, mas o botão não foi incluído.
- **Excluir minha conta** (Configurações) chama a função `delete_own_account()` do banco, que apaga
  apenas a conta de quem está logado.
- **Leitura dos dados** exige login (no Base44 era aberta).
- `list()` sem ordem explícita ordena por `created_date` mais recente primeiro, e sem limite busca
  todas as linhas.

## Gerar escala com IA (22/10/2026)
- Banco: `supabase/migration_2026_10_22_ia.sql` (já aplicada; também incluída no fim de `schema.sql`).
- Edge Function `gerar-escala` (código em `supabase/functions/gerar-escala/index.ts`), URL
  `https://ckesufzetlnrzqyjwpbm.supabase.co/functions/v1/gerar-escala`. Somente admin.
- Segredo obrigatório: `GEMINI_API_KEY` em
  https://supabase.com/dashboard/project/ckesufzetlnrzqyjwpbm/functions/secrets
  (opcional `GEMINI_MODEL`, padrão `gemini-2.5-flash`, com fallback para `gemini-flash-latest`).
- Cadastre "Reprocesso" como um tipo de carne/posto para poder marcar alguém como fixo nele.
