import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { Modal, StatusBar, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { DentroDeUmModal, useModalDoRNAberto } from './dentroDeUmModal';

export type ControloDoPalco = { listaGuardada(ok: boolean): void };
export type PropsDoPalco = { html: string; titulo: string; aoMensagem: (m: unknown) => void; aoFechar: () => void };

/**
 * A story do ano no iPhone: o ecrã todo, numa WebView (o WebGL das faixas não
 * existe no React Native sem um módulo nativo novo). A página é a mesma do PC
 * (src/wrapped/historia.html); os toques, a pausa e o X vivem lá dentro, e ela
 * fala com a app por mensagens.
 */
export const PalcoDaHistoria = forwardRef<ControloDoPalco, PropsDoPalco>(function PalcoDaHistoria({ html, aoMensagem, aoFechar }, ref) {
  const web = useRef<WebView>(null);
  useModalDoRNAberto(true);
  useImperativeHandle(ref, () => ({
    listaGuardada(ok: boolean) {
      web.current?.injectJavaScript(`window.historia && window.historia.listaGuardada(${ok ? 'true' : 'false'}); true;`);
    },
  }), []);
  const aoReceber = (e: WebViewMessageEvent) => {
    try { aoMensagem(JSON.parse(e.nativeEvent.data)); } catch { /* não é nossa */ }
  };
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={aoFechar}>
      <DentroDeUmModal.Provider value>
        <StatusBar barStyle="light-content" />
        <View style={estilos.fundo}>
          <WebView
            ref={web}
            source={{ html }}
            originWhitelist={['*']}
            onMessage={aoReceber}
            // Só a própria página: nada de navegar para fora dela.
            onShouldStartLoadWithRequest={(r) => r.url === 'about:blank'}
            style={estilos.fundo}
            containerStyle={estilos.fundo}
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            javaScriptEnabled
            setSupportMultipleWindows={false}
            allowsLinkPreview={false}
          />
        </View>
      </DentroDeUmModal.Provider>
    </Modal>
  );
});

const estilos = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: '#060608' },
});
