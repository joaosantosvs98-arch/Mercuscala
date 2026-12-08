import { useState } from 'react';
import { base44 } from '@/api/supabaseClient';
import { Button } from '@/components/ui/button';
import { Trash2, LogOut, User } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import ConfigIA from './ConfigIA';
export default function Configuracoes() {
  const { user } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const handleDeleteAccount = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    await base44.entities.User.delete(user.id);
    base44.auth.logout();
  };
  return (
    <div className="space-y-4">
      {/* Profile */}
      <div className="bg-card border border-border rounded-2xl p-5">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg">
            {user?.full_name?.charAt(0)?.toUpperCase() || <User className="w-5 h-5" />}
          </div>
          <div>
            <p className="font-semibold text-foreground">{user?.full_name || '—'}</p>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
          </div>
        </div>
      </div>
      {/* Escala com IA */}
      <ConfigIA />
      {/* Actions */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden divide-y divide-border">
        <button
          onClick={() => base44.auth.logout()}
          className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-muted/40 transition-colors"
        >
          <LogOut className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-medium">Sair da conta</span>
        </button>
      </div>
      {/* Danger Zone */}
      <div className="bg-card border border-destructive/30 rounded-2xl p-5">
        <p className="text-xs font-semibold text-destructive uppercase tracking-wider mb-3">Zona de Perigo</p>
        {!confirming ? (
          <Button
            variant="outline"
            size="sm"
            className="border-destructive/50 text-destructive hover:bg-destructive hover:text-white"
            onClick={() => setConfirming(true)}
          >
            <Trash2 className="w-4 h-4 mr-2" /> Excluir minha conta
          </Button>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Tem certeza? Esta ação é irreversível.</p>
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" onClick={handleDeleteAccount} disabled={deleting}>
                {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
