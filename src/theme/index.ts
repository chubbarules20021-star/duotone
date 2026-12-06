import { Platform } from 'react-native';

export const colors = {
  bg: '#101010',
  surface: '#1C1C1C',
  surfaceHigh: '#292929',
  surfacePressed: '#353535',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.14)',

  text: '#F5F5F5',
  // O branco e o preto são os do PC (A7, 1/11). O branco é um pouco menos forte
  // do que o de antes, por isso os níveis subiram: o segundo a 62% (6,6 sobre o
  // fundo, o que tinha), e o terceiro a 52%, que dá 4,5 ou mais até na superfície
  // premida, o mínimo para texto normal. A 48% ficava nos 4,2.
  textSecondary: '#B8B8B8',
  textTertiary: '#A0A0A0',

  accent: '#75D8BB',
  accentAlt: '#A3BDB5',
  accentSoft: 'rgba(117,216,187,0.14)',

  spotify: '#1DB954',
  spotifySoft: 'rgba(29,185,84,0.14)',
  youtube: '#FF4E45',
  youtubeSoft: 'rgba(255,78,69,0.14)',

  // Presenca: um amigo ligado. Estava escrito a mao em dois sitios com
  // dois verdes ligeiramente diferentes -- e um estado com significado,
  // por isso tem nome.
  online: '#7EDDB7',

  danger: '#FF453A',
  overlay: 'rgba(0,0,0,0.55)',
};

export const gradients = {
  aurora: ['#274F45', '#14251F'] as const,
  auroraDim: ['rgba(39,79,69,0.25)', 'rgba(20,37,31,0.15)'] as const,
  fadeDown: ['rgba(16,16,16,0)', '#101010'] as const,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const type = {
  largeTitle: {
    fontSize: 32,
    fontWeight: '800' as const,
    letterSpacing: -0.8,
    color: colors.text,
  },
  title: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: colors.text,
  },
  headline: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: colors.text,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    color: colors.text,
  },
  caption: {
    fontSize: 13,
    fontWeight: '500' as const,
    color: colors.textSecondary,
  },
  micro: {
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.6,
    textTransform: 'uppercase' as const,
    color: colors.textTertiary,
  },
};

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 6,
    },
    default: { elevation: 8 },
  }),
};

/** Altura do mini-player (usada para paddings de listas) */
export const MINI_PLAYER_HEIGHT = 64;

/**
 * Até onde o texto acompanha o "Tamanho do texto" do iOS.
 *
 * Sem limite nenhum, o texto crescia até ao tamanho máximo de acessibilidade
 * (mais de 3x) dentro de caixas de altura FIXA -- a barra dos separadores e
 * os cartões de 120 pt da Pesquisa
 * -- e saía delas ou era cortado. Os limites deixam-no crescer até onde a caixa
 * aguenta; o resto do texto (parágrafos, definições) cresce à vontade.
 * Por confirmar num iPhone com o texto no máximo (25/9).
 */
export const ESCALA_MAXIMA = {
  /** Caixas de altura fixa: a barra dos separadores. */
  fixa: 1.2,
  /** Linhas de lista e cartões: podem crescer um pouco mais. */
  lista: 1.4,
} as const;
