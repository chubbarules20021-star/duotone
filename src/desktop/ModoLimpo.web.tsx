import { Saida, SAIDA_MS, useASair } from './Saida.web';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { create } from 'zustand';
import { INACTIVIDADE_MS, disposicaoDoModoLimpo, progressoDaFaixa } from '../lib/modoLimpo';
import { AMBIENTE, passouPorCima, podeEntrar, valePerguntar, type Ponto } from '../lib/ecraAmbiente';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { usePlayer } from '../state/player';
import { useShallow } from 'zustand/react/shallow';
import { comCatalogo, useCatalogoDeFaixas } from '../state/catalogoDeFaixas';
import { ensureLyrics, lyricsCacheKey, useLyrics } from '../state/lyrics';
import {
  getEcraAmbiente, getEffectIntensity, getGlitchMode, type EffectIntensity, type GlitchMode,
} from '../lib/prefs';
import { sentidoDaOcultacao } from '../lib/ocultacao';
import { LyricsView } from '../components/LyricsView';
import { GlitchArtwork } from './glitch/GlitchArtwork.web';
import { useCapaGrande } from './useCapaGrande.web';
import { useCapaQueSai } from './Ocultacao.web';
import { FundoDaCapa } from './FundoDaCapa.web';
import { rodarReflexo } from './DiscoDeMetal.web';
import { IconePlayPause } from './IconesDeEstado.web';
import { COR, FONT } from './tokens.web';
import { formatTime, marcar, useProcurarAoLargar } from './ui.web';
import { ALTURA_DA_BARRA_DA_JANELA } from './estilos.web';
import { valorDaProcura } from '../lib/acessibilidadeDoPc';

const V = View as any;

/**
 * Modo limpo: a app inteira sai do caminho e fica a capa, a letra, a barra e o logo.
 *
 * Para o segundo monitor. A app tem barra de título, barra lateral, barra do
 * leitor e fila -- tudo útil no monitor onde se trabalha, e tudo ruído no
 * monitor que está lá só a tocar música.
 *
 * ## A capa ao som e a letra ao lado (25/11)
 *
 * Até aqui este ecrã era estático de propósito. O João pediu o contrário
 * (`ecra-inteiro-maquete.html`, a disposição A e a troca Eclipse): a capa reage ao
 * som como no Now Playing (o mesmo `GlitchArtwork`, com o efeito e a força das
 * Definições -- "Off" deixa-a parada), a letra corre à direita com a linha que se
 * canta acesa, e a troca de música é o Eclipse, a Ocultação maior e com uma orla de
 * luz. O fundo é a capa desfocada, que troca quando o disco a tapa. Uma música sem
 * letra leva a capa ao centro, do mesmo tamanho (`disposicaoDoModoLimpo`).
 *
 * ## O que só aparece quando faz falta
 *
 * Com o rato parado ficam a capa, o nome, a letra, a barra e o logo -- e o cursor
 * desaparece. Ao mexer, entram os controlos e a saída. Os blocos têm altura FIXA e
 * o que muda é a opacidade: aparecer não pode empurrar a capa.
 *
 * ## O ecrã ambiente (25/11)
 *
 * Com a música a tocar e a app sozinha um minuto, o modo limpo entra sozinho e a
 * janela passa a ecrã inteiro (`lib/ecraAmbiente.ts` decide, a casca põe o ecrã
 * inteiro sem roubar o foco: `desktop/src/ambiente.rs`). Passar o rato por cima
 * volta ao normal. Primeiro o modo limpo aparece por cima da app, na janela; o
 * conteúdo apaga-se enquanto a janela cresce e volta já no tamanho novo.
 *
 * ## Numa janela (30/11)
 *
 * A ideia de um amigo do João, escolhida na `modo-limpo-em-janela-maquete.html`
 * (a variante A): o mesmo ecrã sem ecrã inteiro, numa janela que se encolhe, se
 * encosta a metade do monitor ou fica num canto. Com o rato a mexer, o canto diz
 * "Window · Full screen" e a tecla F troca. O F11 abre como ficou da última vez
 * (`LEMBRAR_JANELA`, no aparelho; da primeira, em ecrã inteiro, como antes). Em
 * janela fica uma barra de título por cima (mover, maximizar, fechar), porque o
 * ecrã limpo tapa a da app. O ecrã ambiente é sempre em ecrã inteiro.
 */
export const useModoLimpo = create<{
  aberto: boolean;
  /** Entrou sozinho (o ecrã ambiente): sai ao passar o rato, e não tira o mini da frente. */
  automatico: boolean;
  /** A janela está a mudar de tamanho: o conteúdo apaga-se para não se ver a saltar. */
  aMudar: boolean;
  /** Na janela e não em ecrã inteiro (30/11). */
  emJanela: boolean;
  /** A saída do ecrã ambiente: dissolve-se devagar (`AMBIENTE.saidaMs`), e não num piscar. */
  saidaSuave: boolean;
}>(() => ({ aberto: false, automatico: false, aMudar: false, emJanela: false, saidaSuave: false }));

/**
 * Como o F11 abre: o que ficou da última vez. No aparelho (é do monitor onde se
 * está), e lido sem esperar: o ecrã inteiro só se pede dentro do gesto.
 */
const LEMBRAR_JANELA = 'duotone:modo-limpo-em-janela';
function preferirJanela(): boolean {
  try { return window.localStorage.getItem(LEMBRAR_JANELA) === '1'; } catch { return false; }
}
function lembrarJanela(sim: boolean): void {
  try { window.localStorage.setItem(LEMBRAR_JANELA, sim ? '1' : '0'); } catch { /* sem armazenamento: o F11 abre em ecrã inteiro */ }
}

function pedirEcraInteiro(): void {
  const el = document.documentElement as any;
  const pedir = el.requestFullscreen ?? el.webkitRequestFullscreen;
  // Falhar não é erro: sem ecrã inteiro o modo limpo cobre a janela toda na
  // mesma, que é o essencial. O browser recusa fora de um gesto do utilizador.
  try { void pedir?.call(el)?.catch?.(() => {}); } catch { /* fica em janela */ }
}

function largarEcraInteiro(): void {
  const d = document as any;
  if (!d.fullscreenElement && !d.webkitFullscreenElement) return;
  try { void (d.exitFullscreen ?? d.webkitExitFullscreen)?.call(d)?.catch?.(() => {}); } catch { /* nada */ }
}

export function abrirModoLimpo(): void {
  if (useModoLimpo.getState().aberto) return;
  const emJanela = preferirJanela();
  if (!emJanela) pedirEcraInteiro();
  useModoLimpo.setState({ aberto: true, automatico: false, aMudar: false, emJanela, saidaSuave: false });
}

export function fecharModoLimpo(): void {
  const s = useModoLimpo.getState();
  if (!s.aberto) return;
  if (s.automatico) { void sairDoAmbiente(); return; }
  largarEcraInteiro();
  useModoLimpo.setState({ aberto: false, emJanela: false });
}

/**
 * Janela ou ecrã inteiro, sem sair (30/11): o botão do canto e a tecla F. O F11
 * seguinte abre assim. O ecrã ambiente não troca: é sempre ecrã inteiro.
 */
export function alternarJanelaDoModoLimpo(): void {
  const s = useModoLimpo.getState();
  if (!s.aberto || s.automatico) return;
  const emJanela = !s.emJanela;
  // O estado primeiro: sair do ecrã inteiro avisa (`fullscreenchange`), e esse
  // aviso fecha o modo limpo quando NÃO foi pedido a janela.
  useModoLimpo.setState({ emJanela });
  lembrarJanela(emJanela);
  if (emJanela) largarEcraInteiro(); else pedirEcraInteiro();
}

export function alternarModoLimpo(): void {
  if (useModoLimpo.getState().aberto) fecharModoLimpo();
  else abrirModoLimpo();
}

// --- O ecrã ambiente ---------------------------------------------------------

const esperar = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

/**
 * Espera que a janela acabe de mudar de tamanho (3/12): o primeiro `resize` e depois
 * `AMBIENTE.assentarMs` sem outro; sem nenhum em 300 ms (já estava assim), segue; e
 * nunca mais do que `AMBIENTE.assentarNoMaximoMs`. Liga-se ANTES de pedir a mudança.
 */
function quandoAJanelaAssentar(): Promise<void> {
  return new Promise((resolve) => {
    let mudou = false;
    let quieto: ReturnType<typeof setTimeout> | undefined;
    const fim = () => {
      window.removeEventListener('resize', aoMudar);
      clearTimeout(quieto); clearTimeout(limite); clearTimeout(semNada);
      resolve();
    };
    const aoMudar = () => { mudou = true; clearTimeout(quieto); quieto = setTimeout(fim, AMBIENTE.assentarMs); };
    window.addEventListener('resize', aoMudar);
    const limite = setTimeout(fim, AMBIENTE.assentarNoMaximoMs);
    const semNada = setTimeout(() => { if (!mudou) fim(); }, 300);
  });
}

/** Dois fotogramas: a app volta a desenhar-se no tamanho novo antes de se ver. */
const doisFotogramas = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
/** Cada entrada e saída tem a sua vez: uma saída a meio da entrada acaba-a. */
let vez = 0;

async function entrarNoAmbiente(): Promise<void> {
  const ponte = window.duotoneDesktop;
  if (!ponte?.ecraAmbiente || useModoLimpo.getState().aberto) return;
  const esta = ++vez;
  // 1. O modo limpo aparece por cima da app, ainda na janela.
  useModoLimpo.setState({ aberto: true, automatico: true, aMudar: false, saidaSuave: false });
  await esperar(AMBIENTE.apagarMs);
  if (esta !== vez) return;
  // 2. O conteúdo apaga-se, a janela cresce, e volta já no tamanho novo -- depois de
  // ela assentar, e não a meio (3/12).
  useModoLimpo.setState({ aMudar: true });
  await esperar(AMBIENTE.mudarMs);
  if (esta !== vez) return;
  const cresceu = quandoAJanelaAssentar();
  try { await ponte.ecraAmbiente(true); } catch { /* fica na janela: o modo limpo cobre-a na mesma */ }
  await cresceu;
  await doisFotogramas();
  if (esta !== vez) return;
  useModoLimpo.setState({ aMudar: false });
}

async function sairDoAmbiente(): Promise<void> {
  const s = useModoLimpo.getState();
  if (!s.aberto || !s.automatico) return;
  const esta = ++vez;
  // A janela volta ao tamanho dela com o modo limpo ainda por cima (a app não se vê a
  // encolher), e só depois ele se apaga (3/12, "pisca e buga ao sair"): o conteúdo
  // apaga-se TODO antes de a janela mudar, espera-se que ela assente (o tao muda o
  // tamanho depois de o comando voltar, e uma janela maximizada volta em dois
  // passos), deixam-se dois fotogramas à app para se desenhar no tamanho certo, e o
  // modo limpo dissolve-se devagar (`saidaSuave`), em vez dos 160 ms de um menu.
  useModoLimpo.setState({ aMudar: true });
  await esperar(AMBIENTE.mudarMs);
  const encolheu = quandoAJanelaAssentar();
  try { await window.duotoneDesktop?.ecraAmbiente?.(false); } catch { /* já não estava */ }
  await encolheu;
  await doisFotogramas();
  if (esta !== vez) return;
  useModoLimpo.setState({ saidaSuave: true });
  useModoLimpo.setState({ aberto: false, automatico: false, aMudar: false });
}

/** Alguém a meio de algo: um diálogo, um menu, uma caixa de texto com o foco. */
function appOcupada(): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return true;
  return !!document.querySelector('[data-dt~="dialogo"], [role="dialog"], [role="menu"], [aria-modal="true"]');
}

/**
 * Quando entrar sozinho. Custo: nada na rede; um pedido local à casca a cada 5 s,
 * e só com a música a tocar e a app sem lhe mexerem há um minuto.
 */
function useEcraAmbiente(): void {
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    const ponte = window.duotoneDesktop;
    if (!ponte?.ecraAmbiente || !ponte.estadoDoAmbiente) return undefined;
    // Uma recarga a meio não deixa a janela presa em ecrã inteiro (só tira se estava).
    void ponte.ecraAmbiente(false).catch(() => {});
    let vivo = true;
    void getEcraAmbiente().then((v) => { if (vivo) setLigado(v); });
    const ouvir = (e: Event) => setLigado((e as CustomEvent).detail === true);
    window.addEventListener('duotone:ecra-ambiente', ouvir);
    return () => { vivo = false; window.removeEventListener('duotone:ecra-ambiente', ouvir); };
  }, []);

  useEffect(() => {
    if (!ligado) return undefined;
    let ultimo = Date.now();
    const tocou = () => { ultimo = Date.now(); };
    const eventos = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
    for (const n of eventos) window.addEventListener(n, tocou, { capture: true, passive: true });
    let vivo = true;
    let relogio: ReturnType<typeof setTimeout> | null = null;
    const comoEsta = () => ({
      aTocar: usePlayer.getState().isPlaying,
      segundosSemMexer: (Date.now() - ultimo) / 1000,
      modoLimpoAberto: useModoLimpo.getState().aberto,
      ocupada: appOcupada(),
    });
    const ver = async () => {
      relogio = null;
      const ponte = window.duotoneDesktop;
      if (document.visibilityState === 'visible' && ponte?.estadoDoAmbiente && valePerguntar(comoEsta())) {
        const janela = await ponte.estadoDoAmbiente().catch(() => null);
        // Outra vez: alguém pode ter mexido durante o pedido.
        if (vivo && podeEntrar(janela, comoEsta())) void entrarNoAmbiente();
      }
      if (vivo) relogio = setTimeout(ver, AMBIENTE.verACadaMs);
    };
    relogio = setTimeout(ver, AMBIENTE.verACadaMs);
    return () => {
      vivo = false;
      if (relogio) clearTimeout(relogio);
      for (const n of eventos) window.removeEventListener(n, tocou, { capture: true } as any);
    };
  }, [ligado]);

  // Dentro: passar o rato por cima volta ao normal. A janela a crescer debaixo de um
  // rato parado manda um `mousemove` sem ele mexer: conta-se a distância desde onde
  // estava, e nada durante a graça a seguir a cada mudança de tamanho.
  const automatico = useModoLimpo((s) => s.aberto && s.automatico);
  useEffect(() => {
    if (!automatico) return undefined;
    let desde: Ponto | null = null;
    let quieto = Date.now();
    const cresceu = () => { quieto = Date.now(); desde = null; };
    const mexeu = (e: PointerEvent) => {
      const agora = { x: e.screenX, y: e.screenY };
      if (Date.now() - quieto < AMBIENTE.gracaMs || useModoLimpo.getState().aMudar) { desde = agora; return; }
      if (!desde) { desde = agora; return; }
      if (passouPorCima(desde, agora)) void sairDoAmbiente();
    };
    // Um clique acorda sem fazer o que faria (tocar na capa pausava a música).
    const carregou = (e: Event) => { e.stopPropagation(); e.preventDefault(); void sairDoAmbiente(); };
    window.addEventListener('resize', cresceu);
    window.addEventListener('pointermove', mexeu, true);
    window.addEventListener('pointerdown', carregou, true);
    window.addEventListener('wheel', carregou, { capture: true, passive: false });
    return () => {
      window.removeEventListener('resize', cresceu);
      window.removeEventListener('pointermove', mexeu, true);
      window.removeEventListener('pointerdown', carregou, true);
      window.removeEventListener('wheel', carregou, { capture: true } as any);
    };
  }, [automatico]);
}

/**
 * Montado uma vez na casca. Só subscreve o interruptor: o ecrã, que redesenha
 * a cada segundo com a posição, vive no componente de baixo e nem existe
 * enquanto isto estiver fechado.
 */
export function ModoLimpo() {
  const aberto = useModoLimpo((s) => s.aberto);
  useEcraAmbiente();

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'F11') { e.preventDefault(); alternarModoLimpo(); return; }
      if (e.key === 'Escape' && useModoLimpo.getState().aberto) fecharModoLimpo();
    };
    // Sair do ecrã inteiro pelo caminho do sistema (o Esc do Chromium) tem de
    // fechar o modo também -- senão ficava a janela normal com um ecrã preto
    // por cima. O ecrã ambiente não é o do documento: não passa por aqui.
    const mudouEcraInteiro = () => {
      const d = document as any;
      const s = useModoLimpo.getState();
      // Em janela (30/11) sair do ecrã inteiro foi o pedido, e o modo fica.
      if (!d.fullscreenElement && !d.webkitFullscreenElement && !s.automatico && !s.emJanela) useModoLimpo.setState({ aberto: false });
    };
    document.addEventListener('fullscreenchange', mudouEcraInteiro);
    // O Electron vê as teclas antes da página: com o foco dentro do iframe do
    // YouTube (basta carregar em play) o `keydown` da página nunca chega.
    const pararPonte = window.duotoneDesktop?.onTeclaDoModoLimpo?.((t) => {
      if (t === 'F11') alternarModoLimpo();
      else if (t === 'Escape' && useModoLimpo.getState().aberto) fecharModoLimpo();
    });
    // UMA PORTA SÓ. A ponte não consome a tecla (de propósito: o Esc tem de
    // continuar a fechar diálogos), por isso com ela ligada o `keydown` da
    // página era a MESMA tecla contada duas vezes -- o F11 abria e fechava no
    // mesmo instante e parecia não fazer nada. Só se notava conforme o FOCO:
    // dentro do iframe do YouTube a página não recebe a tecla e funcionava;
    // depois de tocar em qualquer coisa da app, deixava de funcionar. Foi
    // assim que apareceu ao João a 13/9.
    //
    // Na captura, para nenhum componente pelo caminho engolir a tecla.
    if (!pararPonte) window.addEventListener('keydown', tecla, true);
    return () => {
      if (!pararPonte) window.removeEventListener('keydown', tecla, true);
      document.removeEventListener('fullscreenchange', mudouEcraInteiro);
      pararPonte?.();
    };
  }, []);

  // Entra e sai a apagar-se (22/11), em vez de aparecer e sumir num fotograma. A saída
  // do ecrã ambiente é mais lenta (3/12): é o ecrã inteiro a dissolver-se para a app.
  const saidaSuave = useModoLimpo((s) => s.saidaSuave);
  return <Saida aberto={aberto} ms={saidaSuave ? AMBIENTE.saidaMs : SAIDA_MS}>{() => <EcraLimpo />}</Saida>;
}

/** A barra e os tempos: a única parte do modo limpo que lê a posição. */
function BarraDoModoLimpo({ lado, escala }: { lado: number; escala: number }) {
  const positionMs = usePlayer((s) => s.positionMs);
  const durationMs = usePlayer((s) => s.durationMs);
  const { arrasto, comecar, teclar } = useProcurarAoLargar();
  const ratio = arrasto ?? progressoDaFaixa(positionMs, durationMs);
  const mostradoS = (arrasto !== null ? Math.round(arrasto * durationMs) : positionMs) / 1000;
  const tempo = [estilos.tempo, { fontSize: Math.round(12 * Math.max(1, escala)) }];
  // O mesmo slider da barra do leitor (20/10): setas, Home e o valor lido.
  return (
    <View style={[estilos.barraLinha, { width: lado }]}>
      <Text style={tempo}>{formatTime(mostradoS)}</Text>
      <V role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(durationMs / 1000)}
        aria-valuenow={Math.round(mostradoS)} aria-valuetext={valorDaProcura(mostradoS, durationMs / 1000)} tabIndex={0}
        onKeyDown={teclar} onMouseDown={comecar} style={estilos.barraAlvo} {...marcar('calha')}>
        <V style={estilos.barra}><V style={[estilos.barraCheia, { width: `${ratio * 100}%` }]} {...marcar('cheio')} /></V>
        <V {...marcar('pega')} style={{ left: `${ratio * 100}%` }} />
      </V>
      <Text style={tempo}>{formatTime(durationMs / 1000)}</Text>
    </View>
  );
}

/** Há letra para pôr ao lado? `null` enquanto não se sabe (fica a disposição que estava). */
function haLetra(e: { status: string; data: { instrumental?: boolean; parsedLines?: unknown[]; plainLyrics?: string | null } | null } | undefined): boolean | null {
  if (!e || e.status === 'loading') return null;
  if (e.status !== 'ready' || !e.data || e.data.instrumental) return false;
  return !!(e.data.parsedLines?.length || e.data.plainLyrics);
}

/** O efeito e a força da capa, os das Definições (os mesmos do Now Playing). */
function useEfeitoDaCapa(): { modo: GlitchMode; intensidade: EffectIntensity } {
  const [modo, setModo] = useState<GlitchMode>('reactive');
  const [intensidade, setIntensidade] = useState<EffectIntensity>('normal');
  useEffect(() => {
    let vivo = true;
    void Promise.all([getGlitchMode(), getEffectIntensity()]).then(([m, i]) => { if (vivo) { setModo(m); setIntensidade(i); } });
    const ouvirModo = (e: Event) => setModo((e as CustomEvent).detail as GlitchMode);
    const ouvirForca = (e: Event) => setIntensidade((e as CustomEvent).detail as EffectIntensity);
    window.addEventListener('duotone:glitch-mode', ouvirModo);
    window.addEventListener('duotone:effect-intensity', ouvirForca);
    return () => {
      vivo = false;
      window.removeEventListener('duotone:glitch-mode', ouvirModo);
      window.removeEventListener('duotone:effect-intensity', ouvirForca);
    };
  }, []);
  return { modo, intensidade };
}

function EcraLimpo() {
  // Sem a posição: essa vive na `BarraDoModoLimpo`. Com o `usePlayer()` sem
  // seletor o ecrã inteiro redesenhava-se a cada segundo (auditoria, §1.5).
  const p = usePlayer(useShallow((s) => ({
    current: s.current, isPlaying: s.isPlaying,
    prev: s.prev, next: s.next, togglePlay: s.togglePlay,
  })));
  const { automatico, aMudar, emJanela } = useModoLimpo(useShallow((s) => ({ automatico: s.automatico, aMudar: s.aMudar, emJanela: s.emJanela })));
  const versaoDoCatalogo = useCatalogoDeFaixas((s) => s.versao);
  const { width, height } = useWindowDimensions();
  const [quieto, setQuieto] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ao abrir à mão, o foco vem para cá: se ficar dentro do iframe do YouTube, as
  // teclas (o Esc, sobretudo) vão parar lá e não a esta página. Sozinho, não: quem
  // está a escrever noutro monitor continua a escrever lá.
  const ecra = useRef<any>(null);
  useEffect(() => {
    if (useModoLimpo.getState().automatico) return;
    window.focus?.();
    const el = ecra.current;
    if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
  }, []);

  const acordar = useCallback(() => {
    setQuieto(false);
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setQuieto(true), INACTIVIDADE_MS);
  }, []);

  // A tecla F troca entre janela e ecrã inteiro (30/11). No documento e não na
  // janela: o F11 e o Esc têm a porta deles (a ponte ou o `keydown` guardado).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.key !== 'f' && e.key !== 'F') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
      e.preventDefault();
      alternarJanelaDoModoLimpo();
    };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, []);

  useEffect(() => {
    // Sozinho começa quieto: ninguém está a olhar para os controlos.
    if (useModoLimpo.getState().automatico) setQuieto(true); else acordar();
    window.addEventListener('mousemove', acordar);
    window.addEventListener('mousedown', acordar);
    return () => {
      window.removeEventListener('mousemove', acordar);
      window.removeEventListener('mousedown', acordar);
      if (relogio.current) clearTimeout(relogio.current);
    };
  }, [acordar]);

  // A versão do catálogo entra nas dependências do render de propósito:
  // quando a resposta chega, a capa quadrada substitui a miniatura 16:9 sem
  // ser preciso sair do modo.
  const actual = p.current;
  const faixa = React.useMemo(
    () => (actual ? comCatalogo(actual) : null),
    [actual, versaoDoCatalogo],
  );
  const faixaAtual = faixa ? `${faixa.source}:${faixa.sourceId}` : '';

  // A letra: pedida aqui também, para se saber se há mesmo com a capa ao centro.
  useEffect(() => { if (faixa) void ensureLyrics(faixa); }, [faixaAtual]); // eslint-disable-line react-hooks/exhaustive-deps
  const entradaDaLetra = useLyrics((s) => (faixa ? s.entries[lyricsCacheKey(faixa)] : undefined));
  const agoraHaLetra = haLetra(entradaDaLetra as any);
  const [comLetra, setComLetra] = useState(false);
  useEffect(() => { if (agoraHaLetra !== null) setComLetra(agoraHaLetra); }, [agoraHaLetra]);

  // A capa grande, o efeito do som e o Eclipse na troca (a capa velha fica por cima
  // da nova até o disco a tapar).
  const capaGrande = useCapaGrande(faixa ?? { source: '', sourceId: '', artworkUrl: null });
  const { modo, intensidade } = useEfeitoDaCapa();
  const caixaDaCapa = useRef<any>(null);
  const capaQueSai = useCapaQueSai(faixaAtual, faixa && capaGrande ? capaGrande : null, {
    caixa: caixaDaCapa, capa: faixa?.artworkUrl, eclipse: true,
    sentido: () => sentidoDaOcultacao(usePlayer.getState().saltoDaFaixa, Date.now()),
  });

  // O laço do disco de metal roda quando o play muda, como na barra (C3).
  const reflexo = useRef<any>(null);
  const tocavaAntes = useRef(p.isPlaying);
  useEffect(() => {
    if (tocavaAntes.current === p.isPlaying) return;
    tocavaAntes.current = p.isPlaying;
    rodarReflexo(reflexo.current, p.isPlaying);
  }, [p.isPlaying]);

  const d = disposicaoDoModoLimpo(width, height);
  const aoLado = d.aoLado && comLetra;
  const { lado, escala } = d;
  const aparece = (visivel: boolean) =>
    ({ opacity: visivel ? 1 : 0, transition: 'opacity 450ms var(--dt-curva)' } as any);
  const alinhar = aoLado ? 'flex-start' : 'center';
  const disco = Math.round(62 * escala);

  const aSair = useASair();
  const saidaSuave = useModoLimpo((s) => s.saidaSuave);
  return (
    <V ref={ecra} {...({ tabIndex: -1 } as any)} {...marcar('veu', aSair ? 'a-sair' : '', aSair && saidaSuave ? 'suave' : '')} style={[estilos.fundo, { cursor: quieto ? 'none' : 'default' }]}>
      {/* O fundo é a capa desfocada (a da maquete), e troca ao mesmo passo que o
          Eclipse: quando o disco tapa a capa (`useAtrasadoPelaOcultacao`). */}
      <FundoDaCapa uri={faixa?.artworkUrl ?? null} />

      {/* Duas texturas geradas em Python (scripts/gerar-fundo-limpo.py), e as
          duas por baixo do conteudo:

          - a VINHETA escurece os cantos e puxa o olho para a capa. Vai
            esticada de proposito: assim o escuro entra o mesmo de todos os
            lados, seja qual for o formato do monitor;
          - o GRAO quebra o banding. Um fundo escuro muito desfocado num
            monitor grande mostra degraus, porque 8 bits nao chegam para um
            gradiente tao lento; um ruido de 1 px por cima e o que o olho le
            como passagem continua. */}
      <Image
        source={require('../../assets/vinheta-limpa.png')}
        resizeMode="stretch"
        style={[StyleSheet.absoluteFill, estilos.textura]}
      />
      <Image
        source={require('../../assets/grao-limpo.png')}
        resizeMode="repeat"
        style={[StyleSheet.absoluteFill, estilos.textura]}
      />

      {/* Em janela, a barra de título da janela (30/11): o ecrã limpo tapa a da app. */}
      {emJanela ? <BarraDaJanela visivel={!quieto} /> : null}

      {/* O canto: janela ou ecrã inteiro (30/11), e sair. Sozinho (o ecrã ambiente) é
          sempre ecrã inteiro, e o interruptor não aparece. */}
      <View style={[estilos.canto, emJanela && { top: ALTURA_DA_BARRA_DA_JANELA + 10 }, aparece(!quieto)]} pointerEvents={quieto ? 'none' : 'box-none'}>
        {automatico ? null : (
          <View style={estilos.interruptor} accessibilityRole="radiogroup">
            <Opcao rotulo="Window" icone="browsers-outline" escolhida={emJanela} aoEscolher={() => { if (!emJanela) alternarJanelaDoModoLimpo(); }} />
            <Opcao rotulo="Full screen" icone="expand-outline" escolhida={!emJanela} aoEscolher={() => { if (emJanela) alternarJanelaDoModoLimpo(); }} />
          </View>
        )}
        <Pressable
          accessibilityLabel="Leave clean mode"
          onPress={fecharModoLimpo}
          style={({ hovered }: any) => [estilos.sair, hovered && { backgroundColor: COR.hover }]}
        >
          <Ionicons name="contract-outline" size={20} color={COR.textoMedio} />
        </Pressable>
      </View>

      {/* Enquanto a janela muda de tamanho (o ecrã ambiente), o conteúdo apaga-se. */}
      <View style={[StyleSheet.absoluteFill, { opacity: aMudar ? 0 : 1, transition: `opacity ${AMBIENTE.mudarMs}ms var(--dt-curva)` } as any]} pointerEvents="box-none">
        {/* A letra ao lado: a linha que se canta acesa, e esbate-se em cima e em baixo. */}
        {d.aoLado && faixa ? (
          <View pointerEvents={aoLado ? 'auto' : 'none'} {...marcar('limpo-letra')}
            style={[estilos.letra, { left: d.letra.x, top: d.letra.topo, width: d.letra.largura, height: d.letra.altura }, aparece(aoLado)]}>
            <View key={`letra:${faixaAtual}`} style={{ flex: 1 }} {...marcar('np-texto-entra')}>
              <LyricsView track={faixa} visible={aoLado} escala={1.85 * escala} />
            </View>
          </View>
        ) : null}

        {/* A coluna da capa: à esquerda com letra, ao centro sem. Desliza entre os
            dois em vez de saltar (o lado é o mesmo). */}
        <View style={[estilos.coluna, {
          top: d.topo, width: lado, alignItems: alinhar,
          transform: [{ translateX: aoLado ? d.colunaX : d.centroX }],
          transition: 'transform 700ms var(--dt-travar)',
        } as any]}>
          <Pressable
            accessibilityLabel={p.isPlaying ? 'Pause' : 'Play'}
            onPress={p.togglePlay}
            style={{ cursor: quieto ? 'none' : 'pointer' } as any}
          >
            <View style={[estilos.capa, { width: lado, height: lado }]}>
              {faixa ? (
                <GlitchArtwork uri={capaGrande} lado={lado} modo={modo} intensidade={intensidade} raio={18} />
              ) : (
                <View style={[estilos.semCapa, { width: lado, height: lado }]}>
                  <Ionicons name="musical-note" size={Math.round(lado * 0.18)} color={COR.textoFraco} />
                </View>
              )}
              {/* Por cima da capa, numa camada que corta o disco do Eclipse. */}
              <View ref={caixaDaCapa} pointerEvents="none" style={[estilos.caixaDoEclipse, { width: lado, height: lado }]}>
                {capaQueSai ? (
                  // Um <img> a sério e não a <Image> do RNW: essa só desenha depois de
                  // voltar a carregar a imagem (mesmo em cache), e ficava um buraco.
                  <img data-dt="capa-sai" src={capaQueSai} alt=""
                    style={{ position: 'absolute', width: lado, height: lado, objectFit: 'cover' }} />
                ) : null}
              </View>
            </View>
          </Pressable>

          <View key={`nome:${faixaAtual}`} {...marcar('np-texto-entra')}
            style={[estilos.identidade, { alignItems: alinhar, height: Math.round(76 * escala) }]}>
            <Text numberOfLines={1} style={[estilos.titulo, { fontSize: Math.max(19, Math.round(32 * escala)), textAlign: aoLado ? 'left' : 'center' }]}>
              {faixa ? tituloDaFaixa(faixa) : 'Nothing playing'}
            </Text>
            <Text numberOfLines={1} style={[estilos.artista, { fontSize: Math.max(13, Math.round(18 * escala)), textAlign: aoLado ? 'left' : 'center' }]}>
              {faixa ? displayArtist(faixa) : ''}
            </Text>
          </View>

          <BarraDoModoLimpo lado={lado} escala={escala} />

          <View style={[estilos.controlos, { width: lado, height: disco + 18, gap: Math.round(34 * escala) }, aparece(!quieto)]}>
            <Botao nome="play-skip-back" rotulo="Previous" tamanho={Math.round(24 * escala)} aoCarregar={p.prev} />
            {/* O disco de metal da barra do leitor (C3): o laço roda quando o play muda. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p.isPlaying ? 'Pause' : 'Play'}
              onPress={p.togglePlay}
              {...marcar('disco-metal')}
              style={({ pressed }: any) => [estilos.botaoTocar, { width: disco, height: disco, borderRadius: disco / 2 }, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              <View ref={reflexo} {...marcar('reflexo')} />
              <View style={{ zIndex: 1 }}><IconePlayPause tocando={p.isPlaying} tamanho={Math.round(disco * 0.4)} /></View>
            </Pressable>
            <Botao nome="play-skip-forward" rotulo="Next" tamanho={Math.round(24 * escala)} aoCarregar={p.next} />
          </View>
        </View>
      </View>

      {/* O logo fica sempre. É a única coisa que diz de quem é este ecrã, e a
          esta opacidade não compete com a capa. Sozinho, também: não se carrega. */}
      <View style={estilos.marca} pointerEvents="none">
        <Image source={require('../../assets/auth-logo.png')} style={{ width: 17, height: 17 }} resizeMode="contain" />
        <Text style={estilos.marcaTexto}>DUOTONE</Text>
      </View>
    </V>
  );
}

/** Uma das duas do interruptor do canto (30/11). */
function Opcao({ rotulo, icone, escolhida, aoEscolher }: { rotulo: string; icone: keyof typeof Ionicons.glyphMap; escolhida: boolean; aoEscolher: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: escolhida }} accessibilityLabel={rotulo} onPress={aoEscolher}
      style={({ hovered }: any) => [estilos.opcao, escolhida && estilos.opcaoEscolhida, !escolhida && hovered && { backgroundColor: COR.hover }]}>
      <Ionicons name={icone} size={14} color={escolhida ? COR.texto : COR.textoMedio} />
      <Text style={[estilos.opcaoTexto, escolhida && { color: COR.texto }]}>{rotulo}</Text>
    </Pressable>
  );
}

/**
 * A barra de título no modo limpo em janela (30/11): arrastar move a janela, o
 * duplo clique maximiza, e os três botões de sempre. A zona de arrasto fica
 * sempre; os botões aparecem com o rato, como os outros controlos.
 */
function BarraDaJanela({ visivel }: { visivel: boolean }) {
  const [maximizada, setMaximizada] = useState(false);
  useEffect(() => {
    const ponte = window.duotoneDesktop;
    void ponte?.isMaximized?.().then(setMaximizada);
    return ponte?.onMaximizedChange?.(setMaximizada);
  }, []);
  const botao = ({ hovered }: any) => [estilos.botaoDaJanela, hovered && { backgroundColor: COR.hover }];
  return (
    <V style={estilos.barraDaJanela} onDoubleClick={() => window.duotoneDesktop?.toggleMaximize()}>
      <View style={{ flex: 1 }} />
      <View style={[estilos.botoesDaJanela, { opacity: visivel ? 1 : 0, transition: 'opacity 450ms var(--dt-curva)' } as any]}>
        <Pressable accessibilityLabel="Minimize" onPress={() => window.duotoneDesktop?.minimize()} style={botao}><Ionicons name="remove-outline" size={17} color={COR.textoMedio} /></Pressable>
        <Pressable accessibilityLabel={maximizada ? 'Restore' : 'Maximize'} onPress={() => window.duotoneDesktop?.toggleMaximize()} style={botao}><Ionicons name={maximizada ? 'copy-outline' : 'square-outline'} size={13} color={COR.textoMedio} /></Pressable>
        <Pressable accessibilityLabel="Close" onPress={() => window.duotoneDesktop?.close()} style={({ hovered }: any) => [estilos.botaoDaJanela, hovered && { backgroundColor: '#C42B3B' }]}><Ionicons name="close-outline" size={20} color={COR.textoMedio} /></Pressable>
      </View>
    </V>
  );
}

function Botao({ nome, rotulo, tamanho, aoCarregar }: { nome: keyof typeof Ionicons.glyphMap; rotulo: string; tamanho: number; aoCarregar: () => void }) {
  const caixa = tamanho + 22;
  return (
    <Pressable
      accessibilityLabel={rotulo}
      onPress={aoCarregar}
      style={({ hovered }: any) => [estilos.botao, { width: caixa, height: caixa, borderRadius: caixa / 2 }, hovered && { backgroundColor: COR.hover }]}
    >
      <Ionicons name={nome} size={tamanho} color={COR.texto} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fundo: {
    position: 'fixed' as any,
    top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 60,
    backgroundColor: COR.fundo,
    overflow: 'hidden',
  },
  // O `pointerEvents` no estilo e coisa da web: os tipos do React Native nao
  // o conhecem, e sem ele estas camadas apanhavam os cliques da capa.
  // E o tamanho: no react-native-web uma <Image> com `require` leva o tamanho do
  // PNG, e o `absoluteFill` não o desfaz. Sem ele o grão ficava num quadrado de
  // 256 px no canto e a vinheta num retângulo de 960x540 -- os "quadrados de
  // fundo" do F11 (14/9).
  textura: { width: '100%', height: '100%', pointerEvents: 'none' } as any,
  letra: { position: 'absolute' },
  coluna: { position: 'absolute', left: 0 },
  // A borda é a mesma do Now Playing: sobre a luz ambiente (a própria capa
  // desfocada) uma capa escura ficava sem contorno nenhum.
  capa: {
    borderRadius: 18, backgroundColor: COR.elevado, borderWidth: 1,
    borderColor: 'rgba(233,234,238,.14)', boxShadow: '0 40px 120px rgba(0,0,0,.65)',
  } as any,
  semCapa: { alignItems: 'center', justifyContent: 'center' },
  // O disco do Eclipse sai da capa: a camada corta-o com o raio dela.
  caixaDoEclipse: { position: 'absolute', left: 0, top: 0, borderRadius: 18, overflow: 'hidden', zIndex: 3 },

  identidade: { justifyContent: 'center', gap: 4, marginTop: 14 },
  titulo: { fontFamily: FONT.display, fontWeight: '700' as any, letterSpacing: -0.2, color: COR.texto, maxWidth: '100%' } as any,
  artista: { fontFamily: FONT.body, fontWeight: '500' as any, color: COR.textoMedio, maxWidth: '100%' } as any,

  barraLinha: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6 },
  tempo: { fontFamily: FONT.mono, color: COR.textoMedio, width: 46, textAlign: 'center', fontVariant: ['tabular-nums'] } as any,
  barraAlvo: { flex: 1, height: 18, justifyContent: 'center', cursor: 'pointer' } as any,
  barra: { height: 4, backgroundColor: 'rgba(233,234,238,.18)', borderRadius: 2, overflow: 'hidden' },
  barraCheia: { height: 4, backgroundColor: COR.texto, borderRadius: 2 },

  controlos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  botao: { alignItems: 'center', justifyContent: 'center' },
  botaoTocar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  canto: { position: 'absolute', top: 20, right: 22, flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 4 },
  sair: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  // O interruptor do canto (30/11): o mesmo seletor em pílula das Definições.
  interruptor: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: 'rgba(20,20,26,.72)', borderWidth: 1, borderColor: 'rgba(233,234,238,.1)' },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 30, borderRadius: 999, cursor: 'pointer' } as any,
  opcaoEscolhida: { backgroundColor: 'rgba(233,234,238,.12)' },
  opcaoTexto: { fontFamily: FONT.body, fontSize: 12, fontWeight: '600' as any, color: COR.textoMedio },
  barraDaJanela: { position: 'absolute', top: 0, left: 0, right: 0, height: ALTURA_DA_BARRA_DA_JANELA, flexDirection: 'row', alignItems: 'stretch', zIndex: 5, WebkitAppRegion: 'drag' } as any,
  botoesDaJanela: { flexDirection: 'row', WebkitAppRegion: 'no-drag' } as any,
  botaoDaJanela: { width: 46, height: ALTURA_DA_BARRA_DA_JANELA - 1, alignItems: 'center', justifyContent: 'center' },

  marca: { position: 'absolute', left: 0, right: 0, bottom: 26, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, opacity: 0.42 },
  marcaTexto: { fontFamily: FONT.display, fontSize: 12, letterSpacing: 4, color: COR.textoMedio, fontWeight: '600' as any },
});
