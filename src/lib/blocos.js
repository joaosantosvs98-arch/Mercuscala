// Rodízio de blocos de 3 dias úteis (pedido do chefe, vale a partir de
// segunda 21/12/2026): Seg–Qua, Qui–Sex–Seg, Ter–Qua–Qui, Sex–Seg–Ter,
// Qua–Qui–Sex, e volta. Fim de semana não conta. Antes dessa data valia
// o modelo antigo (Seg–Qua até 12h / Qua 13:30–Sex), que fica no histórico.
export const INICIO_RODIZIO = '2026-12-21';
export const AVISO_TROCA =
  'A escala roda em blocos de 3 dias úteis: Seg–Qua, Qui–Seg, Ter–Qui, Sex–Ter, Qua–Sex…';

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function somaDiasISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function diaSemana(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function ehDiaUtil(iso) {
  const ds = diaSemana(iso);
  return ds >= 1 && ds <= 5;
}

// Avança n dias úteis a partir de iso (n=0 devolve o próprio dia,
// ajustado para o próximo dia útil se cair no fim de semana).
export function adicionarDiasUteis(iso, n) {
  let atual = iso;
  const passo = n < 0 ? -1 : 1;
  while (!ehDiaUtil(atual)) atual = somaDiasISO(atual, passo);
  let restantes = Math.abs(n);
  while (restantes > 0) {
    atual = somaDiasISO(atual, passo);
    if (ehDiaUtil(atual)) restantes -= 1;
  }
  return atual;
}

export function fmtDia(iso) {
  const [, m, d] = iso.split('-');
  return `${DIAS_SEMANA[diaSemana(iso)]} ${d}/${m}`;
}

// Os dois blocos mostrados na tela a partir da data de início escolhida:
// bloco 1 = 3 dias úteis, bloco 2 = os 3 dias úteis seguintes.
export function blocosAPartir(inicio) {
  const ini1 = adicionarDiasUteis(inicio, 0);
  const fim1 = adicionarDiasUteis(ini1, 2);
  const ini2 = adicionarDiasUteis(fim1, 1);
  const fim2 = adicionarDiasUteis(ini2, 2);
  return {
    ini1,
    fim1,
    ini2,
    fim2,
    label1: `${fmtDia(ini1)} – ${fmtDia(fim1)}`,
    label2: `${fmtDia(ini2)} – ${fmtDia(fim2)}`,
  };
}

// Início do bloco vigente numa data, contando do início do rodízio.
// Antes do rodízio começar, devolve o próprio início (21/12/2026).
export function inicioBlocoAtual(hojeISO) {
  if (hojeISO < INICIO_RODIZIO) return INICIO_RODIZIO;
  let diasUteis = 0;
  let atual = INICIO_RODIZIO;
  while (atual < hojeISO) {
    atual = somaDiasISO(atual, 1);
    if (ehDiaUtil(atual)) diasUteis += 1;
  }
  const bloco = Math.floor(diasUteis / 3);
  return adicionarDiasUteis(INICIO_RODIZIO, bloco * 3);
}

export function hojeISO() {
  const agora = new Date();
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
