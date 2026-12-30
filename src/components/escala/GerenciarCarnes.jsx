import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { base44 } from '@/api/supabaseClient';
import { Beef, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import NomeEditavel from './NomeEditavel';
import { useAuth } from '@/lib/AuthContext';
import { carregarQtdPessoas, salvarQtdPessoas } from '@/lib/qtdPessoas';
const QUEM_EMBALA = [
  { v: 'ambos', label: 'Homens e mulheres' },
  { v: 'homens', label: 'Só homens' },
  { v: 'mulheres', label: 'Só mulheres' },
];
const CORES = ['#dc2626', '#ea580c', '#d97706', '#65a30d', '#0891b2', '#7c3aed', '#db2777', '#0f766e'];
export default function GerenciarCarnes({ carnes: carnesInit, onRefresh }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [novo, setNovo] = useState('');
  const [corSelecionada, setCorSelecionada] = useState(CORES[0]);
  const [carnes, setCarnes] = useState(carnesInit);
  const [adding, setAdding] = useState(false);
  const [quemNovo, setQuemNovo] = useState('ambos');
  const [grupoNovo, setGrupoNovo] = useState('Traseiro');

  const [qtdPessoas, setQtdPessoas] = useState({});

  // Sync when parent refreshes
  useEffect(() => {
    setCarnes(carnesInit);
  }, [carnesInit]);

  useEffect(() => { carregarQtdPessoas().then(setQtdPessoas); }, []);

  const mudarQtdPessoas = async (carne, valor) => {
    const mapa = { ...qtdPessoas, [carne.nome]: valor };
    if (valor === 1) delete mapa[carne.nome];
    setQtdPessoas(mapa);
    try {
      await salvarQtdPessoas(mapa);
      toast.success(`${carne.nome}: ${valor} pessoa(s) na sugestão do bloco.`);
    } catch {
      toast.error('Erro ao salvar a quantidade. Verifique se você tem permissão de admin.');
      carregarQtdPessoas().then(setQtdPessoas);
    }
  };

  const adicionar = async () => {
    if (!novo.trim()) return;
    const optimistic = { id: `tmp-${Date.now()}`, nome: novo.trim(), cor: corSelecionada, quem_embala: quemNovo, descricao: grupoNovo };
    setCarnes((prev) => [...prev, optimistic]);
    setAdding(true);
    const nome = novo.trim();
    setNovo('');
    try {
      await base44.entities.TipoCarne.create({ nome, cor: corSelecionada, quem_embala: quemNovo, descricao: grupoNovo });
      toast.success('Carne adicionada!');
    } catch {
      setCarnes((prev) => prev.filter((c) => c.id !== optimistic.id));
      toast.error('Erro ao adicionar carne. Verifique se você tem permissão de admin.');
    }
    setAdding(false);
    onRefresh();
  };

  const mudarQuemEmbala = async (carne, valor) => {
    const anterior = carne.quem_embala;
    setCarnes((prev) => prev.map((c) => (c.id === carne.id ? { ...c, quem_embala: valor } : c)));
    try {
      await base44.entities.TipoCarne.update(carne.id, { quem_embala: valor });
      onRefresh();
    } catch {
      setCarnes((prev) => prev.map((c) => (c.id === carne.id ? { ...c, quem_embala: anterior } : c)));
      toast.error('Erro ao salvar. Verifique se você tem permissão de admin.');
    }
  };

  const remover = (id) => {
    setCarnes((prev) => prev.filter((c) => c.id !== id));
    base44.entities.TipoCarne.delete(id).then(onRefresh);
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Plus className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Adicionar Tipo de Carne</h3>
            <p className="text-xs text-muted-foreground">Escolha o nome e o grupo: Traseiro, Dianteiro ou Outros</p>
          </div>
        </div>
        <div className="flex gap-2 mb-4">
          <Input
            placeholder="Nome da carne"
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && adicionar()}
          />
          <Button onClick={adicionar} disabled={!novo.trim() || adding} className="min-h-[44px] px-4">
            <Plus className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex gap-2 mb-3">
          {['Traseiro', 'Dianteiro', 'Outros'].map((g) => (
            <button key={g} type="button" onClick={() => setGrupoNovo(g)}
              className={`flex-1 min-h-[44px] rounded-xl border text-sm font-semibold ${grupoNovo === g ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground'}`}>{g}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 mb-4">
          <label className="text-xs text-foreground/70">Quem embala</label>
          <select
            value={quemNovo}
            onChange={(e) => setQuemNovo(e.target.value)}
            className="h-9 text-sm border border-border rounded-md bg-background px-2"
          >
            {QUEM_EMBALA.map((q) => (
              <option key={q.v} value={q.v}>
                {q.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-1 flex-wrap">
          {CORES.map((c) => (
            <button
              key={c}
              onClick={() => setCorSelecionada(c)}
              className="flex items-center justify-center rounded-full transition-all"
              style={{
                backgroundColor: c,
                width: 44,
                height: 44,
                outline: corSelecionada === c ? `3px solid ${c}` : 'none',
                outlineOffset: 2,
                opacity: corSelecionada === c ? 1 : 0.6,
              }}
            />
          ))}
        </div>
      </div>
      <div className="bg-card border border-border rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Beef className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Tipos de Carne</h3>
            <p className="text-xs text-muted-foreground">{carnes.length} tipo(s)</p>
          </div>
        </div>
        {carnes.length === 0 ? (
          <p className="text-center text-muted-foreground py-6 text-sm">Nenhuma carne cadastrada</p>
        ) : (
          <div className="space-y-2">
            {carnes.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-4 bg-muted/40 rounded-xl min-h-[44px]">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: c.cor || '#888' }} />
                  <NomeEditavel nome={c.nome} podeEditar={isAdmin && !String(c.id).startsWith('tmp-')} onSalvar={async (v) => { await base44.functions.renomearCarne(c.id, v); setCarnes((prev) => prev.map((x) => (x.id === c.id ? { ...x, nome: v } : x))); await onRefresh(); }} />
                  <select value={c.descricao || 'Outros'} aria-label="Grupo"
                    onChange={async (e) => { const v = e.target.value; setCarnes((prev) => prev.map((x) => (x.id === c.id ? { ...x, descricao: v } : x))); try { await base44.entities.TipoCarne.update(c.id, { descricao: v }); } catch { toast.error('Erro ao mudar o grupo.'); } onRefresh(); }}
                    className="ml-2 h-8 text-xs border border-border rounded-md bg-background px-1">
                    <option>Traseiro</option><option>Dianteiro</option><option>Outros</option>
                  </select>
                </div>
                <div className="flex items-center gap-1">
                <select
                  value={qtdPessoas[c.nome] || 1}
                  onChange={(e) => mudarQtdPessoas(c, Number(e.target.value))}
                  disabled={String(c.id).startsWith('tmp-')}
                  title="Quantas pessoas neste corte na sugestão do bloco"
                  aria-label="Pessoas neste corte"
                  className="h-8 text-xs border border-border rounded-md bg-background px-1.5"
                >
                  <option value={1}>1 pessoa</option>
                  <option value={2}>2 pessoas</option>
                  <option value={3}>3 pessoas</option>
                </select>
                <select
                  value={c.quem_embala || 'ambos'}
                  onChange={(e) => mudarQuemEmbala(c, e.target.value)}
                  disabled={String(c.id).startsWith('tmp-')}
                  title="Quem embala esta peça"
                  className="h-8 text-xs border border-border rounded-md bg-background px-1.5"
                >
                  {QUEM_EMBALA.map((q) => (
                    <option key={q.v} value={q.v}>
                      {q.label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => remover(c.id)}
                  className="w-11 h-11 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors"
                  aria-label="Remover"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
