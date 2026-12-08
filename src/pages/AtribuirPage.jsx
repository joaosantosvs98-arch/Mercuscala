import { useEscala } from '@/lib/EscalaContext';
import AtribuirCarnes from '../components/escala/AtribuirCarnes.jsx';

export default function AtribuirPage(){
  const { pessoas, carnes, carregar } = useEscala();
  return <AtribuirCarnes pessoas={pessoas} carnes={carnes} onRefresh={carregar} />;
}
