// NOTE (assembly): lines 1–40 of Home.jsx were never captured (only lines 41–114 exist).
// The block down to the "captured from line 41" marker is a RECONSTRUCTION based on what lines
// 41–114 use. Home.jsx is NOT routed in App.jsx (the app uses AppLayout + the *Page.jsx routes),
// so this file is not part of the running app. Verify against the Base44 editor before relying on it.
import { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/supabaseClient';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Beef, Users, ClipboardList, CalendarDays, LayoutList, Settings } from 'lucide-react';
import ImportarPessoas from '../components/escala/ImportarPessoas';
import GerenciarCarnes from '../components/escala/GerenciarCarnes';
import AtribuirCarnes from '../components/escala/AtribuirCarnes';
import EscalaAutomatica from '../components/escala/EscalaAutomatica';
import ResultadoFinal from '../components/escala/ResultadoFinal';
import Configuracoes from '../components/escala/Configuracoes';
import usePullToRefresh from '@/hooks/usePullToRefresh';

export default function Home() {
  const [pessoas, setPessoas] = useState([]);
  const [carnes, setCarnes] = useState([]);
  const [loading, setLoading] = useState(true);

  const carregar = useCallback(async () => {
    const [p, c] = await Promise.all([base44.entities.Pessoa.list(), base44.entities.TipoCarne.list()]);
    setPessoas(p);
    setCarnes(c);
    setLoading(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const { pulling, progress } = usePullToRefresh(carregar);

  return (
    <div className="min-h-screen bg-background">
      {progress > 0 && (
        <div className="flex justify-center overflow-hidden" style={{ height: `${progress * 40}px` }}>
          <div className="flex items-center justify-center" style={{ opacity: progress }}>
            {/* ---- captured from line 41 ---- */}

            <div
              className={`w-4 h-4 border-2 border-primary border-t-transparent rounded-full ${pulling ? 'animate-spin' : ''}`}
            />
          </div>
        </div>
      )}

      {/* Header */}
      <div className="border-b border-border bg-card">
        <div className="max-w-3xl mx-auto px-4 py-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <Beef className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Escala de embaladores</h1>
              <p className="text-xs text-muted-foreground">Atribua carnes para cada pessoa da escala</p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-7 h-7 border-4 border-border border-t-primary rounded-full animate-spin" />
          </div>
        ) : (
          <Tabs defaultValue="escala">
            <TabsList className="w-full mb-6 grid grid-cols-6">
              <TabsTrigger value="escala" className="flex items-center gap-1.5 text-xs">
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Escala</span>
              </TabsTrigger>
              <TabsTrigger value="carnes" className="flex items-center gap-1.5 text-xs">
                <Beef className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Carnes</span>
              </TabsTrigger>
              <TabsTrigger value="atribuir" className="flex items-center gap-1.5 text-xs">
                <ClipboardList className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Atribuir</span>
              </TabsTrigger>
              <TabsTrigger value="automatica" className="flex items-center gap-1.5 text-xs">
                <CalendarDays className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Auto</span>
              </TabsTrigger>
              <TabsTrigger value="resultado" className="flex items-center gap-1.5 text-xs">
                <LayoutList className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Resultado</span>
              </TabsTrigger>
              <TabsTrigger value="config" className="flex items-center gap-1.5 text-xs">
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Config</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="escala">
              <ImportarPessoas pessoas={pessoas} onRefresh={carregar} />
            </TabsContent>
            <TabsContent value="carnes">
              <GerenciarCarnes carnes={carnes} onRefresh={carregar} />
            </TabsContent>
            <TabsContent value="atribuir">
              <AtribuirCarnes pessoas={pessoas} carnes={carnes} onRefresh={carregar} />
            </TabsContent>
            <TabsContent value="automatica">
              <EscalaAutomatica pessoas={pessoas} carnes={carnes} />
            </TabsContent>
            <TabsContent value="resultado">
              <ResultadoFinal pessoas={pessoas} carnes={carnes} />
            </TabsContent>
            <TabsContent value="config">
              <Configuracoes />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}
