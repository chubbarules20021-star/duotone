/**
 * As medidas do Now Playing do iPhone que a prévia da Customise também desenha
 * (D da análise do iPhone de 28/11). Viviam soltas no `PlayerRoot` e copiadas na
 * prévia, e a prévia ficava para trás de cada vez que o leitor mudava. Agora as
 * duas leem daqui.
 */

/**
 * A margem lateral da capa (os dois lados juntos). Eram 64; num iPhone é a
 * largura que manda (W − 48 contra H × 0,42), e por isso este número é, na
 * prática, o tamanho da capa.
 */
export const MARGEM_DA_CAPA = 48;

/** O teto da capa, em fração da altura do ecrã (os ecrãs baixos). */
export const TETO_DA_CAPA = 0.42;

/** Os cantos da capa plana (Simple) e da sua sombra. */
export const RAIO_DA_CAPA = 20;

/** O lado do play, o alvo principal do ecrã (eram 54). */
export const LADO_DO_PLAY = 62;
