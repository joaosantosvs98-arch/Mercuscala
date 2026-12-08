import { useEscala } from '@/lib/EscalaContext';
import GerenciarCarnes from '../components/escala/GerenciarCarnes.jsx';

export default function CarnesPage() {
  const { carnes, carregar } = useEscala();
  return <GerenciarCarnes carnes={carnes} onRefresh={carregar} />;
}
