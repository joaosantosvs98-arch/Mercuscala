import { useEscala } from '@/lib/EscalaContext';
import EscalaAutomatica from '../components/escala/EscalaAutomatica';

export default function AutoPage() {
  const { pessoas, carnes } = useEscala();
  return <EscalaAutomatica pessoas={pessoas} carnes={carnes} />;
}
