import { Toaster } from "@/components/ui/toaster"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import AppLayout from './components/layout/AppLayout';
import EscalaPage from './pages/EscalaPage';
import CarnesPage from './pages/CarnesPage';
import AtribuirPage from './pages/AtribuirPage';
import AutoPage from './pages/AutoPage';
import HistoricoPage from './pages/HistoricoPage';
import RelatorioPage from './pages/RelatorioPage';
import ResultadoPage from './pages/ResultadoPage';
import ConfigPage from './pages/ConfigPage';
import LoginPage from './pages/LoginPage';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated } = useAuth();
  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }
  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    }
  }
  // Sem sessão no Supabase: mostra a tela de login (antes: redirect para o login do Base44)
  if (!isAuthenticated) {
    return <LoginPage />;
  }
  // Render the main app
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/escala" replace />} />
      <Route element={<AppLayout />}>
        <Route path="/escala" element={<EscalaPage />} />
        <Route path="/carnes" element={<CarnesPage />} />
        <Route path="/atribuir" element={<AtribuirPage />} />
        <Route path="/auto" element={<AutoPage />} />
        <Route path="/resultado" element={<ResultadoPage />} />
        <Route path="/historico" element={<HistoricoPage />} />
        <Route path="/relatorio" element={<RelatorioPage />} />
        <Route path="/config" element={<ConfigPage />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <AuthenticatedApp />
        </Router>
        <Toaster />
        <SonnerToaster position="bottom-center" richColors />
      </QueryClientProvider>
    </AuthProvider>
  )
}
export default App
