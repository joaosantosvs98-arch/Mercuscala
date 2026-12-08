import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar, RefreshCw, Printer } from 'lucide-react';
function getDiasUteis(inicio, fim) {
  const dias = [];
  const atual = new Date(inicio);
  while (atual <= fim) {
    const diaSemana = atual.getDay();
    if (diaSemana !== 0 && diaSemana !== 6) {
      dias.push(new Date(atual));
    }
    atual.setDate(atual.getDate() + 1);
  }
  return dias;
}
function formatarData(data) {
  return data.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
}
function dividirEmGrupos(pessoas, tamanhoGrupo) {
  const grupos = [];
  for (let i = 0; i < pessoas.length; i += tamanhoGrupo) {
    grupos.push(pessoas.slice(i, i + tamanhoGrupo));
  }
  return grupos;
}
export default function EscalaAutomatica({ pessoas, carnes }) {
  const hoje = new Date();
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
  const [dataInicio, setDataInicio] = useState(hoje.toISOString().split('T')[0]);
  const [dataFim, setDataFim] = useState(fimMes.toISOString().split('T')[0]);
  const [pessoasPorGrupo, setPessoasPorGrupo] = useState(Math.ceil(pessoas.length / 2) || 2);
  const [escala, setEscala] = useState(null);
  const getCorCarne = (nome) => carnes.find((c) => c.nome === nome)?.cor || '#888';
  const gerar = () => {
    if (!dataInicio || !dataFim) return;
    const inicio = new Date(dataInicio + 'T00:00:00');
    const fim = new Date(dataFim + 'T00:00:00');
    const diasUteis = getDiasUteis(inicio, fim);
    // Dividir pessoas em grupos (evita divisão por zero / loop infinito)
    const tamanho = Math.max(1, Math.min(pessoasPorGrupo || 1, pessoas.length));
    const grupos = dividirEmGrupos(pessoas, tamanho);
    if (grupos.length === 0) return;
    // Agrupar dias úteis em blocos de 3
    const blocos = [];
    for (let i = 0; i < diasUteis.length; i += 3) {
      blocos.push(diasUteis.slice(i, i + 3));
    }
    // Atribuir grupos aos blocos ciclicamente
    const resultado = blocos.map((bloco, idx) => ({
      bloco: idx + 1,
      dias: bloco,
      grupo: grupos[idx % grupos.length],
      grupoIdx: idx % grupos.length,
    }));
    setEscala(resultado);
  };
  const CORES_GRUPO = ['#2563eb', '#16a34a', '#dc2626', '#d97706', '#7c3aed', '#0891b2', '#db2777'];
  return (
    <div className="space-y-6">
      {/* Configuração */}
      <div className="bg-card border border-border rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Calendar className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Configurar Escala Automática</h3>
            <p className="text-xs text-muted-foreground">Divisão a cada 3 dias úteis</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Data início</Label>
            <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Data fim</Label>
            <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
          </div>
        </div>
        <div className="mb-5">
          <Label className="text-xs text-muted-foreground mb-1 block">Pessoas por grupo</Label>
          <Input
            type="number"
            min={1}
            max={pessoas.length}
            value={pessoasPorGrupo}
            onChange={(e) => setPessoasPorGrupo(Number(e.target.value))}
          />
          <p className="text-xs text-muted-foreground mt-1">
            {pessoas.length} pessoas → {Math.ceil(pessoas.length / (pessoasPorGrupo || 1))} grupo(s)
          </p>
        </div>
        {pessoas.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-2">Importe pessoas na aba "Escala" primeiro.</p>
        ) : (
          <Button onClick={gerar} className="w-full">
            <RefreshCw className="w-4 h-4 mr-2" /> Gerar Escala
          </Button>
        )}
      </div>
      {/* Resultado */}
      {escala && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground">Escala Gerada</h3>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-4 h-4 mr-2" /> Imprimir
            </Button>
          </div>
          {escala.map((item) => (
            <div key={item.bloco} className="bg-card border border-border rounded-2xl overflow-hidden">
              {/* Header do bloco */}
              <div
                className="px-5 py-3 flex items-center justify-between"
                style={{
                  backgroundColor: CORES_GRUPO[item.grupoIdx % CORES_GRUPO.length] + '20',
                  borderBottom: `2px solid ${CORES_GRUPO[item.grupoIdx % CORES_GRUPO.length]}30`,
                }}
              >
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: CORES_GRUPO[item.grupoIdx % CORES_GRUPO.length] }}
                  />
                  <span
                    className="text-sm font-semibold"
                    style={{ color: CORES_GRUPO[item.grupoIdx % CORES_GRUPO.length] }}
                  >
                    Grupo {item.grupoIdx + 1}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {item.dias.map((d, i) => (
                    <span
                      key={i}
                      className="text-xs bg-background border border-border px-2 py-1 rounded-full text-muted-foreground"
                    >
                      {formatarData(d)}
                    </span>
                  ))}
                </div>
              </div>
              {/* Pessoas do grupo */}
              <div className="divide-y divide-border">
                {item.grupo.map((pessoa) => (
                  <div key={pessoa.id} className="flex items-center gap-3 px-5 py-3">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                      style={{ backgroundColor: CORES_GRUPO[item.grupoIdx % CORES_GRUPO.length] }}
                    >
                      {pessoa.nome.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm font-medium flex-1">{pessoa.nome}</span>
                    {(pessoa.carnes_atribuidas || []).length > 0 && (
                      <div className="flex flex-wrap gap-1 justify-end">
                        {pessoa.carnes_atribuidas.map((c) => (
                          <span
                            key={c}
                            className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                            style={{ backgroundColor: getCorCarne(c) }}
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
