import { Image } from 'expo-image';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { ENTRADA } from '../lib/movimento';
import {
  alvoSemCapa, COR_ATE, duracaoDaMola, ESPERA_MAXIMA_MS, momentoDeAbrir, ouvirVoos, TAPAR_MS, TROCA_MS, VEU_MAXIMO,
  fundoNaCor, vooDaCapa, vooDaCor, vooDoCirculoParaLarga, type CapaDoVoo, type FormaDoQuadrado, type Retangulo,
} from '../lib/vooDoQuadrado';
import { pedirFluidez } from '../state/fluidez';
import { dadosDoVoo, marcarCapaNoAr, mudarFase, ouvirMudancasDoVoo, type DestinoDaCapa } from '../state/vooDoQuadrado';
import { colors } from '../theme';
import { alturaDaCapaDoArtista } from './SeccoesDoArtista';
import { ArtworkCollage } from './ArtworkCollage';
import { FundoDasPaginas } from './FundoDasPaginas';

type VooNoEcra = {
  id: string;
  modo: 'entrar' | 'voltar';
  de: Retangulo;
  raio: number;
  forma: FormaDoQuadrado;
  capa: CapaDoVoo | null;
  alvo: Retangulo;
  /** A capa não tem onde pousar (uma pasta, uma mistura): apaga-se no título. */
  apaga: boolean;
  /** Pousa na foto larga do topo (um artista): o círculo vira a foto (`vooDoCirculoParaLarga`). */
  larga: boolean;
};

/** Onde a capa vai pousar antes de a página dizer onde está a dela (`AlvoDoVoo`). */
function alvoPrevisto(destino: DestinoDaCapa, ecra: { width: number }, topo: number): Retangulo {
  if (destino === 'larga') return { x: 0, y: 0, width: ecra.width, height: alturaDaCapaDoArtista(ecra.width) };
  if (destino === 'centro') {
    const lado = Math.min(240, Math.round(ecra.width * 0.52));
    return { x: (ecra.width - lado) / 2, y: topo + 60, width: lado, height: lado };
  }
  return alvoSemCapa(ecra, topo);
}

/**
 * A camada do "entrar pelo quadrado" (24/11, `lib/vooDoQuadrado.ts`): por cima das
 * páginas e por baixo da base. A cor da página cresce do cartão até tapar o ecrã, a
 * capa voa para o topo da página, e a página nova abre por baixo quando a cor já
 * tapa tudo. A página acende assim que existe: o fundo da camada (a cor e o véu)
 * apaga-se por cima dela com a capa ainda a voar, e a capa da página fica escondida
 * (`noAr`) até a que voa pousar; aí a da página aparece por baixo e a que voa
 * apaga-se sobre ela (26/11: a página esperava pela capa, e era o "refresh").
 *
 * Só `transform` e opacidade, no driver nativo, com a mola de entrada e a fluidez
 * pedida (120 Hz). Com menos movimento não há voo: a página abre como sempre.
 */
export function CamadaDoQuadrado() {
  const ecra = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduzido = useReducedMotion();
  const [voo, setVoo] = useState<VooNoEcra | null>(null);
  const p = useRef(new Animated.Value(0)).current;
  const camada = useRef(new Animated.Value(1)).current;
  /** O fundo da camada (a cor e o véu), que se apaga antes da capa. */
  const fundo = useRef(new Animated.Value(1)).current;
  const atual = useRef<{ id: string; pousou: boolean; trocou: boolean; temporizadores: ReturnType<typeof setTimeout>[] } | null>(null);
  const contexto = useRef({ ecra, topo: insets.top, reduzido });
  contexto.current = { ecra, topo: insets.top, reduzido };
  /**
   * A animação a arrancar quando a camada do voo já está desenhada (25/11). Era um
   * `requestAnimationFrame` depois do `setVoo`: mais um fotograma parado entre o
   * toque e o voo. Num efeito de layout da camada, as vistas animadas (filhas) já
   * se ligaram ao driver nativo, e a mola começa antes de o ecrã se pintar.
   */
  const arrancar = useRef<{ id: string; modo: VooNoEcra['modo']; f: () => void } | null>(null);
  useLayoutEffect(() => {
    const a = arrancar.current;
    if (!a || !voo || voo.id !== a.id || voo.modo !== a.modo) return;
    arrancar.current = null;
    a.f();
  }, [voo]);

  useEffect(() => {
    const limpar = () => {
      const a = atual.current;
      for (const t of a?.temporizadores ?? []) clearTimeout(t);
      if (a) marcarCapaNoAr(a.id, false);
      atual.current = null;
    };
    const depois = (ms: number, f: () => void) => { atual.current?.temporizadores.push(setTimeout(f, ms)); };

    /** A capa pousou com a página à vista: a da página aparece por baixo e a camada apaga-se. */
    const acabar = (id: string) => {
      marcarCapaNoAr(id, false);
      Animated.timing(camada, { toValue: 0, duration: TROCA_MS, useNativeDriver: true }).start(() => {
        if (atual.current?.id === id) { limpar(); setVoo(null); }
      });
    };
    /**
     * A página já existe: acende já (a `PaginaDoQuadrado` ouve a fase), e o fundo
     * da camada apaga-se por cima dela com a capa ainda a voar. Se a capa já
     * pousou (a página demorou), apaga-se tudo junto.
     */
    const trocar = (id: string) => {
      const a = atual.current;
      if (!a || a.id !== id || a.trocou) return;
      a.trocou = true;
      mudarFase(id, 'aberta');
      if (a.pousou) { acabar(id); return; }
      Animated.timing(fundo, { toValue: 0, duration: TROCA_MS, useNativeDriver: true }).start();
    };
    /** A capa chegou ao sítio. */
    const pousar = (id: string) => {
      const a = atual.current;
      if (!a || a.id !== id || a.pousou) return;
      a.pousou = true;
      if (a.trocou) acabar(id);
    };

    const pararDeOuvir = ouvirMudancasDoVoo((id) => {
      const d = dadosDoVoo(id);
      if (!d || atual.current?.id !== id) return;
      if (d.alvo && d.destino !== 'titulo') {
        const alvo = d.alvo;
        setVoo((v) => (v && v.id === id && v.modo === 'entrar' ? { ...v, alvo } : v));
      }
      if (d.paginaPronta) trocar(id);
    });

    const pararDeDesenhar = ouvirVoos((pedido) => {
      const { ecra: e, topo, reduzido: calmo } = contexto.current;
      if (pedido.tipo === 'entrar') {
        const d = dadosDoVoo(pedido.id);
        if (calmo || !d) return false;
        limpar();
        atual.current = { id: pedido.id, pousou: false, trocou: false, temporizadores: [] };
        p.stopAnimation(); p.setValue(0);
        camada.stopAnimation(); camada.setValue(1);
        fundo.stopAnimation(); fundo.setValue(1);
        if (d.capa && d.destino !== 'titulo') marcarCapaNoAr(pedido.id, true);
        setVoo({
          id: pedido.id, modo: 'entrar', de: d.de, raio: d.raio, forma: d.forma, capa: d.capa,
          alvo: alvoPrevisto(d.destino, e, topo), apaga: d.destino === 'titulo', larga: d.destino === 'larga',
        });
        const duracao = duracaoDaMola();
        pedirFluidez(duracao + 400);
        // A mola começa quando a camada já existe, no mesmo desenho (`arrancar`).
        arrancar.current = { id: pedido.id, modo: 'entrar', f: () => Animated.spring(p, { toValue: 1, ...ENTRADA, useNativeDriver: true }).start() };
        depois(momentoDeAbrir(d.de, e, d.forma, d.raio) + 16, pedido.navegar);
        depois(duracao, () => pousar(pedido.id));
        // Se a página nunca disser nada, aparece na mesma.
        depois(ESPERA_MAXIMA_MS, () => { trocar(pedido.id); pousar(pedido.id); });
        return true;
      }

      // Voltar: a cor tapa a página, a página sai por baixo, e a cor encolhe até ao cartão.
      const d = dadosDoVoo(pedido.id);
      if (calmo || !d) return false;
      limpar();
      atual.current = { id: pedido.id, pousou: true, trocou: true, temporizadores: [] };
      mudarFase(pedido.id, 'a-voltar');
      const acabar = () => { if (atual.current?.id === pedido.id) { limpar(); setVoo(null); mudarFase(pedido.id, null); } };
      void (d.medirAlvo ? d.medirAlvo() : Promise.resolve(null)).then((alvoAgora) => {
        // A capa só volta se ainda estiver à vista (a lista pode tê-la levado para cima).
        const visivel = alvoAgora && alvoAgora.y + alvoAgora.height > 0 && alvoAgora.y < e.height;
        p.stopAnimation(); p.setValue(1);
        camada.stopAnimation(); camada.setValue(0);
        fundo.stopAnimation(); fundo.setValue(1);
        setVoo({
          id: pedido.id, modo: 'voltar', de: d.de, raio: d.raio, forma: d.forma,
          capa: visivel ? d.capa : null, alvo: visivel ? alvoAgora! : alvoPrevisto(d.destino, e, topo), apaga: false,
          larga: d.destino === 'larga',
        });
        pedirFluidez(TAPAR_MS + duracaoDaMola() + 400);
        arrancar.current = { id: pedido.id, modo: 'voltar', f: () => {
          Animated.timing(camada, { toValue: 1, duration: TAPAR_MS, useNativeDriver: true }).start(() => {
            if (atual.current?.id !== pedido.id) return;
            pedido.sair();
            // Encolhe JÁ para o cartão de onde saiu (a medida da entrada), e não
            // depois de dois fotogramas e de medir outra vez: era o atraso a voltar.
            // A página de trás volta à janela no fotograma seguinte; se o cartão
            // mudou de sítio (a lista rolou), o alvo acerta-se a meio.
            Animated.spring(p, { toValue: 0, ...ENTRADA, useNativeDriver: true }).start(({ finished }) => { if (finished) acabar(); });
            requestAnimationFrame(() => {
              void d.medirDe().then((de) => {
                if (atual.current?.id !== pedido.id) return;
                if (!de) {
                  p.stopAnimation();
                  Animated.timing(camada, { toValue: 0, duration: TROCA_MS, useNativeDriver: true }).start(acabar);
                  return;
                }
                const mexeu = Math.abs(de.x - d.de.x) > 2 || Math.abs(de.y - d.de.y) > 2 || Math.abs(de.width - d.de.width) > 2;
                if (mexeu) setVoo((v) => (v && v.id === pedido.id ? { ...v, de } : v));
              });
            });
          });
        } };
      });
      return true;
    });

    return () => { pararDeDesenhar(); pararDeOuvir(); limpar(); };
  }, [camada, fundo, p]);

  if (!voo) return null;
  const cor = vooDaCor(voo.de, ecra, voo.forma);
  const fundoDaCor = fundoNaCor(voo.de, ecra);
  const capa = vooDaCapa(voo.de, voo.alvo);
  const lado = voo.de.width;
  const entre = (fim: number) => p.interpolate({ inputRange: [0, 1], outputRange: [0, fim] });
  // A cor acaba de crescer aos `COR_ATE` da mola (tapa o ecrã mais cedo).
  const daCor = (fim: number) => p.interpolate({ inputRange: [0, COR_ATE], outputRange: [0, fim], extrapolate: 'clamp' });
  const corDx = daCor(cor.dx), corDy = daCor(cor.dy);
  const corEscala = p.interpolate({ inputRange: [0, COR_ATE], outputRange: [1, cor.escala], extrapolate: 'clamp' });
  return (
    // Por cima das páginas, apanha os toques durante o voo: um segundo toque não abre outra.
    <Animated.View pointerEvents="auto" style={[StyleSheet.absoluteFill, { opacity: camada }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fundo }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veu, {
        opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0, VEU_MAXIMO], extrapolate: 'clamp' }),
      }]} />
      {/* A cor acende no começo: sem isto o cartão virava de repente um quadrado escuro.
          Por dentro, o fundo das páginas preso ao ecrã (29/11, `fundoNaCor`): era o
          `colors.bg`, e a playlist abria a passar a preto e o roxo da página só voltava
          no fim. Agora a cor que cresce já é o fundo da página. */}
      <Animated.View pointerEvents="none" style={[styles.cor, {
        left: voo.de.x, top: voo.de.y, width: lado, height: lado, borderRadius: voo.raio,
        opacity: p.interpolate({ inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateX: corDx }, { translateY: corDy }, { scale: corEscala }],
      }]}>
        <Animated.View style={{
          position: 'absolute', left: fundoDaCor.caixa.x, top: fundoDaCor.caixa.y,
          width: fundoDaCor.caixa.width, height: fundoDaCor.caixa.height,
          transform: [
            { translateX: Animated.divide(Animated.add(fundoDaCor.aoEcra.x, Animated.multiply(corDx, -1)), corEscala) },
            { translateY: Animated.divide(Animated.add(fundoDaCor.aoEcra.y, Animated.multiply(corDy, -1)), corEscala) },
            { scale: Animated.divide(1, corEscala) },
          ],
        }}>
          <FundoDasPaginas imediato />
        </Animated.View>
      </Animated.View>
      </Animated.View>
      {voo.capa && voo.larga && voo.capa.forma === 'circulo' ? (() => {
        const m = vooDoCirculoParaLarga(voo.de, voo.alvo);
        return (
          <Animated.View pointerEvents="none" style={{
            position: 'absolute', left: m.caixa.x, top: m.caixa.y, width: m.caixa.width, height: m.caixa.height,
            overflow: 'hidden',
            // Os cantos chegam a 0 antes do fim: o resto do voo já é a foto.
            borderRadius: p.interpolate({ inputRange: [0, 0.75], outputRange: [m.raio, 0], extrapolate: 'clamp' }),
            transform: [
              { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [m.dx, 0] }) },
              { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [m.dy, 0] }) },
              { scale: p.interpolate({ inputRange: [0, 1], outputRange: [m.escala, 1] }) },
            ],
          }}>
            <Image source={{ uri: capaParaLista(voo.capa.capas[0]) ?? voo.capa.capas[0] }} style={{ width: m.caixa.width, height: m.caixa.height }} contentFit="cover" />
          </Animated.View>
        );
      })() : voo.capa ? (
        <Animated.View pointerEvents="none" style={{
          position: 'absolute', left: voo.de.x, top: voo.de.y, width: lado, height: lado,
          borderRadius: voo.raio, overflow: 'hidden',
          opacity: voo.apaga ? p.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0], extrapolate: 'clamp' }) : 1,
          transform: [{ translateX: entre(capa.dx) }, { translateY: entre(capa.dy) },
            { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, capa.escala] }) }],
        }}>
          {voo.capa.forma === 'circulo'
            ? <Image source={{ uri: capaParaLista(voo.capa.capas[0]) ?? voo.capa.capas[0] }} style={{ width: lado, height: lado }} contentFit="cover" />
            : <ArtworkCollage artworks={[...voo.capa.capas]} size={lado} />}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veu: { backgroundColor: '#000' },
  cor: { position: 'absolute', backgroundColor: colors.bg, overflow: 'hidden' },
});
