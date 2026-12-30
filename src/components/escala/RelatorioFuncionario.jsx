import { useState, useEffect } from 'react';
import { base44 } from '@/api/supabaseClient';
import { Search, Printer, FileText } from 'lucide-react';
import { INICIO_RODIZIO, fmtDia } from '@/lib/blocos';
import { contarPorPessoaMes } from '@/lib/sugestao';
const TURNO_LABEL_ANTIGO = { seg_qua: 'Seg – Qua · até 12h', qui_sab: 'Qua 13:30 – Sex' };
const rotuloTurno = (r) =>
  r.data_inicio && r.data_inicio >= INICIO_RODIZIO
    ? `${fmtDia(r.data_inicio)} – ${fmtDia(r.data_fim || r.data_inicio)}`
    : TURNO_LABEL_ANTIGO[r.turno] || r.turno;
export default function RelatorioFuncionario() {
  const [registros, setRegistros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [termoBusca, setTermoBusca] = useState('');
  const [mes, setMes] = useState(() => {
    const agora = new Date();
    return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  });
  const [ordem, setOrdem] = useState('total'); // 'total' | 'nome'
  useEffect(() => {
    base44.entities.EscalaHistorico.list('-data_inicio', 2000)
      .then((data) => setRegistros(data))
      .finally(() => setLoading(false));
  }, []);
  const termo = termoBusca.trim().toLowerCase();
  const filtrados =
    termo === '' ? registros : registros.filter((r) => (r.pessoa_nome || '').toLowerCase().includes(termo));
  const fmt = (d) => {
    if (!d) return '';
    if (typeof d === 'string') {
      const [y, m, day] = d.split('-');
      return `${day}/${m}/${y}`;
    }
    try {
      const dt = new Date(d);
      return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('pt-BR');
    } catch (e) {
      return '';
    }
  };
  // Ordena por data, depois pessoa
  const ordenados = [...filtrados].sort(
    (a, b) =>
      (a.data_inicio || '').localeCompare(b.data_inicio || '') ||
      (a.pessoa_nome || '').localeCompare(b.pessoa_nome || ''),
  );

  const imprimir = () => {
    const linhas = ordenados
      .map(
        (r) => `<tr>
  <td style="padding:5px 8px;border-bottom:1px solid #eee;white-space:nowrap">${fmt(r.data_inicio)}</td>
  <td style="padding:5px 8px;border-bottom:1px solid #eee;white-space:nowrap">${rotuloTurno(r) || r.turno || ''}</td>
  <td style="padding:5px 8px;border-bottom:1px solid #eee;font-weight:600">${r.pessoa_nome || ''}</td>
  <td style="padding:5px 8px;border-bottom:1px solid #eee">${r.carne_nome || ''}</td>
  </tr>`,
      )
      .join('');
    const titulo = termoBusca.trim() ? `Relatório do funcionário: ${termoBusca.trim()}` : 'Relatório Geral';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${titulo}</title>
  <style>@page{size:portrait;margin:15mm}*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:sans-serif}table{width:100%;border-collapse:collapse}th{text-align:left;padding:8px;background:#f0f0f0;border-bottom:2px solid #333;font-size:12px;text-transform:uppercase;letter-spacing:.05em}td{font-size:13px}</style>
  </head><body>
  <h2 style="font-size:18px;margin:0 0 2px">${titulo}</h2>
  <table><thead><tr><th>Data Início</th><th>Turno</th><th>Funcionário</th><th>Peça</th></tr></thead><tbody>${linhas || '<tr><td colspan="4" style="padding:16px;text-align:center;color:#666">Nenhum registro encontrado.</td></tr>'}</tbody></table>
  </body></html>`;
    const w = window.open('', '_blank');
    w.document.write(html);
    w.document.close();
    setTimeout(() => {
      try {
        w.print();
      } catch (e) {}
    }, 500);
  };
  const porPessoa = contarPorPessoaMes(registros, mes);
  const porPessoaOrdenado =
    ordem === 'nome' ? [...porPessoa].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : porPessoa;
  const nomeMes = (() => {
    const [y, m] = (mes || '').split('-').map(Number);
    if (!y || !m) return '';
    return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  })();
  if (loading) return <div className="text-center py-10 text-muted-foreground text-sm">Carregando...</div>;
  return (
    <div className="space-y-4">
      {/* Controles (não impressos) */}
      <div className="bg-card border border-border rounded-2xl p-4 space-y-3 no-print">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-semibold text-foreground">Relatório por Funcionário</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Digite o nome do funcionário..."
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value)}
              className="w-full h-10 pl-9 pr-3 text-sm border border-border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <button
            onClick={imprimir}
            disabled={ordenados.length === 0}
            className="flex items-center gap-1.5 px-4 h-10 text-sm font-semibold bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Printer className="w-4 h-4" /> Imprimir Relatório
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          {ordenados.length} de {registros.length} registros do histórico
        </p>
      </div>
      {/* Cortes por pessoa no mês */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 bg-muted/40 border-b border-border space-y-2">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Cortes por pessoa no mês
            </span>
            <input
              type="month"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="h-9 px-2 text-sm border border-border rounded-lg bg-background text-foreground"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Ordenar:</span>
            {[['total', 'Maior total'], ['nome', 'Nome']].map(([v, rot]) => (
              <button
                key={v}
                type="button"
                onClick={() => setOrdem(v)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${ordem === v ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-foreground border-border hover:bg-muted'}`}
              >
                {rot}
              </button>
            ))}
          </div>
        </div>
        {porPessoaOrdenado.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground text-sm">
            Nenhuma escala salva em {nomeMes || 'esse mês'}.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {porPessoaOrdenado.map((p) => (
              <li key={p.nome} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm">{p.nome}</span>
                  <span className="text-xs font-semibold bg-muted px-2 py-0.5 rounded-full whitespace-nowrap">
                    {p.total} {p.total === 1 ? 'vez' : 'vezes'}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {p.cortes.map((c) => `${c.carne} ×${c.qtd}`).join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Relatório */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-5 py-3 bg-muted/40 border-b border-border">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            {termoBusca.trim() ? `Resultados para: ${termoBusca.trim()}` : 'Relatório Geral de Peças e Dias'}
          </span>
        </div>
        {ordenados.length === 0 ? (
          <p className="p-10 text-center text-muted-foreground text-sm">
            {registros.length === 0
              ? 'Nenhum histórico salvo ainda. Use "Salvar histórico" na aba Resultado.'
              : `Nenhum registro encontrado para "${termoBusca}".`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Dia
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Turno
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Funcionário
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Peça
                  </th>
                </tr>
              </thead>
              <tbody>
                {ordenados.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-4 py-2.5 whitespace-nowrap">{fmt(r.data_inicio)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">
                      {rotuloTurno(r) || r.turno || '—'}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{r.pessoa_nome}</td>
                    <td className="px-4 py-2.5">{r.carne_nome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
