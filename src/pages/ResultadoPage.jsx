import { useEscala } from '@/lib/EscalaContext';
import ResultadoFinal from '../components/escala/ResultadoFinal';

export default function ResultadoPage() {
  const { pessoas, carnes } = useEscala();
  return <ResultadoFinal pessoas={pessoas} carnes={carnes} />;
}
