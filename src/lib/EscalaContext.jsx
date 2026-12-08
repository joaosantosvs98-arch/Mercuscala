import { createContext, useContext, useEffect, useState } from 'react';
import { base44 } from '@/api/supabaseClient';
const EscalaContext = createContext(null);
export function EscalaProvider({ children }) {
  const [pessoas, setPessoas] = useState([]);
  const [carnes, setCarnes] = useState([]);
  const [loading, setLoading] = useState(true);
  const carregar = async () => {
    const [p, c] = await Promise.all([
      base44.entities.Pessoa.list(),
      base44.entities.TipoCarne.list()
    ]);
    setPessoas(p);
    setCarnes(c);
    setLoading(false);
  };
  useEffect(() => { carregar(); }, []);
  return (
    <EscalaContext.Provider value={{ pessoas, carnes, loading, carregar }}>
      {children}
    </EscalaContext.Provider>
  );
}
export function useEscala() {
  return useContext(EscalaContext);
}
