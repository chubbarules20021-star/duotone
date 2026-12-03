import React, { forwardRef, useImperativeHandle, useRef, type ReactNode } from 'react';
import { Modal, StatusBar, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { DentroDeUmModal, useModalDoRNAberto } from './dentroDeUmModal';

export type ControloDoPalco = {
  listaGuardada(ok: boolean): void;
  comecar(): void;
  /** As fotos dos artistas que chegam depois de a story abrir (nome em minúsculas → URL). */
  fotos(mapa: Record<string, string>): void;
};
export type PropsDoPalco = {
  /** `null`: ainda a carregar (ou já a fechar): o palco fica, sem a página. */
  html: string | null;
  titulo: string;
  /** Escondido enquanto o eclipse cresce ou encolhe (PassagemDaHistoria, que vai em `children`). */
  visivel: boolean;
  aoMensagem: (m: unknown) => void;
  aoFechar: () => void;
  children?: ReactNode;
};

/**
 * A story do ano no iPhone: o ecrã todo, numa WebView (o WebGL das faixas não
 * existe no React Native sem um módulo nativo novo). A página é a mesma do PC
 * (src/wrapped/historia.html); os toques, a pausa e o X vivem lá dentro, e ela
 * fala com a app por mensagens.
 *
 * Entra e sai pelo eclipse da passagem (3/12): o Modal aparece sem animação, e a
 * página carrega escondida por baixo dele.
 */
export const PalcoDaHistoria = forwardRef<ControloDoPalco, PropsDoPalco>(function PalcoDaHistoria({ html, visivel, aoMensagem, aoFechar, children }, ref) {
  const web = useRef<WebView>(null);
  useModalDoRNAberto(true);
  useImperativeHandle(ref, () => ({
    listaGuardada(ok: boolean) {
      web.current?.injectJavaScript(`window.historia && window.historia.listaGuardada(${ok ? 'true' : 'false'}); true;`);
    },
    comecar() {
      web.current?.injectJavaScript("window.historia && window.historia.comando('comecar'); true;");
    },
    fotos(mapa: Record<string, string>) {
      web.current?.injectJavaScript(`window.historia && window.historia.fotos(${JSON.stringify(mapa)}); true;`);
    },
  }), []);
  const aoReceber = (e: WebViewMessageEvent) => {
    try { aoMensagem(JSON.parse(e.nativeEvent.data)); } catch { /* não é nossa */ }
  };
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={aoFechar}>
      <DentroDeUmModal.Provider value>
        <StatusBar barStyle="light-content" />
        <View style={[StyleSheet.absoluteFill, estilos.fundo, !visivel && estilos.escondido]} pointerEvents={visivel ? 'auto' : 'none'}>
          {html ? <WebView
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
          /> : null}
        </View>
        {children}
      </DentroDeUmModal.Provider>
    </Modal>
  );
});

const estilos = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: '#060608' },
  escondido: { opacity: 0 },
});
