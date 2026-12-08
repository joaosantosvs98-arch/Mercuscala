// Supabase Edge Function: gerar-escala
// Gera um RASCUNHO de escala (Seg–Qua até 12h e Qua 13:30–Sex) com o Gemini, respeitando as regras do ScalaMeat.
// Somente administradores (JWT verificado + profiles.role = 'admin').
// Segredo necessário: GEMINI_API_KEY (Dashboard > Edge Functions > Secrets).
// Opcional: GEMINI_MODEL (padrão gemini-2.5-flash).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Pessoa = { nome: string; sexo: string | null; fixo_em: string | null; observacao: string | null;
  carnes_atribuidas: string[] | null; carnes_atribuidas_quisa: string[] | null };
type Carne = { nome: string; descricao: string | null; quem_embala: string | null };
type Incomp = { pessoa_a: string; pessoa_b: string; motivo: string | null };
type Hist = { pessoa_nome: string; carne_nome: string; turno: string; data_inicio: string };
type Escala = Record<string, string[]>;
type Turno = 'seg_qua' | 'qui_sab';
const TURNOS: Turno[] = ['seg_qua', 'qui_sab'];
const LABEL: Record<Turno, string> = { seg_qua: 'Seg–Qua até 12h', qui_sab: 'Qua 13:30–Sex' };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

const norm = (s: string | null | undefined) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export function grupoDe(c: Carne | undefined): string {
  const d = norm(c?.descricao);
  if (d.includes('traseiro')) return 'traseiro';
  if (d.includes('dianteiro')) return 'dianteiro';
  return 'outros';
}

export function lotacaoAlvo(pessoas: Pessoa[], carne: string): Record<Turno, number> {
  const k = norm(carne);
  return {
    seg_qua: pessoas.filter((p) => (p.carnes_atribuidas || []).some((x) => norm(x) === k)).length,
    qui_sab: pessoas.filter((p) => (p.carnes_atribuidas_quisa || []).some((x) => norm(x) === k)).length,
  };
}

function hojeBelem(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem' }).format(new Date());
}
function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// ---------------------------------------------------------------------------------------------
// Validação das regras OBRIGATÓRIAS (feita no servidor, independente do que a IA respondeu)
// ---------------------------------------------------------------------------------------------
export function validar(escala: Record<Turno, Escala>, pessoas: Pessoa[], carnes: Carne[], incomp: Incomp[]): string[] {
  const avisos: string[] = [];
  const pByNome = new Map(pessoas.map((p) => [norm(p.nome), p]));
  const cByNome = new Map(carnes.map((c) => [norm(c.nome), c]));
  const fixosPorPosto = new Map<string, string[]>();
  for (const p of pessoas) if (p.fixo_em) {
    const k = norm(p.fixo_em);
    fixosPorPosto.set(k, [...(fixosPorPosto.get(k) || []), p.nome]);
  }

  for (const t of TURNOS) {
    const e = escala[t] || {};
    // por carne -> pessoas
    const porCarne = new Map<string, string[]>();
    for (const [nome, lista] of Object.entries(e)) for (const c of lista) {
      porCarne.set(c, [...(porCarne.get(c) || []), nome]);
    }
    for (const [nome, lista] of Object.entries(e)) {
      const p = pByNome.get(norm(nome))!;
      for (const cn of lista) {
        const c = cByNome.get(norm(cn))!;
        const quem = c.quem_embala || 'ambos';
        if (quem === 'homens' && p.sexo !== 'M') {
          avisos.push(p.sexo
            ? `VIOLAÇÃO (${LABEL[t]}): ${p.nome} está em ${c.nome}, que é embalada só por homens.`
            : `ATENÇÃO (${LABEL[t]}): ${p.nome} está em ${c.nome} (só homens), mas o sexo de ${p.nome} não está cadastrado.`);
        }
        if (quem === 'mulheres' && p.sexo !== 'F') {
          avisos.push(p.sexo
            ? `VIOLAÇÃO (${LABEL[t]}): ${p.nome} está em ${c.nome}, que é embalada só por mulheres.`
            : `ATENÇÃO (${LABEL[t]}): ${p.nome} está em ${c.nome} (só mulheres), mas o sexo de ${p.nome} não está cadastrado.`);
        }
        const fixosAqui = fixosPorPosto.get(norm(c.nome));
        if (fixosAqui && !fixosAqui.some((f) => norm(f) === norm(p.nome))) {
          avisos.push(`VIOLAÇÃO (${LABEL[t]}): ${p.nome} está em ${c.nome}, que é posto fixo de ${fixosAqui.join(', ')}.`);
        }
      }
    }
    // incompatibilidades
    for (const i of incomp) {
      for (const [cn, nomes] of porCarne) {
        const ns = nomes.map(norm);
        if (ns.includes(norm(i.pessoa_a)) && ns.includes(norm(i.pessoa_b))) {
          avisos.push(`VIOLAÇÃO (${LABEL[t]}): ${i.pessoa_a} e ${i.pessoa_b} estão juntos em ${cn}, mas não podem trabalhar juntos${i.motivo ? ` (${i.motivo})` : ''}.`);
        }
      }
    }
    // pessoas fixas
    for (const p of pessoas) if (p.fixo_em) {
      const lista = e[p.nome] || [];
      const fixoCarne = cByNome.get(norm(p.fixo_em));
      if (!fixoCarne) {
        avisos.push(`ATENÇÃO: ${p.nome} está fixo em "${p.fixo_em}", mas não existe carne/posto com esse nome cadastrado.`);
      } else if (lista.length !== 1 || norm(lista[0]) !== norm(fixoCarne.nome)) {
        avisos.push(`VIOLAÇÃO (${LABEL[t]}): ${p.nome} deveria estar somente em ${fixoCarne.nome} (posto fixo), mas está em: ${lista.join(', ') || 'nada'}.`);
      }
    }
  }
  return [...new Set(avisos)];
}

// Converte a resposta da IA ([{pessoa, carnes}]) para {pessoa: [carnes]} usando os nomes oficiais
export function normalizarResposta(lista: unknown, pessoas: Pessoa[], carnes: Carne[], t: Turno, avisos: string[]): Escala {
  const pByNome = new Map(pessoas.map((p) => [norm(p.nome), p.nome]));
  const cByNome = new Map(carnes.map((c) => [norm(c.nome), c.nome]));
  const out: Escala = {};
  for (const item of Array.isArray(lista) ? lista : []) {
    const nome = pByNome.get(norm((item as any)?.pessoa));
    if (!nome) {
      avisos.push(`A IA citou uma pessoa que não existe no cadastro ("${(item as any)?.pessoa}") em ${LABEL[t]}; ignorada.`);
      continue;
    }
    const cs: string[] = [];
    for (const cn of Array.isArray((item as any)?.carnes) ? (item as any).carnes : []) {
      const c = cByNome.get(norm(cn));
      if (!c) { avisos.push(`A IA citou uma carne que não existe ("${cn}") para ${nome} em ${LABEL[t]}; ignorada.`); continue; }
      if (!cs.includes(c)) cs.push(c);
    }
    out[nome] = [...new Set([...(out[nome] || []), ...cs])];
  }
  for (const p of pessoas) if (!out[p.nome]) out[p.nome] = [];
  return out;
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    seg_qua: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      pessoa: { type: 'STRING' }, carnes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['pessoa', 'carnes'] } },
    qui_sab: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      pessoa: { type: 'STRING' }, carnes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['pessoa', 'carnes'] } },
    justificativas: { type: 'ARRAY', items: { type: 'STRING' } },
    avisos: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['seg_qua', 'qui_sab', 'justificativas', 'avisos'],
};

function montarPrompt(pessoas: Pessoa[], carnes: Carne[], incomp: Incomp[], regras: string, hist: Hist[], hoje: string, diasTrava = 20) {
  const quemLabel: Record<string, string> = { homens: 'SOMENTE HOMENS', mulheres: 'SOMENTE MULHERES', ambos: 'homens e mulheres' };
  const linhasCarnes = carnes.map((c) =>
    `- ${c.nome} | grupo: ${grupoDe(c)} | quem embala: ${quemLabel[c.quem_embala || 'ambos'] || 'homens e mulheres'}${c.descricao ? ` | descrição: ${c.descricao}` : ''}`).join('\n');
  const linhasPessoas = pessoas.map((p) =>
    `- ${p.nome} | sexo: ${p.sexo === 'M' ? 'masculino' : p.sexo === 'F' ? 'feminino' : 'NÃO INFORMADO'}${p.fixo_em ? ` | FIXO EM: ${p.fixo_em}` : ''}${p.observacao ? ` | obs: ${p.observacao}` : ''}`).join('\n');
  const linhasIncomp = incomp.length
    ? incomp.map((i) => `- ${i.pessoa_a} NÃO pode ficar junto com ${i.pessoa_b}${i.motivo ? ` (${i.motivo})` : ''}`).join('\n')
    : '- (nenhuma cadastrada)';

  // Resumo do histórico: por pessoa x carne -> última data, dias atrás e vezes nas últimas 8 semanas
  const resumo = new Map<string, { ultima: string; vezes: number }>();
  for (const h of hist) {
    const k = `${h.pessoa_nome}|||${h.carne_nome}`;
    const r = resumo.get(k) || { ultima: h.data_inicio, vezes: 0 };
    r.vezes++;
    if (h.data_inicio > r.ultima) r.ultima = h.data_inicio;
    resumo.set(k, r);
  }
  const linhasHist = [...resumo.entries()].map(([k, r]) => {
    const [p, c] = k.split('|||');
    return `- ${p} em ${c}: ${r.vezes}x, última em ${r.ultima} (${diasEntre(r.ultima, hoje)} dias atrás)`;
  }).sort().join('\n') || '- (sem histórico nas últimas 8 semanas)';

  // Lotação de cada carne por turno = quantidade de pessoas na escala atual (fallback: média do histórico)
  const semanas = new Set(hist.map((h) => h.data_inicio)).size || 1;
  const lotacao = carnes.map((c) => {
    const alvo = lotacaoAlvo(pessoas, c.nome);
    const s = alvo.seg_qua || Math.round(hist.filter((h) => h.carne_nome === c.nome && h.turno === 'seg_qua').length / semanas);
    const q = alvo.qui_sab || Math.round(hist.filter((h) => h.carne_nome === c.nome && h.turno === 'qui_sab').length / semanas);
    return `- ${c.nome}: Seg–Qua até 12h ${s} pessoa(s), Qua 13:30–Sex ${q} pessoa(s)`;
  }).join('\n');

  const atual = pessoas.map((p) =>
    `- ${p.nome}: Seg–Qua até 12h [${(p.carnes_atribuidas || []).join(', ')}] | Qua 13:30–Sex [${(p.carnes_atribuidas_quisa || []).join(', ')}]`).join('\n');

  return `Você monta a escala semanal de embalagem de carnes de um frigorífico. Hoje é ${hoje}.
A semana tem dois turnos: "seg_qua" (Segunda a Quarta até 12h) e "qui_sab" (Quarta 13:30 a Sexta; a troca é feita na quarta após o intervalo de almoço; sábado e domingo são folga). Em cada turno, cada pessoa recebe a(s) carne(s)/peça(s) que vai embalar.

CARNES / POSTOS CADASTRADOS (use exatamente estes nomes):
${linhasCarnes}

PESSOAS (use exatamente estes nomes):
${linhasPessoas}

INCOMPATIBILIDADES (intriga):
${linhasIncomp}

REGRAS OBRIGATÓRIAS (nunca quebre; se for impossível cumprir, deixe a vaga sem ninguém e explique em "avisos"):
1. Sexo: carne "SOMENTE HOMENS" só recebe pessoas de sexo masculino; carne "SOMENTE MULHERES" só recebe pessoas de sexo feminino. Pessoa com sexo NÃO INFORMADO só pode ir para carnes de "homens e mulheres" (avise em "avisos" que falta cadastrar o sexo).
2. Incompatibilidade: duas pessoas incompatíveis NUNCA podem estar na mesma carne no mesmo turno.
3. Posto fixo: pessoa com "FIXO EM" fica SOMENTE nesse posto, nos dois turnos, e ninguém mais é colocado nesse posto.
4. LOTAÇÃO: cada carne deve ter EXATAMENTE o número de pessoas indicado em "LOTAÇÃO DE CADA CARNE" para cada turno. Cada pessoa (não fixa) normalmente recebe 2 peças por turno (pode ser 1 ou 3 só quando a conta não fechar). Pode misturar peças de dianteiro e traseiro na mesma pessoa. O homem da P.A recebe somente P.A.
5. Use somente nomes de pessoas e carnes da lista acima.

REGRAS DESEJÁVEIS (tente cumprir, mas podem ceder quando necessário):
a. Rodízio justo: dê a cada pessoa a carne que ela fez há MAIS tempo (ou nunca fez), para que com o tempo todos passem por todas as carnes. ${diasTrava > 0 ? `Evite repetir alguém numa carne que fez há menos de ${diasTrava} dias.` : ''}
b. Os dois turnos da mesma semana devem ser diferentes para a mesma pessoa sempre que possível.
c. Todas as pessoas (não fixas) devem receber carne em cada turno, e todas as carnes devem ter gente.
d. Como o número de pessoas e de dias nem sempre fecha com o número de carnes, PODE repetir uma pessoa numa carne quando for necessário. Sempre que repetir (ou quebrar qualquer regra desejável), escreva o motivo em "justificativas" citando a pessoa, a carne e por quê (ex.: "Fulano repete Picanha porque é o único homem disponível que não fez Costela...").

REGRAS EXTRAS DO ADMINISTRADOR (valem como desejáveis, a não ser que digam o contrário; nunca anulam as obrigatórias):
${regras.trim() || '(nenhuma)'}

LOTAÇÃO DE CADA CARNE (obrigatória):
${lotacao}

HISTÓRICO DAS ÚLTIMAS 8 SEMANAS (pessoa em carne):
${linhasHist}

ESCALA ATUAL / ANTERIOR (o que está marcado agora no app):
${atual}

RESPOSTA: JSON com "seg_qua" e "qui_sab" (listas de {"pessoa", "carnes"} com TODAS as pessoas, lista vazia se a pessoa não for escalada), "justificativas" (frases curtas em português explicando as escolhas importantes, principalmente repetições) e "avisos" (problemas que o administrador precisa ver, como regra impossível de cumprir ou cadastro incompleto). Escreva tudo em português do Brasil.`;
}

async function chamarGemini(apiKey: string, prompt: string) {
  const modelos = [...new Set([Deno.env.get('GEMINI_MODEL'), 'gemini-pro-latest', 'gemini-3.1-pro-preview', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'].filter(Boolean))] as string[];
  let ultimoErro = '';
  const inicio = Date.now();
  for (const modelo of modelos) {
    const resta = 135000 - (Date.now() - inicio);
    if (resta < 15000) break;
    let res: Response;
    try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(Math.min(resta, 55000)),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.4,
            ...(modelo.includes('2.5') ? { thinkingConfig: { thinkingBudget: 1024 } } : modelo.includes('-3.') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) },
        }),
      },
    );
    } catch (_e) {
      ultimoErro = `tempo esgotado no modelo ${modelo}`;
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      const texto = body?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
      try {
        return { modelo, dados: JSON.parse(texto) };
      } catch {
        throw new Error('A IA devolveu uma resposta que não é JSON válido. Tente gerar de novo.');
      }
    }
    ultimoErro = body?.error?.message || `HTTP ${res.status}`;
    if (res.status === 404 || res.status === 503 || res.status === 500 || (res.status === 400 && /no longer available|not found|thinking/i.test(ultimoErro))) continue; // modelo indisponível/sobrecarregado -> tenta o próximo
    if (res.status === 400 && /api key/i.test(ultimoErro)) throw new Error('A chave do Gemini (GEMINI_API_KEY) é inválida. Gere uma nova em aistudio.google.com e salve de novo nos segredos da função.');
    if (res.status === 429) { if (modelo.includes('pro')) continue; throw new Error('Limite gratuito do Gemini atingido no momento. Espere um pouco e tente de novo.'); }
    throw new Error(`Erro do Gemini: ${ultimoErro}`);
  }
  throw new Error(`O Gemini está sobrecarregado agora (${ultimoErro}). Tente de novo em alguns minutos.`);
}

async function chamarGroq(prompt: string) {
  const key = Deno.env.get('GROQ_API_KEY');
  if (!key) throw new Error('A Groq não está configurada (falta GROQ_API_KEY).');
  const modelo = 'openai/gpt-oss-120b';
  let ultimo = '';
  for (let t = 0; t < 2; t++) {
    let res: Response;
    try {
      res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(70000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: modelo, temperature: 0.4, max_tokens: 8000, reasoning_effort: 'low', response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt + '\n\nResponda somente com o objeto JSON pedido.' }] }),
      });
    } catch (_e) { ultimo = 'tempo esgotado'; continue; }
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      try { return { modelo: 'groq ' + modelo, dados: JSON.parse(body?.choices?.[0]?.message?.content || '') }; }
      catch { ultimo = 'resposta não era JSON'; continue; }
    }
    ultimo = body?.error?.message || `HTTP ${res.status}`;
    if (res.status === 429) throw new Error('Limite da Groq atingido no momento. Espere um pouco e tente de novo.');
  }
  throw new Error(`A Groq não respondeu agora (${ultimo}). Tente de novo em alguns minutos.`);
}

async function chamarIA(ia: string, apiKey: string | undefined, prompt: string) {
  if (ia === 'groq') return chamarGroq(prompt);
  if (ia === 'gemini') {
    if (!apiKey) throw new Error('O Gemini não está configurado (falta GEMINI_API_KEY).');
    return chamarGemini(apiKey, prompt);
  }
  // automático: Gemini primeiro, Groq se falhar
  if (apiKey) {
    try { return await chamarGemini(apiKey, prompt); }
    catch (e) { if (!Deno.env.get('GROQ_API_KEY')) throw e; }
  }
  return chamarGroq(prompt);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  const corpo = await req.json().catch(() => ({}));
  const ia = ['gemini', 'groq'].includes(corpo?.ia) ? corpo.ia : 'auto';
  if (!apiKey && !Deno.env.get('GROQ_API_KEY')) {
    return json({
      error: 'A IA ainda não está configurada: falta o segredo GEMINI_API_KEY na função "gerar-escala" do Supabase (Edge Functions > Secrets).',
      code: 'GEMINI_API_KEY_AUSENTE',
    }, 503);
  }

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // 1) JWT do usuário
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Faça login para usar a IA.' }, 401);
  const { data: u, error: uErr } = await admin.auth.getUser(token);
  if (uErr || !u?.user) return json({ error: 'Sessão inválida ou expirada. Entre de novo.' }, 401);
  // 2) Somente admin
  const { data: prof } = await admin.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
  if (prof?.role !== 'admin') return json({ error: 'Somente administradores podem gerar a escala com IA.' }, 403);

  try {
    const hoje = hojeBelem();
    const desde = new Date(Date.parse(hoje + 'T00:00:00Z') - 120 * 86400000).toISOString().slice(0, 10);
    const [p, c, i, r, h] = await Promise.all([
      admin.from('me_pessoa').select('nome, sexo, fixo_em, observacao, carnes_atribuidas, carnes_atribuidas_quisa').order('nome'),
      admin.from('me_tipo_carne').select('nome, descricao, quem_embala').order('nome'),
      admin.from('me_incompatibilidade').select('pessoa_a, pessoa_b, motivo'),
      admin.from('me_regras_escala').select('texto, dias_trava').order('created_date').limit(1),
      admin.from('me_escala_historico').select('pessoa_nome, carne_nome, turno, data_inicio').gte('data_inicio', desde).order('data_inicio', { ascending: false }).limit(5000),
    ]);
    const erro = p.error || c.error || i.error || r.error || h.error;
    if (erro) throw new Error(`Erro ao ler o banco: ${erro.message}`);
    const pessoas = (p.data || []) as Pessoa[];
    const carnes = (c.data || []) as Carne[];
    if (!pessoas.length) return json({ error: 'Cadastre as pessoas antes de gerar a escala.' }, 400);
    if (!carnes.length) return json({ error: 'Cadastre os tipos de carne antes de gerar a escala.' }, 400);
    const incomp = (i.data || []) as Incomp[];
    const regras = (r.data?.[0]?.texto as string) || '';

    const diasTrava = Number(r.data?.[0]?.dias_trava ?? 20);
    const prompt = montarPrompt(pessoas, carnes, incomp, regras, (h.data || []) as Hist[], hoje, Number.isFinite(diasTrava) ? diasTrava : 20);
    const { modelo, dados } = await chamarIA(ia, apiKey, prompt);

    const avisosServidor: string[] = [];
    const escala = {
      seg_qua: normalizarResposta(dados?.seg_qua, pessoas, carnes, 'seg_qua', avisosServidor),
      qui_sab: normalizarResposta(dados?.qui_sab, pessoas, carnes, 'qui_sab', avisosServidor),
    };
    const violacoes = validar(escala, pessoas, carnes, incomp);
    for (const t of TURNOS) for (const c of carnes) {
      const alvo = lotacaoAlvo(pessoas, c.nome)[t];
      if (!alvo) continue;
      const tem = Object.values(escala[t] || {}).filter((l) => l.some((x) => norm(x) === norm(c.nome))).length;
      if (tem !== alvo) avisosServidor.push(`ATENÇÃO (${LABEL[t]}): ${c.nome} ficou com ${tem} pessoa(s); o normal é ${alvo}.`);
    }

    return json({
      ...escala,
      justificativas: Array.isArray(dados?.justificativas) ? dados.justificativas.map(String) : [],
      avisos: [...violacoes, ...avisosServidor, ...(Array.isArray(dados?.avisos) ? dados.avisos.map(String) : [])],
      violacoes: violacoes.filter((v) => v.startsWith('VIOLAÇÃO')).length,
      modelo,
    });
  } catch (e) {
    return json({ error: (e as Error).message || 'Erro ao gerar a escala.' }, 500);
  }
});
