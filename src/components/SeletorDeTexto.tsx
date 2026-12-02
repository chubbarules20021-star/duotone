import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { hapticSelection } from '../lib/haptics';
import { colors, ESCALA_MAXIMA } from '../theme';

/** O texto de quem não está escolhido (o mesmo dos espaços da gaveta). */
const APAGADO = '#A5A6AB';

export type OpcaoDoSeletor<T extends string | number> = {
  id: T;
  label: string;
  /** Para o VoiceOver, quando o `label` é curto de mais ("A–Z"). */
  acessivel?: string;
};

/**
 * Um seletor em texto, com a linha de luz de aço por baixo do escolhido (28/11, E6
 * da análise do iPhone). É o dos espaços da gaveta (`Gaveta.tsx`, 15/11), a regra
 * do João para seletores de espaços, filtros e categorias: "nao gosto destas
 * pilulas, odeio". Antes cada ecrã tinha a sua pílula (o entrar, a pesquisa, a
 * ordem das Songs e dos Artists, a folha de um artista, as estatísticas).
 *
 * - `normal`: o tamanho da gaveta (17, 700), com o fio ténue a toda a largura.
 * - `pequeno`: para as ordenações dentro de uma lista (14, 650), sem o fio.
 *
 * Os botões de ação (Play, Shuffle, Mix, Create) não são seletores: ficam como estão.
 */
export function SeletorDeTexto<T extends string | number>({
  opcoes, valor, aoEscolher, tamanho = 'normal', fio, style, rotulo,
}: {
  opcoes: readonly OpcaoDoSeletor<T>[];
  valor: T;
  aoEscolher: (id: T) => void;
  tamanho?: 'normal' | 'pequeno';
  /** O fio a toda a largura por baixo; de origem só no `normal`. */
  fio?: boolean;
  style?: StyleProp<ViewStyle>;
  /** O nome do grupo, para o VoiceOver ("Sort", "Search in"). */
  rotulo?: string;
}) {
  const pequeno = tamanho === 'pequeno';
  const comFio = fio ?? !pequeno;
  return (
    <View accessibilityRole="tablist" accessibilityLabel={rotulo}
      style={[styles.linha, pequeno ? styles.linhaPequena : null, comFio ? styles.fio : null, style]}>
      {opcoes.map((o) => {
        const ativo = o.id === valor;
        return (
          <Pressable key={String(o.id)} hitSlop={pequeno ? 8 : 6}
            accessibilityRole="tab" accessibilityState={{ selected: ativo }} accessibilityLabel={o.acessivel ?? o.label}
            onPress={() => { if (ativo) return; hapticSelection(); aoEscolher(o.id); }}
            style={pequeno ? styles.opcaoPequena : styles.opcao}>
            <Text numberOfLines={1} maxFontSizeMultiplier={ESCALA_MAXIMA.lista}
              style={[pequeno ? styles.textoPequeno : styles.texto, ativo && styles.textoAtivo]}>
              {o.label}
            </Text>
            <View style={[pequeno ? styles.luzPequena : styles.luz, !ativo && styles.apagada]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const LUZ = {
  position: 'absolute' as const, left: 0, right: 0, height: 2, borderRadius: 1, backgroundColor: '#E9EAEE',
  shadowColor: '#E9EAEE', shadowOpacity: 0.6, shadowRadius: 5, shadowOffset: { width: 0, height: 0 },
};

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: 22 },
  linhaPequena: { gap: 18 },
  fio: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(233,234,238,0.12)' },
  opcao: { height: 40, justifyContent: 'center', maxWidth: 180 },
  opcaoPequena: { height: 30, justifyContent: 'center' },
  texto: { color: APAGADO, fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  textoPequeno: { color: APAGADO, fontSize: 14, fontWeight: '600' },
  textoAtivo: { color: colors.text },
  luz: { ...LUZ, bottom: -1 },
  luzPequena: { ...LUZ, bottom: 0 },
  apagada: { opacity: 0 },
});
