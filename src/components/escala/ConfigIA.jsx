import { useEffect, useState } from 'react';
import { base44 } from '@/api/supabaseClient';
import { useEscala } from '@/lib/EscalaContext';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Ban, Lock, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

// Configurações usadas pelo "Gerar com IA": incompatibilidades (intriga) e regras extras em texto livre.
export default function ConfigIA() {
  const { pessoas } = useEscala();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [incomp, setIncomp] = useState([]);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [motivo, setMotivo] = useState('');
  const [regra, setRegra] = useState(null); // linha de regras_escala
  const [texto, setTexto] = useState('');
  const [salvandoRegra, setSalvandoRegra] = useState(false);
  const [diasTrava, setDiasTrava] = useState('20');
  const [salvandoTrava, setSalvandoTrava] = useState(false);

  const carregar = async () => {
    const [i, r] = await Promise.all([
      base44.entities.Incompatibilidade.list('created_date'),
      base44.entities.RegrasEscala.list('created_date', 1),
    ]);
    setIncomp(i);
    setRegra(r[0] || null);
    setTexto(r[0]?.texto || '');
    setDiasTrava(String(r[0]?.dias_trava ?? 20));
  };
  useEffect(() => {
    carregar().catch(() => toast.error('Erro ao carregar as configurações da IA.'));
  }, []);

  const adicionar = async () => {
    if (!a || !b) return toast.error('Escolha as duas pessoas.');
    if (a === b) return toast.error('Escolha duas pessoas diferentes.');
    const existe = incomp.some((x) => (x.pessoa_a === a && x.pessoa_b === b) || (x.pessoa_a === b && x.pessoa_b === a));
    if (existe) return toast.error('Essa dupla já está cadastrada.');
    try {
      await base44.entities.Incompatibilidade.create({ pessoa_a: a, pessoa_b: b, motivo: motivo.trim() || null });
      setA('');
      setB('');
      setMotivo('');
      toast.success('Incompatibilidade adicionada!');
      carregar();
    } catch {
      toast.error('Erro ao salvar. Verifique se você tem permissão de admin.');
    }
  };
  const remover = async (id) => {
    try {
      await base44.entities.Incompatibilidade.delete(id);
      setIncomp((prev) => prev.filter((x) => x.id !== id));
    } catch {
      toast.error('Erro ao remover. Verifique se você tem permissão de admin.');
    }
  };
  const salvarTrava = async () => {
    const n = parseInt(diasTrava, 10);
    if (!Number.isFinite(n) || n < 0 || n > 365) return toast.error('Informe de 0 a 365 dias.');
    setSalvandoTrava(true);
    try {
      if (regra) setRegra(await base44.entities.RegrasEscala.update(regra.id, { dias_trava: n }) || { ...regra, dias_trava: n });
      else setRegra(await base44.entities.RegrasEscala.create({ texto: texto || '', dias_trava: n }));
      toast.success(n === 0 ? 'Trava desligada.' : `Trava salva: ${n} dias.`);
    } catch {
      toast.error('Erro ao salvar. Verifique se você tem permissão de admin.');
    }
    setSalvandoTrava(false);
  };
  const salvarRegras = async () => {
    setSalvandoRegra(true);
    try {
      if (regra) await base44.entities.RegrasEscala.update(regra.id, { texto });
      else setRegra(await base44.entities.RegrasEscala.create({ texto }));
      toast.success('Regras salvas!');
    } catch {
      toast.error('Erro ao salvar. Verifique se você tem permissão de admin.');
    }
    setSalvandoRegra(false);
  };

  const selectCls = 'h-9 text-sm border border-border rounded-md bg-background px-2 flex-1 min-w-[8rem]';
  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Ban className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Quem não pode trabalhar junto</h3>
            <p className="text-xs text-muted-foreground">A IA nunca coloca essas duplas na mesma peça e turno.</p>
          </div>
        </div>
        {isAdmin && (
          <div className="space-y-2 mb-4">
            <div className="flex flex-wrap gap-2">
              <select value={a} onChange={(e) => setA(e.target.value)} className={selectCls}>
                <option value="">Pessoa 1</option>
                {pessoas.map((p) => (
                  <option key={p.id} value={p.nome}>
                    {p.nome}
                  </option>
                ))}
              </select>
              <select value={b} onChange={(e) => setB(e.target.value)} className={selectCls}>
                <option value="">Pessoa 2</option>
                {pessoas.map((p) => (
                  <option key={p.id} value={p.nome}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Motivo (opcional, ex.: intriga)"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && adicionar()}
              />
              <Button onClick={adicionar} className="min-h-[40px] px-3">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
        {incomp.length === 0 ? (
          <p className="text-center text-muted-foreground py-3 text-sm">Nenhuma incompatibilidade cadastrada</p>
        ) : (
          <div className="space-y-1.5">
            {incomp.map((x) => (
              <div key={x.id} className="flex items-center justify-between gap-2 px-3 bg-muted/40 rounded-xl min-h-[44px]">
                <span className="text-sm">
                  <strong>{x.pessoa_a}</strong> × <strong>{x.pessoa_b}</strong>
                  {x.motivo && <span className="text-xs text-muted-foreground"> — {x.motivo}</span>}
                </span>
                {isAdmin && (
                  <button
                    onClick={() => remover(x.id)}
                    className="w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-destructive"
                    aria-label="Remover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-card border border-border rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Lock className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Trava de repetição</h3>
            <p className="text-xs text-muted-foreground">
              Quantos dias uma pessoa fica travada antes de voltar para a mesma peça. Use 0 para desligar.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input type="number" inputMode="numeric" min={0} max={365} value={diasTrava} disabled={!isAdmin}
            onChange={(e) => setDiasTrava(e.target.value)}
            className="h-11 w-24 text-base text-center border border-border rounded-lg bg-background disabled:opacity-60" />
          <span className="text-sm text-muted-foreground">dias</span>
          {isAdmin && (
            <Button onClick={salvarTrava} disabled={salvandoTrava} size="sm" className="ml-auto min-h-[44px]">
              <Save className="w-4 h-4 mr-1.5" /> {salvandoTrava ? 'Salvando...' : 'Salvar'}
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Regras extras para a IA</h3>
            <p className="text-xs text-muted-foreground">
              Escreva do seu jeito. Sexo, incompatibilidades e posto fixo já são regras obrigatórias.
            </p>
          </div>
        </div>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={!isAdmin}
          rows={5}
          placeholder={'Ex.: Picanha precisa de pelo menos 3 pessoas.\nFulano está aprendendo, colocar junto com alguém experiente.'}
          className="w-full text-sm border border-border rounded-lg bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
        />
        {isAdmin && (
          <Button onClick={salvarRegras} disabled={salvandoRegra} size="sm" className="mt-2">
            <Save className="w-4 h-4 mr-1.5" /> {salvandoRegra ? 'Salvando...' : 'Salvar regras'}
          </Button>
        )}
      </div>
    </div>
  );
}
