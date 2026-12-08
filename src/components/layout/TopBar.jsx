import { useLocation, useNavigate } from 'react-router-dom';
import { Beef, ChevronLeft } from 'lucide-react';

const TITLES = {
  '/escala': 'Escala',
  '/carnes': 'Carnes',
  '/atribuir': 'Atribuir',
  '/auto': 'Automático',
  '/resultado': 'Resultado',
  '/historico': 'Histórico',
  '/config': 'Configurações',
};

const ROOT_ROUTES = new Set(Object.keys(TITLES));

export default function TopBar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const title = TITLES[pathname] || 'Escala de Embaladores';
  const isRoot = ROOT_ROUTES.has(pathname);

  return (
    <div className="sticky top-0 z-40 bg-card border-b border-border" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="max-w-3xl mx-auto px-4 flex items-center gap-2 h-14">
        {!isRoot ? (
          <button
            onClick={() => navigate(-1)}
            className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-muted transition-colors -ml-2 flex-shrink-0"
            aria-label="Voltar"
          >
            <ChevronLeft className="w-5 h-5 text-foreground" />
          </button>
        ) : (
          <img src="/logo.png" alt="Mercúrio" className="h-8 w-auto object-contain flex-shrink-0" />
        )}
        <h1 className="text-base font-bold text-foreground">{title}</h1>
      </div>
    </div>
  );
}