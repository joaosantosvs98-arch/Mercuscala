import { useEscala } from '@/lib/EscalaContext';
import ImportarPessoas from '../components/escala/ImportarPessoas';

export default function EscalaPage() {
  const { pessoas, carnes, carregar } = useEscala();
  return <ImportarPessoas pessoas={pessoas} carnes={carnes} onRefresh={carregar} />;
}
