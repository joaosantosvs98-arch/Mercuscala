// Adaptador fino Supabase -> mesma "forma" do SDK do Base44 que os componentes usam.
// Os componentes continuam chamando base44.entities.X.list/filter/create/update/delete/bulkCreate
// e base44.auth.me/logout, então a troca de backend quase não mexe no código das telas.
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  // Não derruba o build; avisa no console do navegador.
  console.error('[MercuEscala] Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja .env.example).');
}

export const supabase = createClient(supabaseUrl || 'http://localhost', supabaseAnonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// Nome da entidade no Base44 -> tabela no Postgres
const TABLES = {
  Pessoa: 'me_pessoa',
  TipoCarne: 'me_tipo_carne',
  EscalaHistorico: 'me_escala_historico',
  Incompatibilidade: 'me_incompatibilidade',
  RegrasEscala: 'me_regras_escala',
};

const PAGE_SIZE = 1000; // limite padrão de linhas por requisição do PostgREST

// Erro no formato que o código antigo esperava (error.status / error.message)
function toError(error, status) {
  const err = new Error(error?.message || 'Erro no Supabase');
  err.status = status || (error?.code === '42501' ? 403 : 400);
  err.data = error;
  return err;
}

// Converte '-created_date' / 'nome' em { column, ascending }
function parseSort(sort) {
  if (!sort || typeof sort !== 'string') return { column: 'created_date', ascending: false };
  const desc = sort.startsWith('-');
  const column = sort.replace(/^[-+]/, '');
  return { column, ascending: !desc };
}

function applyFilters(query, filters) {
  if (!filters) return query;
  for (const [key, value] of Object.entries(filters)) {
    if (value === null) query = query.is(key, null);
    else if (Array.isArray(value)) query = query.in(key, value);
    else if (typeof value === 'object' && value.$in) query = query.in(key, value.$in);
    else query = query.eq(key, value);
  }
  return query;
}

async function currentEmail() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.user?.email || null;
}

// list/filter: sort (string estilo Base44), limit e skip opcionais.
// Sem limit, busca todas as linhas (paginando de 1000 em 1000).
async function select(table, filters, sort, limit, skip = 0) {
  const { column, ascending } = parseSort(sort);
  const build = (from, to) =>
    applyFilters(supabase.from(table).select('*'), filters)
      .order(column, { ascending, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, to);

  if (limit) {
    const { data, error, status } = await build(skip, skip + limit - 1);
    if (error) throw toError(error, status);
    return data || [];
  }

  const rows = [];
  let from = skip;
  for (;;) {
    const { data, error, status } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw toError(error, status);
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

// Campos que o Postgres preenche sozinho; não enviamos no insert/update.
const READ_ONLY = ['id', 'created_date', 'updated_date', 'created_by'];
function clean(record) {
  const out = { ...record };
  for (const k of READ_ONLY) delete out[k];
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

// Com RLS, UPDATE/DELETE sem permissão não dá erro: só afeta 0 linhas.
// Tratamos 0 linhas como erro 403, como o Base44 fazia para não-admins.
function forbidden() {
  return toError({ message: 'Sem permissão (somente administradores podem alterar dados).', code: '42501' }, 403);
}

function makeEntity(table) {
  return {
    list: (sort, limit, skip) => select(table, null, sort, limit, skip),
    filter: (filters, sort, limit, skip) => select(table, filters, sort, limit, skip),
    async get(id) {
      const { data, error, status } = await supabase.from(table).select('*').eq('id', id).single();
      if (error) throw toError(error, status);
      return data;
    },
    async create(record) {
      const created_by = await currentEmail();
      const { data, error, status } = await supabase
        .from(table)
        .insert({ ...clean(record), created_by })
        .select()
        .single();
      if (error) throw toError(error, status);
      return data;
    },
    async bulkCreate(records) {
      if (!records?.length) return [];
      const created_by = await currentEmail();
      const { data, error, status } = await supabase
        .from(table)
        .insert(records.map((r) => ({ ...clean(r), created_by })))
        .select();
      if (error) throw toError(error, status);
      return data || [];
    },
    async update(id, changes) {
      const { data, error, status } = await supabase.from(table).update(clean(changes)).eq('id', id).select();
      if (error) throw toError(error, status);
      if (!data || data.length === 0) throw forbidden();
      return data[0];
    },
    async delete(id) {
      const { data, error, status } = await supabase.from(table).delete().eq('id', id).select('id');
      if (error) throw toError(error, status);
      if (!data || data.length === 0) throw forbidden();
      return { success: true };
    },
  };
}

// Usuário no formato do Base44: { id, email, full_name, role, created_date }
async function me() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) throw toError(error || { message: 'Não autenticado' }, 401);
  const authUser = data.user;
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, created_date')
    .eq('id', authUser.id)
    .maybeSingle();
  return {
    id: authUser.id,
    email: authUser.email,
    full_name: profile?.full_name || authUser.user_metadata?.full_name || '',
    role: profile?.role || 'user',
    created_date: profile?.created_date || authUser.created_at,
  };
}

const auth = {
  me,
  isAuthenticated: async () => {
    const { data } = await supabase.auth.getSession();
    return !!data?.session;
  },
  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async signUp(email, password, fullName) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName || '' }, emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
    return data;
  },
  // Base44: logout(redirectUrl?). Aqui encerra a sessão; o AuthContext mostra a tela de login.
  async logout(redirectUrl) {
    await supabase.auth.signOut();
    if (redirectUrl) window.location.href = '/';
  },
  // Base44: redirectToLogin(). A tela de login é renderizada pelo App quando não há sessão.
  redirectToLogin() {
    if (window.location.pathname !== '/') window.location.href = '/';
  },
};

// Base44: base44.entities.User.delete(id) — aqui só é possível excluir a PRÓPRIA conta (RPC).
const User = {
  async delete(id) {
    const { data } = await supabase.auth.getUser();
    if (!data?.user || data.user.id !== id) throw forbidden();
    const { error, status } = await supabase.rpc('delete_own_account');
    if (error) throw toError(error, status);
    await supabase.auth.signOut();
    return { success: true };
  },
};

// Chama a Edge Function "gerar-escala" (somente admin). Devolve
// { seg_qua: {pessoa: [carnes]}, qui_sab: {...}, justificativas: [], avisos: [], violacoes, modelo }
async function gerarEscalaIA(ia = 'auto') {
  const { data, error } = await supabase.functions.invoke('gerar-mercuescala', { body: { ia } });
  if (error) {
    let msg = error.message || 'Erro ao chamar a IA.';
    try {
      const body = await error.context?.json?.();
      if (body?.error) msg = body.error;
    } catch {
      /* resposta sem JSON */
    }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

async function renomear(fn, id, nome) {
  const { error, status } = await supabase.rpc(fn, { p_id: id, p_novo: nome });
  if (error) throw toError(error, status);
}
const renomearPessoa = (id, nome) => renomear('me_renomear_pessoa', id, nome);
const renomearCarne = (id, nome) => renomear('me_renomear_carne', id, nome);

export const db = {
  entities: {
    Pessoa: makeEntity(TABLES.Pessoa),
    TipoCarne: makeEntity(TABLES.TipoCarne),
    EscalaHistorico: makeEntity(TABLES.EscalaHistorico),
    Incompatibilidade: makeEntity(TABLES.Incompatibilidade),
    RegrasEscala: makeEntity(TABLES.RegrasEscala),
    User,
  },
  auth,
  functions: { gerarEscalaIA, renomearPessoa, renomearCarne },
};

// Mantém o nome "base44" para que os componentes mudem só a linha do import.
export const base44 = db;
export default db;
