import Ionicons from '@expo/vector-icons/Ionicons';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { DentroDeUmModal } from './dentroDeUmModal';
import type { ControloDoPalco, PropsDoPalco } from './PalcoDaHistoria';
import { useTeclasDoResumo } from './teclasDoResumo';

export type { ControloDoPalco, PropsDoPalco };

/**
 * A story do ano no PC: o cartão 9:16 ao centro, as setas ao lado e o teclado,
 * como o resumo do mês (ResumoDoMes.tsx). A página corre num iframe (srcdoc,
 * só com scripts): é a mesma do iPhone, e fala com a app por postMessage.
 */
export const PalcoDaHistoria = forwardRef<ControloDoPalco, PropsDoPalco>(function PalcoDaHistoria({ html, titulo, visivel, aoMensagem, aoFechar, children }, ref) {
  const { width, height } = useWindowDimensions();
  const largura = Math.round(Math.max(300, Math.min(440, width - 160, ((height - 90) * 9) / 16)));
  const altura = Math.round((largura * 16) / 9);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const comando = useCallback((c: 'seguinte' | 'anterior' | 'pausa' | 'comecar') => {
    frame.current?.contentWindow?.postMessage({ duotoneAnoComando: c }, '*');
  }, []);
  useImperativeHandle(ref, () => ({
    listaGuardada(ok: boolean) { frame.current?.contentWindow?.postMessage({ duotoneAnoLista: ok }, '*'); },
    comecar() { comando('comecar'); },
    fotos(mapa: Record<string, string>) { frame.current?.contentWindow?.postMessage({ duotoneAnoFotos: mapa }, '*'); },
  }), [comando]);
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      // Só a nossa página fala por aqui.
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = (e.data as { duotoneAno?: unknown } | null)?.duotoneAno;
      if (m) aoMensagem(m);
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, [aoMensagem]);
  // Com o foco fora do cartão (depois de carregar numa seta), o teclado é daqui;
  // dentro dele, a própria página trata das teclas.
  useTeclasDoResumo({ seguinte: () => comando('seguinte'), anterior: () => comando('anterior'), pausa: () => comando('pausa'), fechar: aoFechar });

  return (
    <Modal visible transparent animationType="none" onRequestClose={aoFechar}>
      <DentroDeUmModal.Provider value>
        {/* Escondido enquanto o eclipse da passagem cresce ou encolhe (PassagemDaHistoria, em children). */}
        <View style={[estilos.fora, !visivel && estilos.escondido]} pointerEvents={visivel ? 'auto' : 'none'}>
          <View style={estilos.fila}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous" onPress={() => comando('anterior')}
              style={({ hovered }: any) => [estilos.seta, hovered && estilos.setaPorCima]}>
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </Pressable>
            <View style={[estilos.cartao, { width: largura, height: altura }]}>
              {html ? React.createElement('iframe', {
                ref: frame,
                srcDoc: html,
                title: titulo,
                sandbox: 'allow-scripts',
                style: { border: 0, width: '100%', height: '100%', display: 'block', background: '#060608' },
                onLoad: () => frame.current?.focus(),
              }) : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Next page" onPress={() => comando('seguinte')}
              style={({ hovered }: any) => [estilos.seta, hovered && estilos.setaPorCima]}>
              <Ionicons name="chevron-forward" size={22} color="#fff" />
            </Pressable>
          </View>
          <Text style={estilos.teclas}>{'←  →   ·   SPACE PAUSES   ·   ESC CLOSES'}</Text>
        </View>
        {children}
      </DentroDeUmModal.Provider>
    </Modal>
  );
});

const estilos = StyleSheet.create({
  fora: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center' },
  escondido: { opacity: 0 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  cartao: { borderRadius: 22, overflow: 'hidden', backgroundColor: '#060608' },
  seta: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  setaPorCima: { backgroundColor: 'rgba(255,255,255,0.18)' },
  teclas: { marginTop: 18, fontSize: 11, letterSpacing: 1, color: 'rgba(233,234,238,0.5)' },
});
