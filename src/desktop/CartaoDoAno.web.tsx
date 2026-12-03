import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { FaixasDeMetal } from '../components/CartaoDoAno';
import { abrirHistoriaDoAno } from '../components/HistoriaDoAno';
import { COR, ESP, FONT, RAIO, TIPO } from './tokens.web';
import { Button, marcar } from './ui.web';

/**
 * "Your 2026" na Home do PC (3/12/2026): por cima do "Continue" e da Daily mix, a
 * toda a largura, com a forma dos dois (o quadrado de 132 à esquerda, a etiqueta, o
 * título, o botão). Depois de aparecer uma vez, a story fica aqui durante a época.
 */
export function CartaoDoAno({ ano }: { ano: number }) {
  const V = View as any;
  // Sem roxo: o PC é metal (test-identidade-do-pc), e as faixas também.
  return <V {...marcar('cartao', 'brilho')} style={[estilos.cartao, { backgroundImage: `linear-gradient(120deg, ${COR.hover} 0%, ${COR.painel} 45%, ${COR.fundo} 100%)` }]}>
    <FaixasDeMetal cor={METAL} style={{ left: '48%', right: -60, top: -18, transform: [{ rotate: '-6deg' }] }} />
    <FaixasDeMetal cor={METAL} quantas={4} style={{ left: '55%', right: -60, bottom: -20, transform: [{ rotate: '-6deg' }], opacity: 0.85 }} />
    <View style={estilos.quadrado}>
      <Image source={require('../../assets/auth-logo.png')} style={{ width: 84, height: 84 }} resizeMode="contain" />
    </View>
    <View style={estilos.texto}>
      <Text style={estilos.etiqueta}>Your year in music</Text>
      <Text numberOfLines={1} style={estilos.titulo}>Your {ano}</Text>
      <Text numberOfLines={1} style={estilos.legenda}>Your minutes, top artists and song of the year.</Text>
      <View style={{ alignSelf: 'flex-start', marginTop: ESP.md }}>
        <Button icon="play" onPress={() => abrirHistoriaDoAno(ano)}>{`Watch your ${ano}`}</Button>
      </View>
    </View>
  </V>;
}

const METAL = [COR.metalEscuro, COR.metalClaro] as const;

const estilos = StyleSheet.create({
  cartao: { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', gap: ESP.lg, padding: ESP.lg, borderRadius: RAIO.superficie,
    borderWidth: 1, borderColor: COR.linhaSuave, overflow: 'hidden' } as any,
  quadrado: { width: 132, height: 132, flexShrink: 0, borderRadius: RAIO.cartao, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COR.fundo, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  texto: { flex: 1, minWidth: 0, gap: 3 },
  etiqueta: { ...TIPO.micro, color: 'rgba(233,234,238,0.62)' },
  titulo: { fontFamily: FONT.display, fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: COR.texto, marginTop: 2 },
  legenda: { ...TIPO.corpo, color: COR.textoMedio },
});
