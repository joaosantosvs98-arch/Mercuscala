// Sugestão do próximo bloco por regra simples (sem IA): para cada corte,
// escolhe quem não fez aquele corte dentro da trava de repetição,
// respeitando incompatibilidades (pares que não ficam no mesmo bloco),
// posto fixo e peças só de homens/mulheres. Determinístico: mesmo
// histórico, mesma sugestão. Nada é salvo — vira rascunho editável.

const norm = (s) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

export function grupoCarne(carne) {
  const desc = norm(carne?.descricao);
  if (desc.includes('traseiro')) return 'traseiro';
  if (desc.includes('dianteiro')) return 'dianteiro';
  return 'outros';
}

function diasEntre(isoA, isoB) {
  const [ya, ma, da] = isoA.split('-').map(Number);
  const [yb, mb, db] = isoB.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

// Última data em que cada pessoa fez cada corte, pelo histórico salvo.
function ultimasDatas(historico) {
  const mapa = new Map(); // "pessoa|carne" -> data_inicio mais recente
  for (const h of historico || []) {
    if (!h.pessoa_nome || !h.carne_nome || !h.data_inicio) continue;
    const chave = `${h.pessoa_nome}|${h.carne_nome}`;
    if (!mapa.has(chave) || h.data_inicio > mapa.get(chave)) mapa.set(chave, h.data_inicio);
  }
  return mapa;
}

export function sugerirProximoBloco({
  pessoas = [],
  carnes = [],
  historico = [],
  incompatibilidades = [],
  diasTrava = 20,
  inicioBloco1,
  inicioBloco2,
  quantidades = {}, // nome do corte -> 1, 2 ou 3 pessoas (padrão 1)
}) {
  const qtdDoCorte = (carne) => {
    const q = Number(carne.qtd_pessoas ?? quantidades[carne.nome] ?? 1);
    return [1, 2, 3].includes(q) ? q : 1;
  };
  // Rony e Gustavo ficam fixos no Reprocesso (pedido de João, 2026-12-30),
  // mesmo se o cadastro ainda não estiver marcado com fixo_em.
  const corteReprocesso = carnes.find((c) => norm(c.nome).includes('reprocesso'));
  const fixoEfetivo = (p) =>
    p.fixo_em ||
    (corteReprocesso && ['rony', 'gustavo'].includes(norm(p.nome)) ? corteReprocesso.nome : null);
  const ultimas = ultimasDatas(historico);
  const pares = (incompatibilidades || []).map((i) => [i.pessoa_a, i.pessoa_b].filter(Boolean));
  const incompativelCom = (nome, nomesNoBloco) =>
    pares.some(
      ([a, b]) =>
        (a === nome && nomesNoBloco.has(b)) || (b === nome && nomesNoBloco.has(a)),
    );

  const rascunho = { seg_qua: {}, qui_sab: {} };
  const semSugestao = []; // { carne, bloco, motivo }
  const carga = {}; // nome -> quantos cortes já pegou na sugestão (os dois blocos)
  pessoas.forEach((p) => { carga[p.nome] = 0; });

  const blocos = [
    { turno: 'seg_qua', inicio: inicioBloco1, rotulo: 'bloco 1' },
    { turno: 'qui_sab', inicio: inicioBloco2, rotulo: 'bloco 2' },
  ];

  for (const { turno, inicio, rotulo } of blocos) {
    const nomesNoBloco = new Set();
    const gruposPorPessoa = {}; // nome -> Set de grupos já pegos neste bloco
    const atribuir = (pessoa, carne) => {
      (rascunho[turno][pessoa.nome] = rascunho[turno][pessoa.nome] || []).push(carne.nome);
      nomesNoBloco.add(pessoa.nome);
      (gruposPorPessoa[pessoa.nome] = gruposPorPessoa[pessoa.nome] || new Set()).add(grupoCarne(carne));
      carga[pessoa.nome] += 1;
    };

    // 1) Postos fixos primeiro: quem é fixo num corte fica nele.
    // Fixos contam nas vagas do corte (se forem mais que a quantidade, ficam todos).
    const vagasPreenchidas = {}; // nome do corte -> quantas pessoas já entraram
    for (const p of pessoas) {
      const fixo = fixoEfetivo(p);
      if (!fixo) continue;
      const carne = carnes.find((c) => c.nome === fixo);
      if (!carne) continue;
      atribuir(p, carne);
      vagasPreenchidas[carne.nome] = (vagasPreenchidas[carne.nome] || 0) + 1;
    }

    // Motivo de uma pessoa não poder pegar um corte neste bloco (null = pode).
    const motivoBloqueio = (p, carne) => {
      if ((rascunho[turno][p.nome] || []).includes(carne.nome)) return 'já está neste corte';
      const fixo = fixoEfetivo(p);
      if (fixo && fixo !== carne.nome) return 'posto fixo em outro corte';
      const quem = carne.quem_embala;
      if (quem === 'homens' && p.sexo === 'F') return 'peça só de homens';
      if (quem === 'mulheres' && p.sexo === 'M') return 'peça só de mulheres';
      const grupos = gruposPorPessoa[p.nome];
      if (grupos) {
        const g = grupoCarne(carne);
        // Mesma regra da tela: um corte por grupo no bloco; "Outros" é exclusivo.
        if (g === 'outros' || grupos.has('outros') || grupos.has(g)) return 'já pegou corte neste bloco';
      }
      const ultima = ultimas.get(`${p.nome}|${carne.nome}`);
      if (ultima && inicio && diasEntre(ultima, inicio) < diasTrava) return `trava de ${diasTrava} dias`;
      // Repetir no bloco 2 o corte sugerido no bloco 1 também cai na trava.
      if (turno === 'qui_sab' && (rascunho.seg_qua[p.nome] || []).includes(carne.nome)) {
        return `trava de ${diasTrava} dias`;
      }
      if (incompativelCom(p.nome, nomesNoBloco)) return 'incompatibilidade com quem já está no bloco';
      return null;
    };

    const elegiveis = (carne) => pessoas.filter((p) => !motivoBloqueio(p, carne));

    // 2) Cortes mais restritos primeiro (menos elegíveis), desempate pelo nome.
    const restantes = carnes
      .filter((c) => (vagasPreenchidas[c.nome] || 0) < qtdDoCorte(c))
      .map((c) => ({ carne: c, qtd: elegiveis(c).length }))
      .sort((a, b) => a.qtd - b.qtd || a.carne.nome.localeCompare(b.carne.nome, 'pt-BR'));

    for (const { carne } of restantes) {
      const vagas = qtdDoCorte(carne) - (vagasPreenchidas[carne.nome] || 0);
      let preenchidas = 0;
      for (let vaga = 0; vaga < vagas; vaga++) {
      const candidatos = elegiveis(carne).sort((a, b) => {
        const ua = ultimas.get(`${a.nome}|${carne.nome}`);
        const ub = ultimas.get(`${b.nome}|${carne.nome}`);
        // Quem nunca fez vem primeiro; depois quem fez há mais tempo.
        if (!ua && ub) return -1;
        if (ua && !ub) return 1;
        if (ua && ub && ua !== ub) return ua < ub ? -1 : 1;
        // Distribui: quem já pegou menos cortes na sugestão vem primeiro.
        if (carga[a.nome] !== carga[b.nome]) return carga[a.nome] - carga[b.nome];
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
      if (candidatos.length === 0) break;
      atribuir(candidatos[0], carne);
      preenchidas += 1;
      }
      if (preenchidas < vagas) {
        // Motivo predominante entre quem não pôde entrar, para avisar na tela.
        const motivos = pessoas.map((p) => motivoBloqueio(p, carne)).filter(Boolean);
        const conta = {};
        motivos.forEach((m) => { conta[m] = (conta[m] || 0) + 1; });
        const motivo = Object.entries(conta).sort((a, b) => b[1] - a[1])[0]?.[0] || 'sem pessoa elegível';
        semSugestao.push({ carne: carne.nome, bloco: rotulo, motivo, vagasFaltando: vagas - preenchidas });
      }
    }
  }

  return { rascunho, semSugestao };
}

// Relatório por pessoa: quantas vezes cada pessoa pegou cada corte no mês
// (AAAA-MM) pelo data_inicio do histórico salvo. Histórico antigo conta igual.
export function contarPorPessoaMes(historico = [], mes) {
  const porPessoa = new Map();
  for (const h of historico || []) {
    if (!h.pessoa_nome || !h.carne_nome || !h.data_inicio) continue;
    if (mes && !h.data_inicio.startsWith(mes)) continue;
    if (!porPessoa.has(h.pessoa_nome)) porPessoa.set(h.pessoa_nome, { nome: h.pessoa_nome, total: 0, cortes: {} });
    const p = porPessoa.get(h.pessoa_nome);
    p.total += 1;
    p.cortes[h.carne_nome] = (p.cortes[h.carne_nome] || 0) + 1;
  }
  return [...porPessoa.values()]
    .map((p) => ({
      ...p,
      cortes: Object.entries(p.cortes)
        .map(([carne, qtd]) => ({ carne, qtd }))
        .sort((a, b) => b.qtd - a.qtd || a.carne.localeCompare(b.carne, 'pt-BR')),
    }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
}
