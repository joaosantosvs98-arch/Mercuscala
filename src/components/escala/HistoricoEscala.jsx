import { useState, useEffect } from 'react';
import { base44 } from '@/api/supabaseClient';
import { Trash2, History, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { INICIO_RODIZIO, adicionarDiasUteis, fmtDia } from '@/lib/blocos';
const TURNO_LABEL_ANTIGO = { seg_qua: 'Seg – Qua · até 12h', qui_sab: 'Qua 13:30 – Sex' };

export default function HistoricoEscala() {
  const [historico, setHistorico] = useState([]);
  const [loading, setLoading] = useState(true);
  const [termoBusca, setTermoBusca] = useState('');
  const carregar = async () => {
    setLoading(true);
    const data = await base44.entities.EscalaHistorico.list('-data_inicio', 2000);
    setHistorico(data);
    setLoading(false);
  };
  useEffect(() => {
    carregar();
  }, []);

  const remover = async (id) => {
    setHistorico((prev) => prev.filter((h) => h.id !== id));
    await base44.entities.EscalaHistorico.delete(id);
  };

  // Busca por pessoa ou peça (ignora maiúsculas/minúsculas)
  const termo = termoBusca.trim().toLowerCase();
  const filtrado =
    termo === ''
      ? historico
      : historico.filter(
          (h) =>
            (h.pessoa_nome || '').toLowerCase().includes(termo) || (h.carne_nome || '').toLowerCase().includes(termo),
        );

  // Group by data_inicio
  // Agrupa por semana (segunda-feira da data de início); cada turno tem as próprias datas
  const segundaDe = (iso) => {
    const [y, m, d] = (iso || '').split('-').map(Number);
    if (!y) return iso || '';
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = (dt.getUTCDay() + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - dow);
    return dt.toISOString().slice(0, 10);
  };
  // No rodízio novo, o par de blocos é identificado pelo início do bloco 1
  // (o bloco 2 começa 3 dias úteis depois e pode cair na semana seguinte).
  const chaveGrupo = (h) => {
    if (!h.data_inicio || h.data_inicio < INICIO_RODIZIO) return segundaDe(h.data_inicio);
    return h.turno === 'qui_sab' ? adicionarDiasUteis(h.data_inicio, -3) : h.data_inicio;
  };
  const grupos = filtrado.reduce((acc, h) => {
    const key = chaveGrupo(h);
    if (!acc[key]) acc[key] = { data_inicio: h.data_inicio, data_fim: h.data_fim, items: [] };
    const g = acc[key];
    if (h.data_inicio < g.data_inicio) g.data_inicio = h.data_inicio;
    if (h.data_fim && (!g.data_fim || h.data_fim > g.data_fim)) g.data_fim = h.data_fim;
    g.items.push(h);
    return acc;
  }, {});

  const fmt = (d) => {
    if (!d) return '';
    const [y, m, day] = d.split('-');
    return `${day}/${m}/${y}`;
  };

  if (loading) return <div className="text-center py-10 text-muted-foreground text-sm">Carregando...</div>;

  if (historico.length === 0) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <History className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground text-sm">Nenhum histórico salvo ainda.</p>
        <p className="text-xs text-muted-foreground mt-1">Use "Salvar no Histórico" na aba Resultado.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Buscar pessoa ou peça..."
          value={termoBusca}
          onChange={(e) => setTermoBusca(e.target.value)}
          className="w-full h-10 pl-9 pr-3 text-sm border border-border rounded-xl bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      {Object.values(grupos).length === 0 && (
        <div className="bg-card border border-border rounded-2xl p-8 text-center">
          <p className="text-muted-foreground text-sm">Nenhum registro encontrado para "{termoBusca}".</p>
        </div>
      )}

      {Object.values(grupos).map((grupo) => {
        const key = grupo.data_inicio;
        const titulo = grupo.data_fim ? `${fmt(grupo.data_inicio)} – ${fmt(grupo.data_fim)}` : fmt(grupo.data_inicio);

        // Group by turno inside the week
        const porTurno = { seg_qua: [], qui_sab: [] };
        grupo.items.forEach((h) => {
          if (porTurno[h.turno]) porTurno[h.turno].push(h);
        });

        return (
          <div key={key} className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-3 bg-muted/40 border-b border-border flex items-center justify-between">
              <span className="font-semibold text-foreground">{titulo}</span>
              <span className="text-xs text-muted-foreground">{grupo.items.length} atribuições</span>
            </div>

            <div className="grid grid-cols-2 divide-x divide-border">
              {['seg_qua', 'qui_sab'].map((turno) => {
                const itens = porTurno[turno];
                const rotulo = itens.length && itens[0].data_inicio >= INICIO_RODIZIO
                  ? `${fmtDia(itens.map((h) => h.data_inicio).sort()[0])} – ${fmtDia(itens.map((h) => h.data_fim || h.data_inicio).sort().at(-1))}`
                  : TURNO_LABEL_ANTIGO[turno];
                return (
                <div key={turno} className="p-4">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                    {rotulo}
                  </p>
                  {porTurno[turno].length === 0 ? (
                    <p className="text-xs text-muted-foreground">—</p>
                  ) : (
                    <div className="space-y-1.5">
                      {porTurno[turno].map((h) => (
                        <div key={h.id} className="flex items-center justify-between gap-2 text-sm">
                          <div>
                            <span className="font-medium">{h.carne_nome}</span>
                            <span className="text-muted-foreground mx-1">→</span>
                            <span className="text-muted-foreground">{h.pessoa_nome}</span>
                          </div>
                          <button
                            onClick={() => remover(h.id)}
                            className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors flex-shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
