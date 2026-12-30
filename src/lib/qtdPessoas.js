// Quantidade de pessoas por corte (1, 2 ou 3), guardada numa linha própria
// da tabela de regras (me_regras_escala), com marcador no texto, para não
// mexer no schema. A linha de regras da IA é a primeira (created_date) e
// continua sendo a que ConfigIA/Atribuir leem com limit 1.
import { base44 } from '@/api/supabaseClient';

const MARCADOR = '__qtd_pessoas__:';

export async function carregarQtdPessoas() {
  try {
    const linhas = await base44.entities.RegrasEscala.list('created_date');
    const linha = (linhas || []).find((l) => (l.texto || '').startsWith(MARCADOR));
    if (!linha) return {};
    const mapa = JSON.parse(linha.texto.slice(MARCADOR.length));
    return mapa && typeof mapa === 'object' ? mapa : {};
  } catch {
    return {};
  }
}

export async function salvarQtdPessoas(mapa) {
  const linhas = await base44.entities.RegrasEscala.list('created_date');
  // Garante que a primeira linha seja a de regras da IA, nunca a de quantidades.
  if (!linhas || linhas.length === 0) {
    await base44.entities.RegrasEscala.create({ texto: '' });
  }
  const texto = MARCADOR + JSON.stringify(mapa);
  const linha = (linhas || []).find((l) => (l.texto || '').startsWith(MARCADOR));
  if (linha) await base44.entities.RegrasEscala.update(linha.id, { texto });
  else await base44.entities.RegrasEscala.create({ texto });
}
