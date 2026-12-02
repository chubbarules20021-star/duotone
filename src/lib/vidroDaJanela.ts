/**
 * O vidro do Windows na janela do PC (1/12, o C4 do PLANO-FEEDBACK; a maquete é a
 * `docs/janela-do-pc-maquete.html`). O João escolheu: "Window effect" (Off / Mica /
 * Acrylic) e a força da camada por cima do vidro, com o Off de origem.
 *
 * - **Off é o de hoje, igual**: a janela opaca e a superfície a 72% (o "Default" da
 *   opção antiga, que ia de 95 a 35% sobre um fundo quase preto e não se notava).
 * - **Com vidro**: o Windows pinta o material (desktop/src/vidro.rs), a página deixa
 *   de pintar o fundo, e a força é a opacidade do que fica por cima dele: a
 *   superfície escura, ou a cor da música quando ela enche a janela.
 * - **É do aparelho**: um Windows 10 não tem o Mica de um 11. As duas chaves ficam
 *   fora da conta (`lib/prefsFusao.ts`).
 *
 * Sem imports: `scripts/test-vidro-da-janela.ts`.
 */

export type EfeitoDaJanela = 'off' | 'mica' | 'acrylic';

export const CHAVE_DO_EFEITO = 'pref:efeitoDaJanela';
export const CHAVE_DA_FORCA = 'pref:forcaDaJanela';
/**
 * O vidro estava à vista da última vez (fora do `pref:`, não vai para a conta): a casca
 * lê-o antes do primeiro desenho, para a janela não abrir opaca e passar a vidro.
 */
export const CHAVE_DO_VIDRO_NA_PAGINA = 'duotone:vidroNaPagina';

/** A força, da mais opaca para a mais transparente (os valores da maquete). */
export const FORCAS: readonly (readonly [string, string])[] = [
  ['0.92', 'Solid'],
  ['0.8', 'Default'],
  ['0.65', 'Translucent'],
  ['0.5', 'Clear'],
];
export const FORCA_DE_ORIGEM = 0.8;

/** Sem vidro, a superfície de sempre. */
export const SUPERFICIE_SEM_VIDRO = 0.72;

export const FRASES_DO_VIDRO = {
  efeito: 'Let Windows show through the app. Mica tints it with your wallpaper; Acrylic blurs whatever is behind it.',
  soAcrylic: 'Let Windows show through the app: Acrylic blurs whatever is behind it.',
  reiniciar: 'Restart Duotone to turn it on.',
  forca: 'Lighter settings show more of your desktop, and small text gets harder to read.',
} as const;

export function lerEfeito(v: unknown): EfeitoDaJanela {
  return v === 'mica' || v === 'acrylic' ? v : 'off';
}

/** Só uma das quatro; outra coisa é a de origem. */
export function lerForca(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return FORCAS.some(([f]) => Number(f) === n) ? n : FORCA_DE_ORIGEM;
}

/** As escolhas da linha "Window effect": o Off sempre, e só o que este Windows tem. */
export function opcoesDoEfeito(suportados: readonly string[]): [string, string][] {
  const fora: [string, string][] = [['off', 'Off']];
  if (suportados.includes('mica')) fora.push(['mica', 'Mica']);
  if (suportados.includes('acrylic')) fora.push(['acrylic', 'Acrylic']);
  return fora;
}

/**
 * O que a casca pinta: se a página larga o fundo (`vidro`), e a opacidade da
 * superfície e da cor da música por cima dele. Só há vidro quando o efeito está
 * ligado E a janela o mostra (nasceu transparente); senão é o de hoje.
 */
export function camadas(efeito: EfeitoDaJanela, forca: number, janelaTransparente: boolean): {
  vidro: boolean; superficie: number; capa: number;
} {
  if (efeito === 'off' || !janelaTransparente) return { vidro: false, superficie: SUPERFICIE_SEM_VIDRO, capa: 1 };
  const f = lerForca(forca);
  return { vidro: true, superficie: f, capa: f };
}
