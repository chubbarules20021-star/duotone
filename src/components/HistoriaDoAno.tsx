import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { haAnoEmMusica, lerAnoEmMusica, prepararAnoEmMusica } from '../api/anoEmMusica';
import { fotoDoArtista } from '../api/catalogo';
import { addTracksToPlaylist, createPlaylist } from '../api/playlists';
import { anoAMostrar, anoDaEstacao, fotosEmFalta, paginaComDados, type AnoEmMusica } from '../lib/anoEmMusica';
import { avisarErro, avisarInfo } from '../lib/avisoDeRemocao';
import { partilharImagem } from '../lib/partilharImagem';
import { getAnoVistoEm, setAnoVistoEm } from '../lib/prefs';
import { useAbertura } from '../state/abertura';
import { useAuth } from '../state/auth';
import type { Track } from '../types';
import { HISTORIA_DO_ANO_HTML } from '../wrapped/historiaDoAno.gerado';
import { PalcoDaHistoria, type ControloDoPalco } from './PalcoDaHistoria';
import { origemAVista, PassagemDaHistoria, type FaseDaPassagem, type Origem } from './PassagemDaHistoria';

/** Pedir a story de um ano, de fora (o cartão da Home, o Year in review). */
const usePedido = create<{ n: number; ano: number | null }>(() => ({ n: 0, ano: null }));
export function abrirHistoriaDoAno(ano: number): void {
  usePedido.setState((s) => ({ n: s.n + 1, ano }));
}

/**
 * A story do ano está à frente, ou a caminho. O resumo do mês espera por ela:
 * em dezembro os dois querem aparecer na primeira abertura, e um por cima do
 * outro estragava os dois.
 */
export const useHistoriaDoAnoAFrente = create<{ aFrente: boolean }>(() => ({ aFrente: false }));

/**
 * O ano do cartão da Home (3/12/2026): depois de aparecer uma vez, a story fica na Home,
 * por cima da Daily mix, durante a época (dezembro e janeiro). `null`: não há cartão.
 * `estreia`: a primeira vez desta conta: o cartão entra (as fitas a desenharem-se, as
 * luas a juntarem-se) e a story abre a partir dele. O cartão gasta-a ao entrar.
 */
export const useAnoNaHome = create<{ ano: number | null; estreia: boolean }>(() => ({ ano: null, estreia: false }));

/** Onde está o cartão da Home, para a passagem nascer nele (o cartão regista-se ao montar). */
export const useOrigemDoAno = create<{ medir: (() => Promise<Origem | null>) | null }>(() => ({ medir: null }));

/** O que o cartão faz quando a passagem sai dele (`abrir`: um clarão) ou volta (`pousar`). */
export const useSinalDoCartao = create<{ tipo: 'abrir' | 'pousar' | null; n: number }>(() => ({ tipo: null, n: 0 }));
const sinalizar = (tipo: 'abrir' | 'pousar') => useSinalDoCartao.setState((s) => ({ tipo, n: s.n + 1 }));

/** Na estreia, o tempo que o cartão tem para entrar antes de a story sair dele. */
const ESTREIA_MS = 1900;
/** Uma story que não diz "pronta" (uma WebView presa) abre-se na mesma ao fim disto. */
const PRONTA_NO_MAXIMO_MS = 6000;
/**
 * Com o cartão na Home, o que a story vai precisar adianta-se uma vez por sessão
 * (`prepararAnoEmMusica`: as fotos e o género e o ano das faixas que mais pesam),
 * depois de o arranque da app ter usado a fila do Deezer.
 */
const PREPARAR_DEPOIS_MS = 25_000;
let preparado = false;

type Sessao = { ano: number; estreia: boolean; n: number };

/**
 * "Your 2026" (2/12/2026, `docs/wrapped-faixas-maquete.html`): a story do ano em
 * faixas de metal. Aparece sozinha uma vez por conta (em dezembro, ou na primeira
 * semana de janeiro para o ano que acabou); depois fica num cartão na Home, por cima
 * da Daily mix (CartaoDoAno), e no Year in review.
 *
 * Entra e sai por um eclipse (3/12, PassagemDaHistoria): nasce no cartão e tapa o
 * ecrã, a story começa por baixo dele, e ao fechar volta para dentro do cartão. Ao
 * tocar no cartão, o eclipse começa logo e a story carrega por baixo.
 *
 * A página é o src/wrapped/historia.html (WebGL); o iPhone mostra-a numa WebView e
 * o PC num iframe (PalcoDaHistoria). As contas são o lib/anoEmMusica.ts.
 */
export function HistoriaDoAno() {
  const sessao = useAuth((s) => s.session);
  const tapado = useAbertura((s) => s.aFrente);
  const pedido = usePedido();
  const [aberta, setAberta] = useState<Sessao | null>(null);
  const [ano, setAno] = useState<AnoEmMusica | null>(null);
  const [falhou, setFalhou] = useState(false);
  const pedidoAtual = useRef(0);

  // O cartão está na Home: adiantar as fotos e o catálogo, uma vez, com a app à frente.
  const anoNaHome = useAnoNaHome((s) => s.ano);
  useEffect(() => {
    if (anoNaHome === null || preparado) return;
    preparado = true;
    const t = setTimeout(() => {
      void prepararAnoEmMusica(anoNaHome, () => AppState.currentState === 'background').catch(() => {});
    }, PREPARAR_DEPOIS_MS);
    return () => clearTimeout(t);
  }, [anoNaHome]);

  // Sozinha, uma vez por conta. Marca-se como vista ao MOSTRAR. Depois, o cartão da Home.
  useEffect(() => {
    if (!sessao) { useAnoNaHome.setState({ ano: null, estreia: false }); return; }
    let vivo = true;
    void (async () => {
      const agora = new Date();
      const estacao = anoDaEstacao(agora);
      const qual = anoAMostrar(agora, await getAnoVistoEm().catch(() => null));
      if (qual === null) {
        // Já vista (ou fora da janela de aparecer sozinha): só o cartão, se houver story.
        if (estacao !== null && await haAnoEmMusica(estacao).catch(() => false) && vivo) useAnoNaHome.setState({ ano: estacao });
        return;
      }
      if (!vivo) return;
      useHistoriaDoAnoAFrente.setState({ aFrente: true });
      const r = await lerAnoEmMusica(qual).catch(() => null);
      if (!vivo) return;
      if (r && r !== 'indisponivel') {
        void setAnoVistoEm(String(qual)).catch(() => {});
        const naHome = qual === estacao;
        if (naHome) useAnoNaHome.setState({ ano: qual, estreia: true });
        pedidoAtual.current = -1;
        setFalhou(false);
        setAno(r);
        setAberta({ ano: qual, estreia: naHome, n: Date.now() });
      } else {
        // Sem música que chegue não há story; sem rede, tenta na próxima abertura.
        if (r === null) void setAnoVistoEm(String(qual)).catch(() => {});
        useHistoriaDoAnoAFrente.setState({ aFrente: false });
      }
    })();
    return () => { vivo = false; };
  }, [sessao]);

  // Pedida (o cartão, o Year in review): o eclipse começa já e a story carrega por baixo.
  useEffect(() => {
    if (!pedido.n || pedido.ano === null || !useAuth.getState().session) return;
    const n = pedido.n;
    const qual = pedido.ano;
    pedidoAtual.current = n;
    useHistoriaDoAnoAFrente.setState({ aFrente: true });
    setFalhou(false);
    setAno(null);
    setAberta({ ano: qual, estreia: false, n });
    void (async () => {
      const r = await lerAnoEmMusica(qual).catch(() => 'indisponivel' as const);
      if (pedidoAtual.current !== n) return;
      if (r === 'indisponivel') { avisarErro("Couldn't load your year. Try again in a moment."); setFalhou(true); }
      else if (!r) { avisarInfo(`Not enough music in ${qual} for a story.`); setFalhou(true); }
      else setAno(r);
    })();
  }, [pedido.n, pedido.ano]);

  const terminar = useCallback(() => {
    pedidoAtual.current = 0;
    setAberta(null);
    setAno(null);
    setFalhou(false);
    useHistoriaDoAnoAFrente.setState({ aFrente: false });
  }, []);

  if (!aberta || tapado) return null;
  return <StoryDoAno key={aberta.n} sessao={aberta} ano={ano} falhou={falhou} aoTerminar={terminar} />;
}

function StoryDoAno({ sessao, ano, falhou, aoTerminar }: {
  sessao: Sessao;
  ano: AnoEmMusica | null;
  falhou: boolean;
  aoTerminar: () => void;
}) {
  const safe = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pc = Platform.OS === 'web';
  const palco = useRef<ControloDoPalco>(null);
  // null: à espera (na estreia, o cartão entra primeiro).
  const [fase, setFase] = useState<FaseDaPassagem | null>(null);
  const faseRef = useRef<FaseDaPassagem | null>(null);
  faseRef.current = fase;
  const [origem, setOrigem] = useState<Origem | null>(null);
  const [comPagina, setComPagina] = useState(true);
  const pronta = useRef(false);
  const coberta = useRef(false);
  const aFechar = useRef(false);
  const origemRef = useRef<Origem | null>(null);
  const ecra = useRef({ width, height });
  ecra.current = { width, height };

  // As margens só contam ao abrir: a página não se refaz a meio por uma rotação.
  const margens = useRef(pc ? null : { topo: safe.top, baixo: safe.bottom }).current;
  const html = useMemo(
    () => (ano && comPagina ? paginaComDados(HISTORIA_DO_ANO_HTML, { ...ano.dados, modo: pc ? 'pc' : 'telefone', margens, aguardar: true }) : null),
    [ano, comPagina, pc, margens],
  );

  const medirOrigem = useCallback(async (): Promise<Origem | null> => {
    const medir = useOrigemDoAno.getState().medir;
    const o = medir ? await medir().catch(() => null) : null;
    return origemAVista(o, ecra.current.width, ecra.current.height) ? o : null;
  }, []);

  // Começar: a estreia deixa o cartão entrar (se ele estiver na Home); um toque, logo.
  useEffect(() => {
    let vivo = true;
    const comCartao = !!useOrigemDoAno.getState().medir;
    const espera = sessao.estreia ? (comCartao ? ESTREIA_MS : 250) : 0;
    const t = setTimeout(() => {
      void medirOrigem().then((o) => {
        if (!vivo || aFechar.current) return;
        origemRef.current = o;
        setOrigem(o);
        if (o) sinalizar('abrir');
        setFase('abrir');
      });
    }, espera);
    return () => { vivo = false; clearTimeout(t); };
  }, [sessao.estreia, medirOrigem]);

  const revelarSePuder = useCallback(() => {
    if (!coberta.current || !pronta.current || aFechar.current) return;
    palco.current?.comecar();
    setFase('revelar');
  }, []);

  const fechar = useCallback(() => {
    if (aFechar.current) return;
    aFechar.current = true;
    const f = faseRef.current;
    // Ainda à espera: não se viu nada, sai já.
    if (f === null) { aoTerminar(); return; }
    // A meio do eclipse a abrir: volta para trás dali.
    setFase(f === 'abrir' ? 'fechar' : 'tapar');
  }, [aoTerminar]);

  useEffect(() => { if (falhou) fechar(); }, [falhou, fechar]);

  // Uma WebView que não responde não deixa o ecrã às escuras para sempre.
  useEffect(() => {
    if (!html) return;
    const t = setTimeout(() => { pronta.current = true; revelarSePuder(); }, PRONTA_NO_MAXIMO_MS);
    return () => clearTimeout(t);
  }, [html, revelarSePuder]);

  const aoFimDaFase = useCallback((f: FaseDaPassagem) => {
    if (f === 'abrir') { coberta.current = true; revelarSePuder(); }
    else if (f === 'revelar') setFase('aberta');
    else if (f === 'tapar') {
      setComPagina(false);
      void medirOrigem().then((o) => { origemRef.current = o; setOrigem(o); setFase('fechar'); });
    } else if (f === 'fechar') {
      if (origemRef.current) sinalizar('pousar');
      aoTerminar();
    }
  }, [revelarSePuder, medirOrigem, aoTerminar]);

  const aGuardar = useRef(false);
  const aoMensagem = useCallback((m: unknown) => {
    if (!m || typeof m !== 'object') return;
    const msg = m as { tipo?: string; imagem?: unknown; nome?: unknown };
    if (msg.tipo === 'pronta') {
      pronta.current = true;
      revelarSePuder();
      // As fotos que não chegaram a tempo entram quando chegarem, uma a uma.
      if (ano) {
        for (const nome of fotosEmFalta(ano.dados)) {
          void fotoDoArtista(nome).then((url) => { if (url) palco.current?.fotos({ [nome.toLowerCase()]: url }); }).catch(() => {});
        }
      }
    } else if (msg.tipo === 'fechar') {
      fechar();
    } else if (msg.tipo === 'partilhar' && ano && typeof msg.imagem === 'string' && msg.imagem.startsWith('data:image/')) {
      const nome = typeof msg.nome === 'string' && /^[\w.-]+$/.test(msg.nome) ? msg.nome : `your-${ano.dados.ano}-on-duotone.jpg`;
      partilharImagem(msg.imagem, nome).catch(() => avisarErro("Couldn't share the image."));
    } else if (msg.tipo === 'guardarLista' && ano) {
      if (aGuardar.current) return;
      aGuardar.current = true;
      void (async () => {
        try {
          const faixas: Track[] = ano.top.map((f) => ({
            source: f.source as Track['source'], sourceId: f.sourceId, title: f.title, artist: f.artist,
            album: null, artworkUrl: f.artworkUrl, durationSeconds: f.durationSeconds,
          }));
          const nova = await createPlaylist(`Your ${ano.dados.ano} · Top songs`);
          await addTracksToPlaylist(nova.id, faixas);
          palco.current?.listaGuardada(true);
        } catch {
          aGuardar.current = false;
          palco.current?.listaGuardada(false);
        }
      })();
    }
  }, [ano, fechar, revelarSePuder]);

  if (fase === null) return null;
  const visivel = fase === 'revelar' || fase === 'aberta' || fase === 'tapar';
  return (
    <PalcoDaHistoria ref={palco} html={html} titulo={`Your ${sessao.ano}`} visivel={visivel} aoMensagem={aoMensagem} aoFechar={fechar}>
      <PassagemDaHistoria fase={fase} origem={origem} aoFim={aoFimDaFase} />
    </PalcoDaHistoria>
  );
}
