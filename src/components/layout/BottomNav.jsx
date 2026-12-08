import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Users, Beef, ClipboardList, LayoutList, Settings, History, FileText } from 'lucide-react';

const TABS = [
  { path: '/escala', icon: Users, label: 'Escala' },
  { path: '/carnes', icon: Beef, label: 'Carnes' },
  { path: '/atribuir', icon: ClipboardList, label: 'Atribuir' },
  { path: '/resultado', icon: LayoutList, label: 'Resultado' },
  { path: '/historico', icon: History, label: 'Histórico' },
  { path: '/relatorio', icon: FileText, label: 'Relatório' },
  { path: '/config', icon: Settings, label: 'Config' },
];

export default function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="max-w-3xl mx-auto flex">
        {TABS.map(({ path, icon: Icon, label }) => {
          const active = pathname === path;
          return (
            <Link
              key={path}
              to={path}
              onClick={active ? (e) => { e.preventDefault(); navigate(path, { replace: true }); } : undefined}
              className={`flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-xs font-medium transition-colors select-none ${
                active ? 'text-primary' : 'text-muted-foreground'
              }`}
            >
              <Icon className={`w-5 h-5 transition-transform ${active ? 'scale-110' : ''}`} />
              <span className="text-[10px]">{label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}