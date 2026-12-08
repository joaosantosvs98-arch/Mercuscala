import { useState } from 'react';
import { Pencil, Check, X } from 'lucide-react';
import { toast } from 'sonner';

// Nome com lápis para editar. onSalvar(novoNome) deve lançar erro em caso de falha.
export default function NomeEditavel({ nome, podeEditar, onSalvar, className = '' }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(nome);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    const v = valor.trim();
    if (!v) return toast.error('O nome não pode ficar vazio.');
    if (v === nome) return setEditando(false);
    setSalvando(true);
    try {
      await onSalvar(v);
      toast.success('Nome atualizado!');
      setEditando(false);
    } catch (e) {
      toast.error(e?.message?.includes('Já existe') ? e.message : 'Erro ao renomear. ' + (e?.message || ''));
    }
    setSalvando(false);
  };

  if (!editando) {
    return (
      <span className={`flex items-center gap-1 min-w-0 ${className}`}>
        <span className="text-sm font-medium truncate">{nome}</span>
        {podeEditar && (
          <button type="button" onClick={() => { setValor(nome); setEditando(true); }}
            className="w-9 h-9 flex-shrink-0 flex items-center justify-center text-muted-foreground hover:text-primary"
            aria-label="Editar nome" title="Editar nome">
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </span>
    );
  }
  return (
    <span className={`flex items-center gap-1 min-w-0 ${className}`}>
      <input autoFocus value={valor} onChange={(e) => setValor(e.target.value)} disabled={salvando}
        onKeyDown={(e) => { if (e.key === 'Enter') salvar(); if (e.key === 'Escape') setEditando(false); }}
        className="h-9 min-w-0 flex-1 text-sm border border-primary rounded-md bg-background px-2" />
      <button type="button" onClick={salvar} disabled={salvando} aria-label="Salvar"
        className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Check className="w-4 h-4" />
      </button>
      <button type="button" onClick={() => setEditando(false)} disabled={salvando} aria-label="Cancelar"
        className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-md border border-border">
        <X className="w-4 h-4" />
      </button>
    </span>
  );
}
