// NOTE (assembly): the head of this file (imports, constants, component signature, state,
// history-loading effect and the merged `pessoas` list — everything above the body of
// `executarToggle`) was NOT in the saved captures. It is RECONSTRUCTED from the assembly
// manifest's description and from what the rest of the file uses. Verify against the Base44 editor.
import { useState, useEffect } from 'react';
import { base44 } from '@/api/supabaseClient';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { AlertTriangle, Check, Copy, Info, FileDown, ListChecks, Printer, Save, Sparkles, Trash2, X } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { AVISO_TROCA, INICIO_RODIZIO, blocosAPartir, hojeISO, inicioBlocoAtual } from '@/lib/blocos';
import { sugerirProximoBloco } from '@/lib/sugestao';
import { carregarQtdPessoas } from '@/lib/qtdPessoas';

const DIAS_TRAVA_PADRAO = 20;

export default function AtribuirCarnes({ pessoas: pessoasInit, carnes, onRefresh }) {
  const [pendingMap, setPendingMap] = useState({});
  const [historico, setHistorico] = useState([]);
  const [confirmacao, setConfirmacao] = useState(null);
  const [limpando, setLimpando] = useState(false);
  const [confirmLimpar, setConfirmLimpar] = useState(false);
  const [dataInicio, setDataInicio] = useState(() => inicioBlocoAtual(hojeISO()));
  const [dataFim, setDataFim] = useState(() => blocosAPartir(inicioBlocoAtual(hojeISO())).fim2);
  const [salvando, setSalvando] = useState(false);
  const [orientacao, setOrientacao] = useState('landscape');
  // Tema festivo na folha impressa/PDF: Natal em dezembro, Ano Novo
  // a partir do dia 26, e normal fora da época. Trocável no botão.
  const [temaFolha, setTemaFolha] = useState(() => {
    const agora = new Date();
    if (agora.getMonth() === 11) return agora.getDate() >= 26 ? 'ano-novo' : 'natal';
    if (agora.getMonth() === 0 && agora.getDate() <= 2) return 'ano-novo';
    return 'normal';
  });
  const temaNatal = temaFolha === 'natal';
  const temaAnoNovo = temaFolha === 'ano-novo';
  const [notas, setNotas] = useState('');
  // Rascunho gerado pela IA: { seg_qua: {nome: [carnes]}, qui_sab: {...} }. Fica só na tela até "Aplicar".
  const [rascunho, setRascunho] = useState(null);
  const [rascunhoOrigem, setRascunhoOrigem] = useState(null); // 'ia' | 'copia' | 'sugestao'
  const [semSugestao, setSemSugestao] = useState([]); // cortes sem pessoa elegível na sugestão
  const [incompatibilidades, setIncompatibilidades] = useState([]);
  const [qtdPessoas, setQtdPessoas] = useState({});
  const [iaInfo, setIaInfo] = useState(null); // { justificativas, avisos, violacoes, modelo }
  const [gerando, setGerando] = useState(false);
  const [ia, setIa] = useState(() => { try { return localStorage.getItem('mercuescala_ia') || 'auto'; } catch { return 'auto'; } });
  const escolherIa = (v) => { setIa(v); try { localStorage.setItem('mercuescala_ia', v); } catch { /* */ } };
  const [aplicando, setAplicando] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  // Blocos de 3 dias úteis a partir da data de início escolhida
  const blocos = blocosAPartir(dataInicio || inicioBlocoAtual(hojeISO()));
  const TURNOS = [
    { key: 'carnes_atribuidas', label: blocos.label1 },
    { key: 'carnes_atribuidas_quisa', label: blocos.label2 },
  ];
  const trocarDataInicio = (valor) => {
    setDataInicio(valor);
    if (valor) setDataFim(blocosAPartir(valor).fim2);
  };

  const [DIAS_BLOQUEIO, setDiasBloqueio] = useState(DIAS_TRAVA_PADRAO);
  useEffect(() => {
    base44.entities.EscalaHistorico.list('-data_inicio').then(setHistorico);
    base44.entities.Incompatibilidade.list('created_date').then(setIncompatibilidades).catch(() => {});
    carregarQtdPessoas().then(setQtdPessoas);
    base44.entities.RegrasEscala.list('created_date', 1)
      .then((r) => { const d = Number(r?.[0]?.dias_trava); if (Number.isFinite(d) && d >= 0) setDiasBloqueio(d); })
      .catch(() => {});
  }, []);

  // Aplica as mudanças otimistas pendentes sobre a lista recebida do pai
  const pessoasSalvas = pessoasInit.map((p) => (pendingMap[p.id] ? { ...p, ...pendingMap[p.id] } : p));
  // Com rascunho da IA ativo, os toggles mostram (e editam) o rascunho, sem gravar no banco
  const pessoas = rascunho
    ? pessoasSalvas.map((p) => ({
        ...p,
        carnes_atribuidas: rascunho.seg_qua[p.nome] || [],
        carnes_atribuidas_quisa: rascunho.qui_sab[p.nome] || [],
      }))
    : pessoasSalvas;
  const CAMPO_TURNO = { carnes_atribuidas: 'seg_qua', carnes_atribuidas_quisa: 'qui_sab' };

  const gerarComIA = async () => {
    setGerando(true);
    try {
      const r = await base44.functions.gerarEscalaIA(ia);
      setRascunho({ seg_qua: r.seg_qua || {}, qui_sab: r.qui_sab || {} });
      setRascunhoOrigem('ia');
      setIaInfo({
        justificativas: r.justificativas || [],
        avisos: r.avisos || [],
        violacoes: r.violacoes || 0,
        modelo: r.modelo,
      });
      toast.success('Rascunho gerado! Revise, ajuste e clique em "Aplicar rascunho".');
    } catch (err) {
      toast.error(err.message || 'Erro ao gerar a escala com IA.');
    }
    setGerando(false);
  };
  const descartarRascunho = () => {
    setRascunho(null);
    setRascunhoOrigem(null);
    setIaInfo(null);
    setSemSugestao([]);
  };
  // Sugestão do próximo bloco por regra simples (sem IA): monta os dois
  // blocos como rascunho editável; nada é salvo até "Aplicar rascunho".
  const sugerirBloco = () => {
    const { rascunho: draft, semSugestao: sem } = sugerirProximoBloco({
      pessoas: pessoasInit,
      carnes,
      historico,
      incompatibilidades,
      diasTrava: DIAS_BLOQUEIO,
      inicioBloco1: blocos.ini1,
      inicioBloco2: blocos.ini2,
      quantidades: qtdPessoas,
    });
    const total = Object.values(draft.seg_qua).flat().length + Object.values(draft.qui_sab).flat().length;
    if (total === 0) {
      toast.error('Não consegui sugerir nenhum corte (trava/incompatibilidade). Monte na mão abaixo.');
      return;
    }
    setRascunho(draft);
    setRascunhoOrigem('sugestao');
    setIaInfo(null);
    setSemSugestao(sem);
    toast.success('Sugestão montada! Revise, troque quem quiser e clique em "Aplicar rascunho".');
  };
  const aplicarRascunho = async () => {
    setAplicando(true);
    try {
      for (const p of pessoasInit) {
        const seg = rascunho.seg_qua[p.nome] || [];
        const qui = rascunho.qui_sab[p.nome] || [];
        const igual = (x, y) => (x || []).length === y.length && y.every((c) => (x || []).includes(c));
        if (igual(p.carnes_atribuidas, seg) && igual(p.carnes_atribuidas_quisa, qui)) continue;
        await base44.entities.Pessoa.update(p.id, { carnes_atribuidas: seg, carnes_atribuidas_quisa: qui });
      }
      await onRefresh();
      setRascunho(null);
      setRascunhoOrigem(null);
      setSemSugestao([]);
      toast.success('Rascunho aplicado! Agora informe as datas e clique em "Salvar histórico".');
    } catch {
      toast.error('Erro ao aplicar o rascunho. Verifique se você tem permissão de admin.');
      onRefresh();
    }
    setAplicando(false);
  };

  // ---- Copiar escala anterior ----
  // Última semana salva no histórico = data_inicio do 1º bloco (segunda) com registros.
  // Ignora datas soltas com poucos registros (salvamento parcial) ao escolher a semana.
  const somaDiasISO = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
  };
  const fmtData = (iso) => {
    const [, m, d] = iso.split('-');
    return `${d}/${m}`;
  };
  const contagemSeg = {};
  historico.forEach((h) => {
    if (h.turno === 'seg_qua' && h.data_inicio) contagemSeg[h.data_inicio] = (contagemSeg[h.data_inicio] || 0) + 1;
  });
  const datasSeg = Object.keys(contagemSeg).sort();
  const ultimaSemana = [...datasSeg].reverse().find((d) => contagemSeg[d] >= 10) || datasSeg.at(-1) || null;
  const copiarEscalaAnterior = () => {
    if (!ultimaSemana) {
      toast.error('Nenhuma escala salva no histórico para copiar.');
      return;
    }
    const nomesPessoas = new Set(pessoasInit.map((p) => p.nome));
    const nomesCarnes = new Set(carnes.map((c) => c.nome));
    const draft = { seg_qua: {}, qui_sab: {} };
    historico.forEach((h) => {
      if (!nomesPessoas.has(h.pessoa_nome) || !nomesCarnes.has(h.carne_nome)) return;
      const noSeg = h.turno === 'seg_qua' && h.data_inicio === ultimaSemana;
      // 2º bloco: no rodízio novo começa no 4º dia útil; registros antigos
      // (antes de 21/12/2026) começavam na quarta/quinta da mesma semana.
      const ini2Esperado = ultimaSemana >= INICIO_RODIZIO ? blocosAPartir(ultimaSemana).ini2 : null;
      const noQui = ini2Esperado
        ? h.turno === 'qui_sab' && h.data_inicio === ini2Esperado
        : h.turno === 'qui_sab' && h.data_inicio > ultimaSemana && h.data_inicio <= somaDiasISO(ultimaSemana, 4);
      if (!noSeg && !noQui) return;
      const turno = noSeg ? 'seg_qua' : 'qui_sab';
      const lista = draft[turno][h.pessoa_nome] || (draft[turno][h.pessoa_nome] = []);
      if (!lista.includes(h.carne_nome)) lista.push(h.carne_nome);
    });
    const total = Object.values(draft.seg_qua).flat().length + Object.values(draft.qui_sab).flat().length;
    if (total === 0) {
      toast.error('A última semana salva está vazia.');
      return;
    }
    setRascunho(draft);
    setRascunhoOrigem('copia');
    setIaInfo(null);
    toast.success(`Escala de ${fmtData(ultimaSemana)} copiada! Ajuste e clique em "Aplicar rascunho".`);
  };

  const executarToggle = (pessoa, carneNome, campo) => {
    // ---- captured from here ----
    const pessoaAtual = pessoas.find((p) => p.id === pessoa.id) || pessoa;
    const atual = pessoaAtual[campo] || [];
    const novas = atual.includes(carneNome) ? atual.filter((c) => c !== carneNome) : [...atual, carneNome];
    if (rascunho) {
      // Edita só o rascunho (nada é salvo no banco)
      const turno = CAMPO_TURNO[campo];
      setRascunho((prev) => ({ ...prev, [turno]: { ...prev[turno], [pessoaAtual.nome]: novas } }));
      setConfirmacao(null);
      return;
    }
    // Atualização otimista imediata
    setPendingMap((prev) => ({ ...prev, [pessoa.id]: { ...(prev[pessoa.id] || {}), [campo]: novas } }));
    setConfirmacao(null);
    // Salva na API e depois limpa o pending (pessoasInit será atualizado pelo onRefresh)
    base44.entities.Pessoa.update(pessoa.id, { [campo]: novas })
      .then(() => {
        onRefresh();
        setPendingMap((prev) => {
          const next = { ...prev };
          delete next[pessoa.id];
          return next;
        });
      })
      .catch(() => {
        // Reverte a mudança otimista em caso de falha
        setPendingMap((prev) => {
          const next = { ...prev };
          delete next[pessoa.id];
          return next;
        });
        toast.error('Erro ao salvar atribuição. Verifique se você tem permissão de admin.');
      });
  };
  const toggle = (pessoa, carneNome, campo) => {
    const pessoaAtual = pessoas.find((p) => p.id === pessoa.id) || pessoa;
    const atual = pessoaAtual[campo] || [];
    const jaAtribuido = atual.includes(carneNome);
    if (!jaAtribuido) {
      const dias = diasDesdeUltimaAtribuicao(pessoa.nome, carneNome);
      if (dias !== null && dias < DIAS_BLOQUEIO) {
        setConfirmacao({ pessoa, carneNome, campo, diasAtras: dias });
        return;
      }
    }
    executarToggle(pessoa, carneNome, campo);
  };
  const limparAtribuicoes = async () => {
    if (rascunho) {
      setRascunho({ seg_qua: {}, qui_sab: {} });
      setConfirmLimpar(false);
      toast.success('Rascunho limpo (nada foi salvo).');
      return;
    }
    setLimpando(true);
    for (const p of pessoasInit) {
      await base44.entities.Pessoa.update(p.id, { carnes_atribuidas: [], carnes_atribuidas_quisa: [] });
    }
    setPendingMap({});
    setConfirmLimpar(false);
    setLimpando(false);
    toast.success('Atribuições limpas!');
    onRefresh();
  };
  const diasDesdeUltimaAtribuicao = (pessoaNome, carneNome) => {
    const relevantes = historico.filter((h) => h.pessoa_nome === pessoaNome && h.carne_nome === carneNome);
    if (relevantes.length === 0) return null;
    // Pega a data mais recente como string YYYY-MM-DD e compara sem fuso
    const datas = relevantes.map((h) => h.data_inicio).filter(Boolean);
    if (datas.length === 0) return null;
    const maisRecente = datas.sort().at(-1); // string YYYY-MM-DD, ordena lexicograficamente
    const [y, m, d] = maisRecente.split('-').map(Number);
    const dataRef = new Date(y, m - 1, d); // local, sem UTC
    const hoje = new Date();
    const hojeLocal = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    return Math.floor((hojeLocal - dataRef) / (1000 * 60 * 60 * 24));
  };
  const salvarHistorico = async () => {
    if (rascunho) {
      toast.error('Aplique ou descarte o rascunho antes de salvar o histórico.');
      return;
    }
    if (!dataInicio) {
      toast.error('Informe a data de início antes de salvar.');
      return;
    }
    setSalvando(true);
    // Cada bloco guarda as próprias datas: bloco 1 = 3 dias úteis a partir
    // do início, bloco 2 = os 3 dias úteis seguintes (chaves internas
    // seg_qua/qui_sab mantidas para o histórico antigo continuar legível).
    const segIni = blocos.ini1;
    const segFim = blocos.fim1;
    const quiIni = blocos.ini2;
    const quiFim = blocos.fim2;
    const registros = [];
    pessoas.forEach((p) => {
      (p.carnes_atribuidas || []).forEach((c) =>
        registros.push({ pessoa_nome: p.nome, carne_nome: c, turno: 'seg_qua', data_inicio: segIni, data_fim: segFim }),
      );
      (p.carnes_atribuidas_quisa || []).forEach((c) =>
        registros.push({ pessoa_nome: p.nome, carne_nome: c, turno: 'qui_sab', data_inicio: quiIni, data_fim: quiFim }),
      );
    });
    if (registros.length === 0) {
      toast.error('Nenhuma atribuição para salvar.');
      setSalvando(false);
      return;
    }
    try {
      // Salvar de novo a mesma semana substitui o que já estava salvo (evita duplicar)
      const daSemana = (h) =>
        (h.turno === 'seg_qua' && h.data_inicio === segIni) || (h.turno === 'qui_sab' && h.data_inicio === quiIni) ||
        (h.data_inicio === dataInicio);
      const antigos = historico.filter((h) => h.id && daSemana(h));
      await base44.entities.EscalaHistorico.bulkCreate(registros);
      for (const h of antigos) await base44.entities.EscalaHistorico.delete(h.id);
      toast.success(antigos.length ? `Blocos atualizados: ${registros.length} atribuições.` : `${registros.length} atribuições salvas no histórico!`);
      base44.entities.EscalaHistorico.list('-data_inicio').then(setHistorico).catch(() => setHistorico((prev) => [...registros, ...prev.filter((h) => !antigos.includes(h))]));
    } catch (err) {
      toast.error('Erro ao salvar histórico. Verifique se você tem permissão de admin.');
    }
    setSalvando(false);
  };
  const montarFolha = () => {
    const fmt = (d) => {
      if (!d) return '';
      const [y, m, day] = d.split('-');
      return `${day}/${m}/${y}`;
    };
    const periodoLabel = `Período: ${fmt(blocos.ini1)} a ${fmt(blocos.fim2)}`;
    const agora = new Date();
    const emissao = agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const ordem = ['Traseiro', 'Dianteiro', 'Outros'];
    const grupos = {};
    carnes.forEach((c) => {
      const g = (c.descricao || '').trim() || 'Outros';
      (grupos[g] = grupos[g] || []).push(c);
    });
    const nomesGrupos = [...ordem.filter((g) => grupos[g]), ...Object.keys(grupos).filter((g) => !ordem.includes(g))];
    const setSeg = new Set(), setQui = new Set(); let linha = 0;
    const nomes = (list) => (list.length ? list.map((p) => esc(p.nome).toUpperCase()).join(' / ') : '<span class="vazio">—</span>');
    const corpo = nomesGrupos
      .map((g) => {
        const linhas = grupos[g]
          .map((carne) => {
            const seg = pessoas.filter((p) => (p.carnes_atribuidas || []).includes(carne.nome));
            const qui = pessoas.filter((p) => (p.carnes_atribuidas_quisa || []).includes(carne.nome));
            seg.forEach((p) => setSeg.add(p.nome)); qui.forEach((p) => setQui.add(p.nome)); linha++;
            return `<tr class="${linha % 2 ? '' : 'zebra'}"><td class="peca">${esc(carne.nome).toUpperCase()}</td><td>${nomes(seg)}</td><td class="qtd">${seg.length}</td><td>${nomes(qui)}</td><td class="qtd">${qui.length}</td></tr>`;
          })
          .join('');
        return `<tr class="grupo"><td colspan="5">${esc(g).toUpperCase()}</td></tr>${linhas}`;
      })
      .join('');
    const totSeg = setSeg.size, totQui = setQui.size;
    const isLandscape = orientacao === 'landscape';
    const pageW = isLandscape ? 297 : 210;
    const pageH = isLandscape ? 210 : 297;
    const logo = 'https://mercuescala.vercel.app/logo.png';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Escala Semanal de Produção</title>
<style>
@page{size:${orientacao};margin:8mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Arial,Helvetica,sans-serif;color:#000}
#pg{width:${pageW - 16}mm;display:flex;flex-direction:column;font-size:14px}
.cab{display:flex;align-items:center;border:1.5px solid #000;padding:.35em .6em;margin-bottom:.4em}
.cab img{height:3.2em;width:auto;margin-right:.8em}
.cab .tit{flex:1;text-align:center}
.cab h2{margin:0;font-size:1.45em;letter-spacing:.04em;text-transform:uppercase}
.cab .per{font-size:.95em;font-weight:700;margin-top:.15em}
.cab .emi{font-size:.7em;text-align:right;line-height:1.4;white-space:nowrap}
table{width:100%;border-collapse:collapse;border:1.5px solid #000}
th{padding:.3em .45em;background:#000;color:#fff;font-size:.8em;text-transform:uppercase;letter-spacing:.05em;text-align:left;border:1px solid #000}
th.qtd{text-align:center}
td{padding:.18em .45em;border:1px solid #999;vertical-align:middle;line-height:1.35;font-size:.92em}
td.peca{width:1%;white-space:nowrap;font-weight:700}
td.qtd{width:1%;text-align:center;font-weight:700;white-space:nowrap}
tr.zebra td{background:#f2f2f2}
tr.grupo td{background:#d9d9d9;font-weight:700;font-size:.8em;letter-spacing:.12em;border:1px solid #000;padding:.15em .45em}
tr.total td{background:#000;color:#fff;font-weight:700;font-size:.85em;border:1px solid #000}
.vazio{color:#999}
.barra{position:fixed;top:0;left:0;right:0;display:flex;gap:10px;justify-content:center;padding:10px;background:#fff;border-bottom:1px solid #ccc;z-index:9}
.barra button{font-size:17px;font-weight:700;padding:12px 22px;border-radius:10px;border:0;background:#111;color:#fff}
.barra button.sec{background:#e5e5e5;color:#111}
@media screen{body{padding-top:70px}}
@media print{.barra{display:none!important}body{padding-top:0}}
.notas{margin-top:.5em;padding:.3em .5em;border:1px solid #999;font-size:.75em;white-space:pre-wrap}
.ass{display:flex;gap:3em;margin-top:auto;padding-top:2.2em}
.rodape{margin-top:auto;padding-top:.35em;break-inside:avoid;border-top:1.5px solid #000;text-align:center;font-size:.85em;font-weight:700}
${temaAnoNovo ? `
.cab{border:2px solid #1e3a8a;background:linear-gradient(180deg,#eff6ff,#fff 55%);border-radius:.5em}
.cab h2{color:#1e3a8a}
.cab .per{color:#b45309}
.feliz-natal{font-size:1em;font-weight:800;color:#b45309;letter-spacing:.06em;margin-top:.1em}
.guirlanda{display:flex;justify-content:space-between;padding:0 .4em;margin-bottom:.25em}
.guirlanda i{width:.55em;height:.55em;border-radius:50%;display:block}
th{background:#1e3a8a;border-color:#1e3a8a}
tr.grupo td{background:#fef3c7;border-color:#b45309;color:#92400e}
tr.zebra td{background:#eff6ff}
tr.total td{background:#b45309;border-color:#b45309}
.rodape{border-top:2px solid #1e3a8a}
` : ''}
${temaNatal ? `
.cab{border:2px solid #14532d;background:linear-gradient(180deg,#fef2f2,#fff 55%);border-radius:.5em}
.cab h2{color:#991b1b}
.cab .per{color:#14532d}
.feliz-natal{font-size:1em;font-weight:800;color:#14532d;letter-spacing:.06em;margin-top:.1em}
.guirlanda{display:flex;justify-content:space-between;padding:0 .4em;margin-bottom:.25em}
.guirlanda i{width:.55em;height:.55em;border-radius:50%;display:block}
th{background:#14532d;border-color:#14532d}
tr.grupo td{background:#fee2e2;border-color:#991b1b;color:#991b1b}
tr.zebra td{background:#f0fdf4}
tr.total td{background:#991b1b;border-color:#991b1b}
.rodape{border-top:2px solid #14532d}
` : ''}
</style>
</head><body><div class="barra"><button onclick="window.print()">Imprimir</button><button class="sec" onclick="window.close()">Fechar</button></div><div id="pg">
${temaFolha !== 'normal' ? `<div class="guirlanda">${Array.from({length:24},(_,i)=>`<i style="background:${(temaAnoNovo ? ['#d97706','#1d4ed8','#eab308'] : ['#c81e1e','#15803d','#d97706'])[i%3]}"></i>`).join('')}</div>` : ''}
<div class="cab"><img src="${logo}" alt="" onerror="this.style.display='none'"><div class="tit"><h2>Escala Semanal de Produção</h2>${periodoLabel ? `<div class="per">${periodoLabel}</div>` : ''}${temaNatal ? '<div class="feliz-natal">🎄 Feliz Natal! 🎅</div>' : temaAnoNovo ? '<div class="feliz-natal">🎆 Feliz Ano Novo! ✨</div>' : ''}</div><div class="emi">Emitido em<br>${emissao}</div></div>
<table id="tb"><thead><tr><th>Peça</th><th>${blocos.label1}</th><th class="qtd">Qtd</th><th>${blocos.label2}</th><th class="qtd">Qtd</th></tr></thead><tbody>${corpo}<tr class="total"><td>TOTAL</td><td></td><td class="qtd">${totSeg}</td><td></td><td class="qtd">${totQui}</td></tr></tbody></table>
${notas.trim() ? `<div class="notas"><b>Observações:</b> ${esc(notas.trim())}</div>` : ''}
<div class="rodape"><span style="color:#c81e1e">${AVISO_TROCA}</span><br>Esta escala está sujeita a alterações em decorrência da ausência de colaboradores.${temaNatal ? '<br><span style="color:#14532d">🎄 Feliz Natal e boas festas a toda a equipe! 🎁</span>' : temaAnoNovo ? '<br><span style="color:#1e3a8a">🎆 Feliz Ano Novo! Que 2027 traga saúde e boas conquistas a toda a equipe! ✨</span>' : ''}</div>
</div>
<script>
function ajustar() {
var mm = 96 / 25.4;
var H = (${pageH} - 16 - 10) * mm;
var pg = document.getElementById('pg');
var tb = document.getElementById('tb');
var W = pg.clientWidth;
function cabe(s) { pg.style.fontSize = s + 'px'; pg.style.height = 'auto'; return pg.scrollHeight <= H && tb.offsetWidth <= W + 1; }
var lo = 5, hi = 60;
for (var i = 0; i < 18; i++) { var m = (lo + hi) / 2; if (cabe(m)) lo = m; else hi = m; }
cabe(lo);
pg.style.height = H + 'px';
var resto = H - pg.scrollHeight;
if (resto > 0) { tb.style.height = (tb.offsetHeight + resto * 0.85) + 'px'; }
var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (!ios) setTimeout(function(){ window.print(); }, 400);
}
var feito = false;
function iniciar(){ if (feito) return; feito = true; ajustar(); }
window.onload = iniciar;
if (document.readyState === 'complete') setTimeout(iniciar, 50);
setTimeout(iniciar, 1500);
<\/script></body></html>`;
    return { html, pageW, pageH, periodoLabel };
  };
  const imprimir = () => {
    const { html } = montarFolha();
    const iosDev = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (iosDev) {
      // No iPhone (app na tela inicial) a janela interna não imprime: abre a escala no Safari.
      const dados = encodeURIComponent(btoa(unescape(encodeURIComponent(html))));
      window.open(`https://mercuescala-victor-santos4.vercel.app/imprimir.html#${dados}`, '_blank');
      return;
    }
    const w = window.open('', '_blank');
    w.document.write(html);
    w.document.close();
  };
  const [pdfPronto, setPdfPronto] = useState(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const enviarPdf = async () => {
    try {
      if (pdfPronto) {
        await navigator.share({ title: 'Escala Semanal de Produção', files: [pdfPronto] });
        setPdfPronto(null);
        return;
      }
      setGerandoPdf(true);
      const { html, pageW, pageH } = montarFolha();
      const corpo = html.split('<div id="pg">')[1].split('<script>')[0];
      const estilo = html.split('<style>')[1].split('</style>')[0];
      const palco = document.createElement('div');
      palco.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff';
      palco.innerHTML = `<style>${estilo}</style><div id="pg">${corpo}`;
      document.body.appendChild(palco);
      const img = palco.querySelector('.cab img');
      if (img) await Promise.race([new Promise((r) => { img.onload = r; img.onerror = r; }), new Promise((r) => setTimeout(r, 3000))]);
      const mm = 96 / 25.4;
      const pg = palco.querySelector('#pg');
      const tb = palco.querySelector('#tb');
      const H = (pageH - 16 - 10) * mm;
      const W = pg.clientWidth;
      const cabe = (sz) => { pg.style.fontSize = sz + 'px'; pg.style.height = 'auto'; return pg.scrollHeight <= H && tb.offsetWidth <= W + 1; };
      let lo = 5, hi = 60;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (cabe(m)) lo = m; else hi = m; }
      cabe(lo); pg.style.height = H + 'px';
      const resto = H - pg.scrollHeight;
      if (resto > 0) tb.style.height = (tb.offsetHeight + resto * 0.85) + 'px';
      const carregar = (src) => new Promise((ok, erro) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = erro; document.head.appendChild(el); });
      if (!window.html2canvas) await carregar('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      if (!window.jspdf) await carregar('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      const canvas = await window.html2canvas(pg, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      palco.remove();
      const pdf = new window.jspdf.jsPDF({ orientation: orientacao, unit: 'mm', format: 'a4' });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 8, 8, pageW - 16, pageH - 16);
      const nome = `escala_${dataInicio || 'atual'}.pdf`;
      const arquivo = new File([pdf.output('blob')], nome, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
        try { await navigator.share({ title: 'Escala Semanal de Produção', files: [arquivo] }); }
        catch (e) {
          if (e?.name === 'AbortError') return;
          setPdfPronto(arquivo);
          toast.success('PDF pronto! Toque de novo em Enviar PDF.');
        }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(arquivo); a.download = nome; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast.success('PDF baixado! Anexe no WhatsApp.');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error('Não consegui gerar o PDF: ' + e.message);
    } finally { setGerandoPdf(false); }
  };
  if (pessoasInit.length === 0 || carnes.length === 0) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-muted-foreground text-sm">
          {pessoasInit.length === 0 ? 'Importe pessoas primeiro na aba "Escala".' : 'Cadastre tipos de carne primeiro.'}
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {/* Aviso do rodízio de blocos de 3 dias úteis */}
      <div className="flex items-start gap-2 bg-red-600 border border-red-700 rounded-xl px-3 py-2.5 shadow-md">
        <Info className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
        <p className="text-sm font-bold text-white leading-relaxed">{AVISO_TROCA}</p>
      </div>
      {/* Salvar / Imprimir */}
      <div className="bg-muted/40 border border-border rounded-xl p-3 space-y-2">
        <p className="text-xs font-semibold text-foreground/80 uppercase tracking-wide">Blocos da escala (3 dias úteis cada)</p>
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-foreground/70">Início do bloco 1</label>
            <Input
              type="date"
              value={dataInicio}
              onChange={(e) => trocarDataInicio(e.target.value)}
              className="w-36 h-8 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-foreground/70">Fim do bloco 2</label>
            <Input
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              className="w-36 h-8 text-sm"
            />
          </div>
          <button
            onClick={salvarHistorico}
            disabled={salvando}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {salvando ? 'Salvando...' : 'Salvar histórico'}
          </button>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-foreground/70">Orientação</label>
            <div className="flex gap-1">
              <button
                onClick={() => setOrientacao('landscape')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-all ${orientacao === 'landscape' ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-foreground border-border hover:bg-muted'}`}
              >
                Paisagem
              </button>
              <button
                onClick={() => setOrientacao('portrait')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-all ${orientacao === 'portrait' ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-foreground border-border hover:bg-muted'}`}
              >
                Retrato
              </button>
            </div>
          </div>
          <button
            onClick={() => setTemaFolha((v) => (v === 'natal' ? 'ano-novo' : v === 'ano-novo' ? 'normal' : 'natal'))}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border rounded-xl transition-colors ${temaNatal ? 'bg-red-700 text-white border-red-700' : temaAnoNovo ? 'bg-blue-900 text-white border-blue-900' : 'border-border bg-background text-foreground hover:bg-muted'}`}
          >
            {temaNatal ? '🎄 Tema Natal' : temaAnoNovo ? '🎆 Tema Ano Novo' : 'Tema normal'}
          </button>
          <button
            onClick={enviarPdf}
            disabled={gerandoPdf}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-border bg-background text-foreground rounded-xl hover:bg-muted transition-colors disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" /> {gerandoPdf ? 'Gerando...' : pdfPronto ? 'PDF pronto — enviar' : 'Enviar PDF'}
          </button>
          <button
            onClick={imprimir}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-border bg-background text-foreground rounded-xl hover:bg-muted transition-colors"
          >
            <Printer className="w-3.5 h-3.5" /> Imprimir
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/70">Notas (aparecem no rodapé da folha)</label>
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Ex: troca de facas, observações..."
            rows={2}
            className="w-full text-xs border border-border rounded-lg bg-background px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>
      {/* Sugerir próximo bloco (somente admin) */}
      {isAdmin && !rascunho && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-sky-600" />
              <span className="text-sm font-semibold text-sky-900">Sugerir próximo bloco</span>
            </div>
            <button
              onClick={sugerirBloco}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-sky-600 text-white rounded-xl hover:bg-sky-700 transition-colors"
            >
              <ListChecks className="w-3.5 h-3.5" /> Sugerir próximo bloco
            </button>
          </div>
          <p className="text-xs text-sky-900/80">
            Monta os dois blocos por regra simples, sem IA: para cada corte, quem não fez ele dentro da trava de{' '}
            {DIAS_BLOQUEIO} dias, respeitando incompatibilidades e posto fixo — de preferência quem fez há mais
            tempo. Nada é salvo até você aplicar; troque quem quiser antes.
          </p>
        </div>
      )}
      {/* Copiar escala anterior (somente admin) */}
      {isAdmin && !rascunho && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="flex items-center gap-2">
              <Copy className="w-4 h-4 text-emerald-600" />
              <span className="text-sm font-semibold text-emerald-900">Copiar escala anterior</span>
            </div>
            <button
              onClick={copiarEscalaAnterior}
              disabled={!ultimaSemana}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />{' '}
              {ultimaSemana
                ? `Copiar escala de ${fmtData(ultimaSemana)} a ${fmtData(ultimaSemana >= INICIO_RODIZIO ? blocosAPartir(ultimaSemana).fim2 : somaDiasISO(ultimaSemana, 4))}`
                : 'Sem escala salva'}
            </button>
          </div>
          <p className="text-xs text-emerald-900/80">
            Preenche os blocos com a última escala salva no histórico, como ponto de partida. Nada é salvo até você
            aplicar. Nomes com o sinal de alerta repetem o corte da semana copiada (trava de {DIAS_BLOQUEIO} dias) —
            troque quem precisar antes de aplicar.
          </p>
        </div>
      )}
      {/* Gerar com IA (somente admin) */}
      {isAdmin && (
        <div className={`${rascunhoOrigem === 'copia' ? 'bg-emerald-50 border-emerald-200' : rascunhoOrigem === 'sugestao' ? 'bg-sky-50 border-sky-200' : 'bg-violet-50 border-violet-200'} border rounded-xl p-3 space-y-2`}>
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="flex items-center gap-2">
              {rascunhoOrigem === 'copia' ? (
                <Copy className="w-4 h-4 text-emerald-600" />
              ) : rascunhoOrigem === 'sugestao' ? (
                <ListChecks className="w-4 h-4 text-sky-600" />
              ) : (
                <Sparkles className="w-4 h-4 text-violet-600" />
              )}
              <span className={`text-sm font-semibold ${rascunhoOrigem === 'copia' ? 'text-emerald-900' : rascunhoOrigem === 'sugestao' ? 'text-sky-900' : 'text-violet-900'}`}>
                {rascunho
                  ? rascunhoOrigem === 'copia'
                    ? 'Cópia da escala anterior — ainda não salva'
                    : rascunhoOrigem === 'sugestao'
                      ? 'Sugestão do próximo bloco — ainda não salva'
                      : 'Rascunho da IA — ainda não salvo'
                  : 'Gerar escala com IA'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {!rascunho ? (
                <button
                  onClick={gerarComIA}
                  disabled={gerando}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" /> {gerando ? 'Gerando... (pode levar até 1 min)' : 'Gerar com IA'}
                </button>
              ) : (
                <>
                  <button
                    onClick={aplicarRascunho}
                    disabled={aplicando}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white rounded-xl transition-colors disabled:opacity-50 ${rascunhoOrigem === 'copia' ? 'bg-emerald-600 hover:bg-emerald-700' : rascunhoOrigem === 'sugestao' ? 'bg-sky-600 hover:bg-sky-700' : 'bg-violet-600 hover:bg-violet-700'}`}
                  >
                    <Check className="w-3.5 h-3.5" /> {aplicando ? 'Aplicando...' : 'Aplicar rascunho'}
                  </button>
                  {rascunhoOrigem === 'ia' && (
                    <button
                      onClick={gerarComIA}
                      disabled={gerando || aplicando}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-violet-300 bg-white text-violet-800 rounded-xl hover:bg-violet-100 transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> {gerando ? 'Gerando...' : 'Gerar de novo'}
                    </button>
                  )}
                  <button
                    onClick={descartarRascunho}
                    disabled={aplicando}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-border bg-background text-foreground rounded-xl hover:bg-muted transition-colors"
                  >
                    <X className="w-3.5 h-3.5" /> Descartar
                  </button>
                </>
              )}
            </div>
          </div>
          {rascunho && rascunhoOrigem === 'sugestao' && semSugestao.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-2">
              <p className="text-xs font-semibold text-amber-800 mb-1 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Ficaram sem sugestão — escolha na mão abaixo
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {semSugestao.map((s, i) => (
                  <li key={i} className="text-xs text-amber-900">
                    {s.carne} ({s.bloco}): {s.vagasFaltando > 1 ? `faltaram ${s.vagasFaltando} pessoas` : 'faltou 1 pessoa'} — {s.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(!rascunho || rascunhoOrigem === 'ia') && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-violet-900/80">IA:</span>
            {[['auto', 'Automático'], ['gemini', 'Gemini'], ['groq', 'Groq']].map(([v, rot]) => (
              <button key={v} type="button" disabled={gerando} onClick={() => escolherIa(v)}
                className={`px-3 min-h-[36px] text-xs font-semibold rounded-lg border transition-colors ${ia === v ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-violet-800 border-violet-300'}`}>
                {rot}
              </button>
            ))}
            {ia === 'auto' && <span className="text-[11px] text-violet-900/70">tenta o Gemini e, se falhar, usa a Groq</span>}
          </div>
          )}
          {!rascunho && !iaInfo && (
            <p className="text-xs text-violet-900/80">
              A IA monta uma sugestão usando o histórico, sexo, incompatibilidades, postos fixos e as regras extras
              (Config). Nada é salvo até você aplicar.
            </p>
          )}
          {rascunho && (
            <div className="bg-white border border-violet-200 rounded-lg overflow-x-auto">
              <h4 className="text-center font-bold text-base py-2">Escala Semanal</h4>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-100 text-xs uppercase tracking-wide">
                    <th className="text-left px-2 py-1.5">Peça</th>
                    <th className="text-left px-2 py-1.5">{blocos.label1}</th>
                    <th className="text-left px-2 py-1.5">{blocos.label2}</th>
                  </tr>
                </thead>
                <tbody>
                  {carnes.map((c) => {
                    const cor = c.cor || '#888';
                    const quem = (t) => Object.entries(rascunho[t] || {}).filter(([, l]) => (l || []).includes(c.nome)).map(([n]) => n);
                    const tags = (lista) => lista.length ? lista.map((n) => (
                      <span key={n} className="inline-block text-white rounded-full px-2.5 py-0.5 mr-1 mb-1 text-xs" style={{ background: cor }}>{n}</span>
                    )) : <span className="text-gray-400">—</span>;
                    return (
                      <tr key={c.id || c.nome} className="border-b border-gray-100">
                        <td className="px-2 py-1 font-semibold whitespace-nowrap">
                          <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style={{ background: cor }} />{c.nome}
                        </td>
                        <td className="px-2 py-1">{tags(quem('seg_qua'))}</td>
                        <td className="px-2 py-1">{tags(quem('qui_sab'))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {rascunho && (
            <p className="text-xs text-violet-900/80">
              Os botões abaixo mostram o rascunho. Ajuste o que quiser, depois clique em "Aplicar rascunho" e em
              "Salvar histórico".
            </p>
          )}
          {iaInfo?.avisos?.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-2">
              <p className="text-xs font-semibold text-amber-800 mb-1 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Avisos
                {iaInfo.violacoes > 0 && ` (${iaInfo.violacoes} regra(s) obrigatória(s) quebrada(s) — corrija antes de aplicar)`}
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {iaInfo.avisos.map((a, i) => (
                  <li key={i} className={`text-xs ${a.startsWith('VIOLAÇÃO') ? 'text-red-700 font-semibold' : 'text-amber-900'}`}>
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {iaInfo?.justificativas?.length > 0 && (
            <details className="bg-white/70 border border-violet-200 rounded-lg p-2" open>
              <summary className="text-xs font-semibold text-violet-900 cursor-pointer">Por que a IA escolheu assim</summary>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">
                {iaInfo.justificativas.map((j, i) => (
                  <li key={i} className="text-xs text-foreground/80">
                    {j}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {iaInfo && !rascunho && (
            <button onClick={() => setIaInfo(null)} className="text-[11px] text-violet-800 underline">
              Fechar explicações
            </button>
          )}
        </div>
      )}
      {/* Limpar atribuições */}
      <div className="flex justify-end">
        {!confirmLimpar ? (
          <button
            onClick={() => setConfirmLimpar(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-muted-foreground border border-border rounded-xl hover:bg-destructive/10 hover:text-destructive hover:border-destructive/40 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Limpar atribuições
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/30 rounded-xl px-3 py-2">
            <span className="text-xs text-destructive font-medium">Limpar tudo?</span>
            <button
              onClick={limparAtribuicoes}
              disabled={limpando}
              className="px-2.5 py-1 bg-destructive text-white text-xs font-semibold rounded-lg hover:bg-destructive/80 transition-colors"
            >
              {limpando ? 'Limpando...' : 'Confirmar'}
            </button>
            <button
              onClick={() => setConfirmLimpar(false)}
              className="px-2.5 py-1 bg-background border border-border text-xs font-semibold rounded-lg hover:bg-muted transition-colors"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>{' '}
      {/* seam 233/236: closing </div> of "flex justify-end" not in captures; inserted */}
      {/* Aviso de bloqueio */}
      {confirmacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex flex-col gap-3 w-full max-w-sm shadow-xl">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 font-medium">
                <strong>{confirmacao.pessoa.nome}</strong> foi atribuído a <strong>{confirmacao.carneNome}</strong> há
                apenas <strong>{confirmacao.diasAtras} dias</strong> (mín. {DIAS_BLOQUEIO} dias).
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => executarToggle(confirmacao.pessoa, confirmacao.carneNome, confirmacao.campo)}
                className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 transition-colors"
              >
                Repetir mesmo assim
              </button>
              <button
                onClick={() => setConfirmacao(null)}
                className="px-2.5 py-1 bg-background border border-border text-xs font-semibold rounded-lg hover:bg-muted transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
      {(() => {
        // Separar carnes por grupo de descrição (traseiro / dianteiro / outros)
        const normalizar = (s) =>
          (s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
        const getGrupo = (carne) => {
          const desc = normalizar(carne.descricao);
          if (desc.includes('traseiro')) return 'traseiro';
          if (desc.includes('dianteiro')) return 'dianteiro';
          return 'outros';
        };
        const grupos = {};
        carnes.forEach((carne) => {
          const g = getGrupo(carne);
          if (!grupos[g]) grupos[g] = [];
          grupos[g].push(carne);
        });
        const ordemGrupos = ['traseiro', 'dianteiro', 'outros'];
        const labelGrupo = { traseiro: 'Traseiro', dianteiro: 'Dianteiro', outros: 'Outros' };
        // Carnes do mesmo grupo: pessoa pode ter múltiplas peças no turno
        // Carnes de grupos diferentes: bloqueio normal (já tem peça em outro grupo = bloqueado)
        const carnesNoGrupo = (grupo, key) => (grupos[grupo] || []).map((c) => c.nome);
        const renderCarne = (carne, grupoAtual) => (
          <div key={carne.id} className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3 border-b border-border">
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: carne.cor || '#888' }} />
              <span className="font-semibold text-foreground">{carne.nome}</span>
            </div>
            <div className="flex flex-col sm:grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border">
              {TURNOS.map(({ key, label }) => {
                const count = pessoas.filter((p) => (p[key] || []).includes(carne.nome)).length;
                return (
                  <div key={key} className="p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-foreground/80 uppercase tracking-wide">{label}</span>
                      {count > 0 && (
                        <span className="text-xs text-foreground/80 bg-muted px-2 py-0.5 rounded-full">{count}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {pessoas.map((pessoa) => {
                        const sel = (pessoa[key] || []).includes(carne.nome);
                        // Bloqueio de turno:
                        // - "outros": bloqueia se já tiver qualquer peça no turno (e vice-versa)
                        // - traseiro/dianteiro: bloqueia só se já tiver peça do mesmo grupo
                        const carnesTodas = pessoa[key] || [];
                        const carnesDoGrupo = carnesNoGrupo(grupoAtual, key);
                        const todosGruposCarnes = carnes.map((c) => c.nome);
                        const temPecaForaDoGrupo =
                          !sel &&
                          (grupoAtual === 'outros'
                            ? carnesTodas.length > 0
                            : carnesTodas.some((c) => carnesDoGrupo.includes(c)) ||
                              carnesTodas.some((c) => {
                                const g = getGrupo(carnes.find((x) => x.nome === c) || {});
                                return g === 'outros';
                              }));
                        const dias = diasDesdeUltimaAtribuicao(pessoa.nome, carne.nome);
                        const bloqueado = !sel && dias !== null && dias < DIAS_BLOQUEIO;
                        // No rascunho (cópia/IA), destaca quem repete corte dentro da trava
                        const repetido = sel && !!rascunho && dias !== null && dias < DIAS_BLOQUEIO;
                        return (
                          <button
                            key={pessoa.id}
                            onClick={() => toggle(pessoa, carne.nome, key)}
                            disabled={temPecaForaDoGrupo}
                            title={
                              temPecaForaDoGrupo
                                ? 'Já atribuído a peça de outro grupo neste turno'
                                : repetido
                                  ? `Repete o corte de ${dias} dias atrás (trava de ${DIAS_BLOQUEIO} dias)`
                                  : bloqueado
                                    ? `Última atribuição: ${dias} dias atrás`
                                    : ''
                            }
                            className={`flex items-center gap-1 px-2.5 py-2 rounded-full text-xs font-medium transition-all border min-h-[44px] ${
                              sel
                                ? `text-white border-transparent font-semibold shadow-sm ${repetido ? 'ring-2 ring-amber-400 ring-offset-1' : ''}`
                                : temPecaForaDoGrupo
                                  ? 'bg-muted text-foreground/60 border-border line-through cursor-not-allowed'
                                  : bloqueado
                                    ? 'bg-amber-50 text-amber-800 border-amber-400'
                                    : 'bg-background text-foreground border-border'
                            }`}
                            style={
                              sel ? { backgroundColor: carne.cor || '#888', borderColor: carne.cor || '#888' } : {}
                            }
                          >
                            {sel && !repetido && <Check className="w-3 h-3 flex-shrink-0" />}
                            {repetido && <AlertTriangle className="w-3 h-3 flex-shrink-0" />}
                            {bloqueado && !sel && <AlertTriangle className="w-3 h-3 flex-shrink-0" />}
                            {pessoa.nome}
                            {bloqueado && !sel && <span className="text-[10px] opacity-70 ml-0.5">{dias}d</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
        return ordemGrupos
          .filter((g) => grupos[g]?.length > 0)
          .flatMap((g) => [
            <div key={`header-${g}`} className="flex items-center gap-2 mt-4 first:mt-0">
              <span className="text-xs font-bold text-foreground/80 uppercase tracking-widest">{labelGrupo[g]}</span>
              <div className="flex-1 h-px bg-border" />
            </div>,
            ...grupos[g].map((carne) => renderCarne(carne, g)),
          ]);
      })()}
    </div>
  );
}
// (assembly) captured line 371 read `export default AtribuirCarnes;` — dropped because the
// reconstructed head declares `export default function AtribuirCarnes` (a second default export is a syntax error).
