import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { base44 } from '@/api/supabaseClient';
import { Users, Upload, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/AuthContext';
import NomeEditavel from './NomeEditavel';
export default function ImportarPessoas({ pessoas, carnes = [], onRefresh }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [editando, setEditando] = useState({}); // id -> { sexo, fixo_em } (otimista)
  const salvarCampo = async (pessoa, campo, valor) => {
    const v = valor === '' ? null : valor;
    setEditando((prev) => ({ ...prev, [pessoa.id]: { ...(prev[pessoa.id] || {}), [campo]: v } }));
    try {
      await base44.entities.Pessoa.update(pessoa.id, { [campo]: v });
      await onRefresh();
    } catch {
      toast.error('Erro ao salvar. Verifique se você tem permissão de admin.');
    }
    setEditando((prev) => {
      const next = { ...prev };
      if (next[pessoa.id]) {
        const { [campo]: _omit, ...rest } = next[pessoa.id];
        next[pessoa.id] = rest;
      }
      return next;
    });
  };
  const [texto, setTexto] = useState('');
  const [loading, setLoading] = useState(false);
  const importar = async () => {
    const nomes = texto
      .split('\n')
      .map((n) => n.trim())
      .filter((n) => n.length > 0);
    if (nomes.length === 0) {
      toast.error('Cole os nomes primeiro');
      return;
    }
    setLoading(true);
    let importadas = 0;
    for (const nome of nomes) {
      const jaExiste = pessoas.find((p) => p.nome.toLowerCase() === nome.toLowerCase());
      if (!jaExiste) {
        await base44.entities.Pessoa.create({ nome, carnes_atribuidas: [] });
        importadas++;
      }
    }
    toast.success(`${importadas} pessoa(s) importada(s)!`);
    setTexto('');
    setLoading(false);
    onRefresh();
  };
  const removerTodos = async () => {
    if (!confirm('Remover todas as pessoas?')) return;
    for (const p of pessoas) await base44.entities.Pessoa.delete(p.id);
    onRefresh();
    toast.success('Lista limpa!');
  };
  const [apagando, setApagando] = useState(null); // id da pessoa sendo apagada
  const apagarPessoa = async (pessoa) => {
    // O histórico salvo guarda o nome em texto (pessoa_nome), sem ligação com
    // o cadastro: apagar a pessoa não apaga escalas antigas nem o relatório.
    if (!confirm(`Apagar ${pessoa.nome} da lista de pessoas?\n\nO histórico de escalas já salvas continua guardado com esse nome.`)) return;
    setApagando(pessoa.id);
    try {
      await base44.entities.Pessoa.delete(pessoa.id);
      toast.success(`${pessoa.nome} apagado(a) da lista.`);
      await onRefresh();
    } catch {
      toast.error('Erro ao apagar. Verifique se você tem permissão de admin.');
    } finally {
      setApagando(null);
    }
  };
  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Upload className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Importar Escala</h3>
            <p className="text-xs text-muted-foreground">Cole um nome por linha</p>
          </div>
        </div>
        <Textarea
          placeholder={'João Silva\nMaria Santos\nPedro Lima\n...'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={6}
          className="font-mono text-sm resize-none"
        />
        <Button onClick={importar} disabled={loading || !texto.trim()} className="mt-3 w-full">
          {loading ? 'Importando...' : 'Importar Pessoas'}
        </Button>
      </div>
      <div className="bg-card border border-border rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Users className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Pessoas na Escala</h3>
              <p className="text-xs text-muted-foreground">{pessoas.length} pessoa(s)</p>
            </div>
          </div>
          {isAdmin && pessoas.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={removerTodos}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="w-4 h-4 mr-1" /> Limpar
            </Button>
          )}
        </div>
        {pessoas.length === 0 ? (
          <p className="text-center text-muted-foreground py-6 text-sm">Nenhuma pessoa importada ainda</p>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-muted-foreground">
              Sexo e posto fixo são usados pela IA (ex.: peças só de homens/mulheres, Reprocesso sempre com a mesma pessoa).
            </p>
            {pessoas.map((p0) => {
              const p = editando[p0.id] ? { ...p0, ...editando[p0.id] } : p0;
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2 bg-muted/50 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-primary/60 flex-shrink-0" />
                  <NomeEditavel nome={p.nome} podeEditar={isAdmin} className="flex-1 min-w-[8rem]" onSalvar={async (v) => { await base44.functions.renomearPessoa(p.id, v); await onRefresh(); }} />
                  <label className="flex items-center gap-1 text-xs text-foreground/70">
                    Sexo
                    <select
                      value={p.sexo || ''}
                      disabled={!isAdmin}
                      onChange={(e) => salvarCampo(p0, 'sexo', e.target.value)}
                      className="h-8 text-xs border border-border rounded-md bg-background px-1.5 disabled:opacity-60"
                    >
                      <option value="">—</option>
                      <option value="M">Masculino</option>
                      <option value="F">Feminino</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1 text-xs text-foreground/70">
                    Fixo em
                    <select
                      value={p.fixo_em || ''}
                      disabled={!isAdmin}
                      onChange={(e) => salvarCampo(p0, 'fixo_em', e.target.value)}
                      className="h-8 text-xs border border-border rounded-md bg-background px-1.5 max-w-[9rem] disabled:opacity-60"
                    >
                      <option value="">Não (rodízio)</option>
                      {p.fixo_em && !carnes.some((c) => c.nome === p.fixo_em) && (
                        <option value={p.fixo_em}>{p.fixo_em} (não cadastrado)</option>
                      )}
                      {carnes.map((c) => (
                        <option key={c.id} value={c.nome}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={apagando === p.id}
                      onClick={() => apagarPessoa(p0)}
                      className="h-8 px-2 text-destructive hover:text-destructive"
                      aria-label={`Apagar ${p.nome}`}
                    >
                      <Trash2 className="w-4 h-4 mr-1" /> {apagando === p.id ? 'Apagando...' : 'Apagar'}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
