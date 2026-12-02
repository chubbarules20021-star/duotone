import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors } from '../theme';
import { SELO_DA_COROA } from '../lib/seloDoPerfil';

/**
 * A etiqueta ao lado do nome no perfil (30/11): "OG" para os amigos que o João
 * escolheu (`lib/seloDoPerfil.ts`). Metal escovado, a opção B da
 * `docs/selo-og-maquete.html` que ele escolheu, com o O e o G juntos ("estão
 * muito separados"): o metal do play da app numa pílula, claro em cima e escuro
 * em baixo na diagonal, a aresta de cima acesa e a de baixo escura, e o texto
 * gravado a escuro. A mesma no iPhone e no PC (o cabeçalho de cada um põe-na).
 *
 * Onde (30/11, a `docs/selo-og-onde-maquete.html`, o 1): na FOTO, uma moeda no
 * canto de baixo à direita, como o visto de uma conta verificada, com um aro
 * escuro a separá-la da foto (`forma="moeda"`). O nome fica com a largura toda.
 *
 * A coroa (1/12, só a conta do João): a mesma moeda de prata, com uma coroa
 * gravada a escuro no lugar das letras (a A da `docs/coroa-maquete.html`, "moeda
 * de prata, A"). O selo dela é `SELO_DA_COROA`.
 */

/** O metal da maquete: mais vivo do que o do disco, para ler pequeno ao lado do nome. */
export const CORES_DO_SELO = ['#f4f5f8', '#c9ccd3', '#8e919a', '#d9dbe0', '#6c6f78'] as const;
const PARAGENS_DO_SELO = [0, 0.28, 0.55, 0.78, 1] as const;

/** A cor do aro da moeda: o preto da app (um só, A7), para a separar da foto. */
const ARO_DA_MOEDA = colors.bg;

export function SeloDoPerfil({ selo, tamanho = 13, forma = 'pilula' }: {
  selo: string; tamanho?: number;
  /** "moeda": redonda, no canto da foto (o sítio escolhido a 30/11). */
  forma?: 'pilula' | 'moeda';
}) {
  const moeda = forma === 'moeda';
  const coroa = selo === SELO_DA_COROA;
  const altura = Math.round(tamanho * (moeda ? 2.3 : 1.9));
  const raio = altura / 2;
  const aro = moeda ? 2.5 : 0;
  return (
    <View accessibilityRole="text" accessibilityLabel={coroa ? 'Crown' : selo}
      style={[estilos.sombra, { height: altura + aro * 2, borderRadius: raio + aro, padding: aro }, moeda && { backgroundColor: ARO_DA_MOEDA }]}>
      <View style={[estilos.pilula, { height: altura, borderRadius: raio },
        moeda ? { width: altura } : { paddingHorizontal: Math.round(tamanho * 0.72) }]}>
        <LinearGradient colors={CORES_DO_SELO} locations={PARAGENS_DO_SELO} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {/* As arestas: acesa em cima, escura em baixo (o `inset` da maquete). */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.arestas, { borderRadius: raio }]} />
        {coroa
          // Gravada como as letras: o escuro delas e a luz por baixo.
          ? <MaterialCommunityIcons name="crown" size={Math.round(altura * 0.64)} color={estilos.texto.color} style={estilos.gravado} />
          : <Text style={[estilos.texto, { fontSize: tamanho, letterSpacing: tamanho * 0.01 }]}>{selo}</Text>}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  sombra: {
    flexShrink: 0,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 4 },
  },
  pilula: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  arestas: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.85)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.25)',
  },
  texto: {
    color: '#17181d',
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(255,255,255,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  } as any,
  gravado: {
    includeFontPadding: false,
    textShadowColor: 'rgba(255,255,255,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  } as any,
});
