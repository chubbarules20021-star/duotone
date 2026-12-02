import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { chaveDoCorte, corteDaLinha, limitarFim, limitarInicio, relogioDoCorte, resumoDoCorte } from '../lib/corteDaFaixa';
import { guardarCorte, usePlayer } from '../state/player';
import { useOuvirJuntos } from '../state/ouvirJuntos';
import { BarraDoCorte } from '../desktop/BarraDoCorte.web';
import { COR, ESP, ESTADO, RAIO, TIPO } from '../desktop/tokens.web';
import { Artwork, Button, Dialog } from '../desktop/ui.web';
import type { Track } from '../types';

/**
 * "Start and end" no PC (1/12, lib/corteDaFaixa.ts): o par do
 * `FolhaDoCorte.tsx` do iPhone, num diálogo do PC. Abre pelo menu de uma
 * música (o botão direito, as reticências, a barra do leitor).
 *
 * Guarda ao largar cada bola, nas setas e no "Set to now": não há "Save" para
 * esquecer. A mesma fila dos ajustes, por isso chega ao iPhone pelo Realtime.
 */
export function FolhaDoCorte({ visible, track, onClose }: { visible: boolean; track: Track | null; onClose: () => void }) {
  return (
    <Dialog open={visible && !!track} title="Start and end" width={480} onClose={onClose}>
      {track ? <Conteudo track={track} /> : null}
    </Dialog>
  );
}

function Conteudo({ track }: { track: Track }) {
  const aTocarEsta = usePlayer((s) => s.current?.source === track.source && s.current?.sourceId === track.sourceId);
  const duracaoDaLoja = usePlayer((s) => (aTocarEsta ? s.durationMs : 0));
  const posicaoMs = usePlayer((s) => (aTocarEsta ? s.positionMs : null));
  const linha = usePlayer((s) => s.ajustesPorFaixa[chaveDoCorte(track)]);
  const emJam = useOuvirJuntos((s) => !!s.sessao);

  const duracaoS = track.durationSeconds || (duracaoDaLoja > 0 ? duracaoDaLoja / 1000 : 0) || null;
  const corte = corteDaLinha(linha, duracaoS);
  const inicioS = corte?.inicioS ?? 0;
  const fimS = corte?.fimS ?? duracaoS ?? 0;
  const posicaoS = posicaoMs != null ? posicaoMs / 1000 : null;

  const guardar = (inicio: number, fim: number) => { if (duracaoS) guardarCorte(track, inicio, fim, duracaoS); };

  const ponta = (rotulo: 'Start' | 'End', valor: number, agora: () => void, aDireita: boolean) => (
    <View style={{ gap: 2, alignItems: aDireita ? 'flex-end' : 'flex-start' }}>
      <Text style={[TIPO.micro, { color: COR.textoFraco }]}>{rotulo}</Text>
      <Text style={[TIPO.numero, { fontSize: 20, fontWeight: '600', color: COR.texto }]}>{relogioDoCorte(valor)}</Text>
      {aTocarEsta ? (
        // O "Play from here" do About do PC: texto claro, o fundo só com o rato ou o foco.
        <Pressable accessibilityRole="button" accessibilityLabel={`${rotulo} at ${relogioDoCorte(posicaoS ?? 0)}`} onPress={agora}
          style={({ hovered, focused }: any) => ({ paddingHorizontal: ESP.sm, paddingVertical: 6, marginHorizontal: -ESP.sm, borderRadius: RAIO.cartao,
            backgroundColor: hovered || focused ? ESTADO.hover : 'transparent' })}>
          <Text style={{ ...TIPO.corpo, fontSize: 13, fontWeight: '600', color: COR.texto } as any}>Set to now</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={{ paddingHorizontal: ESP.lg, paddingBottom: ESP.lg, gap: ESP.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Artwork track={track} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ ...TIPO.corpo, fontWeight: '700', color: COR.texto }}>{tituloDaFaixa(track)}</Text>
          <Text numberOfLines={1} style={{ ...TIPO.legenda, marginTop: 1, color: COR.textoMedio }}>{displayArtist(track)}</Text>
        </View>
      </View>

      {!duracaoS ? (
        <Text style={{ ...TIPO.corpo, color: COR.textoMedio }}>This song's length isn't known yet. Play it once, then set its start and end.</Text>
      ) : (
        <>
          <View style={{ minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: ESP.md }}>
            <Text numberOfLines={1} style={{ ...TIPO.corpo, color: COR.textoMedio, flexShrink: 1 }}>{resumoDoCorte(corte)}</Text>
            {corte ? <Button secondary onPress={() => guardar(0, duracaoS)}>Reset</Button> : null}
          </View>
          <BarraDoCorte duracaoS={duracaoS} inicioS={inicioS} fimS={fimS} posicaoS={posicaoS} aoMudar={guardar} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {ponta('Start', inicioS, () => { if (posicaoS != null) guardar(limitarInicio(posicaoS, corte?.fimS ?? null, duracaoS), fimS); }, false)}
            {ponta('End', fimS, () => { if (posicaoS != null) guardar(inicioS, limitarFim(posicaoS, inicioS, duracaoS)); }, true)}
          </View>
          <Text style={{ ...TIPO.legenda, color: COR.textoFraco }}>
            {emJam ? 'Saved to your account. Not used while you\'re in a Jam.' : 'Saved to your account, on all your devices.'}
          </Text>
        </>
      )}
    </View>
  );
}
