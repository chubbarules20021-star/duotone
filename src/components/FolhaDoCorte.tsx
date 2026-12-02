import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { chaveDoCorte, corteDaLinha, limitarFim, limitarInicio, relogioDoCorte, resumoDoCorte } from '../lib/corteDaFaixa';
import { hapticSelection } from '../lib/haptics';
import { guardarCorte, usePlayer } from '../state/player';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { useTheme } from '../state/theme';
import { colors, radii, spacing, type } from '../theme';
import type { Track } from '../types';
import { BarraDoCorte } from './BarraDoCorte';
import { BottomSheet } from './BottomSheet';

/**
 * "Start and end" no iPhone (1/12, lib/corteDaFaixa.ts): onde uma música
 * começa e acaba, sempre que toca. Abre pelo menu de uma música, no leitor e
 * nas listas; o PC tem o par em `FolhaDoCorte.web.tsx`.
 *
 * Guarda ao largar cada bola (e no "Set to now"), como o equalizador: não há
 * "Save" para esquecer. Vai pela fila dos ajustes, por isso sem rede fica no
 * aparelho e segue quando ela voltar, e chega ao PC pelo Realtime.
 *
 * O "Set to now" só aparece na música que toca: é ouvir e marcar.
 */
export function FolhaDoCorte({ visible, track, onClose }: { visible: boolean; track: Track | null; onClose: () => void }) {
  // Montada enquanto aberta e até acabar de sair, com a música com que abriu:
  // o menu das listas põe-na a null ao fechar (o mesmo da `FolhaSobreAMusica`).
  const [montado, setMontado] = useState(visible);
  useEffect(() => {
    if (visible) { setMontado(true); return undefined; }
    const t = setTimeout(() => setMontado(false), 450);
    return () => clearTimeout(t);
  }, [visible]);
  const aberta = useRef<Track | null>(track);
  if (visible && track) aberta.current = track;
  const faixa = visible ? track : aberta.current;
  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Start and end">
      {montado && faixa ? <Conteudo track={faixa} /> : null}
    </BottomSheet>
  );
}

function Conteudo({ track }: { track: Track }) {
  const cor = useTheme((s) => s.theme.color);
  const aTocarEsta = usePlayer((s) => s.current?.source === track.source && s.current?.sourceId === track.sourceId);
  const duracaoDaLoja = usePlayer((s) => (aTocarEsta ? s.durationMs : 0));
  const posicaoMs = usePlayer((s) => (aTocarEsta ? s.positionMs : null));
  const linha = usePlayer((s) => s.ajustesPorFaixa[chaveDoCorte(track)]);
  const emJam = useOuvirJuntos((s) => !!s.sessao);

  // A duração de sempre (`track.durationSeconds`); na que toca, a do motor serve se faltar.
  const duracaoS = track.durationSeconds || (duracaoDaLoja > 0 ? duracaoDaLoja / 1000 : 0) || null;
  const corte = corteDaLinha(linha, duracaoS);
  const inicioS = corte?.inicioS ?? 0;
  const fimS = corte?.fimS ?? duracaoS ?? 0;
  const posicaoS = posicaoMs != null ? posicaoMs / 1000 : null;

  const guardar = (inicio: number, fim: number) => {
    if (!duracaoS) return;
    guardarCorte(track, inicio, fim, duracaoS);
  };
  const inicioAgora = () => {
    if (!duracaoS || posicaoS == null) return;
    hapticSelection();
    guardar(limitarInicio(posicaoS, corte?.fimS ?? null, duracaoS), fimS);
  };
  const fimAgora = () => {
    if (!duracaoS || posicaoS == null) return;
    hapticSelection();
    guardar(inicioS, limitarFim(posicaoS, inicioS, duracaoS));
  };
  const repor = () => {
    if (!duracaoS) return;
    hapticSelection();
    guardar(0, duracaoS);
  };

  return (
    <View style={styles.raiz}>
      <View style={styles.cabeca}>
        {track.artworkUrl ? <Image source={{ uri: capaParaLista(track.artworkUrl) ?? track.artworkUrl }} style={styles.capa} contentFit="cover" />
          : <View style={[styles.capa, { backgroundColor: colors.surface }]} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={styles.titulo}>{tituloDaFaixa(track)}</Text>
          <Text numberOfLines={1} style={styles.artista}>{displayArtist(track)}</Text>
        </View>
      </View>

      {!duracaoS ? (
        <Text style={styles.nota}>This song's length isn't known yet. Play it once, then set its start and end.</Text>
      ) : (
        <>
          {/* O que a música faz agora, e o Reset quando há o que repor. Altura
              fixa: o Reset aparece sem a barra saltar debaixo do dedo. */}
          <View style={styles.resumoLinha}>
            <Text numberOfLines={1} style={styles.resumo}>{resumoDoCorte(corte)}</Text>
            {corte ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Reset start and end" hitSlop={6} onPress={repor}
                style={({ pressed }) => [styles.repor, pressed && { opacity: 0.7 }]}>
                <Text style={styles.reporTexto}>Reset</Text>
              </Pressable>
            ) : null}
          </View>

          <BarraDoCorte duracaoS={duracaoS} inicioS={inicioS} fimS={fimS} posicaoS={posicaoS} aoMudar={guardar} />

          <View style={styles.pontas}>
            <View style={styles.ponta}>
              <Text style={styles.micro}>Start</Text>
              <Text style={styles.tempo}>{relogioDoCorte(inicioS)}</Text>
              {aTocarEsta ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Start at ${relogioDoCorte(posicaoS ?? 0)}`} hitSlop={8}
                  onPress={inicioAgora} style={({ pressed }) => [styles.agora, pressed && { opacity: 0.5 }]}>
                  <Text style={[styles.agoraTexto, { color: cor }]}>Set to now</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={[styles.ponta, { alignItems: 'flex-end' }]}>
              <Text style={styles.micro}>End</Text>
              <Text style={styles.tempo}>{relogioDoCorte(fimS)}</Text>
              {aTocarEsta ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`End at ${relogioDoCorte(posicaoS ?? 0)}`} hitSlop={8}
                  onPress={fimAgora} style={({ pressed }) => [styles.agora, pressed && { opacity: 0.5 }]}>
                  <Text style={[styles.agoraTexto, { color: cor }]}>Set to now</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <Text style={styles.nota}>
            {emJam ? 'Saved to your account. Not used while you\'re in a Jam.' : 'Saved to your account, on all your devices.'}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { paddingBottom: spacing.md },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  capa: { width: 52, height: 52, borderRadius: 8 },
  titulo: { ...type.body, color: colors.text, fontWeight: '700' },
  artista: { ...type.caption, color: colors.textSecondary },
  resumoLinha: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  resumo: { ...type.body, color: colors.textSecondary, flexShrink: 1, fontVariant: ['tabular-nums'] },
  // O mesmo Reset da barra da velocidade e do equalizador.
  repor: {
    minHeight: 28, paddingHorizontal: spacing.md, justifyContent: 'center',
    borderRadius: radii.pill, borderWidth: 1, borderColor: colors.borderStrong,
  },
  reporTexto: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  ponta: { gap: 2 },
  micro: { ...type.micro },
  tempo: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: colors.text, fontVariant: ['tabular-nums'] },
  // "Set to now": texto na cor do tema, sem fundo (o "Play from here" do About).
  agora: { paddingVertical: 4 },
  agoraTexto: { ...type.caption, fontWeight: '600' },
  nota: { ...type.caption, color: colors.textTertiary, marginTop: spacing.lg },
});
