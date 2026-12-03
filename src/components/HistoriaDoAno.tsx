import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { haAnoEmMusica, lerAnoEmMusica } from '../api/anoEmMusica';
import { addTracksToPlaylist, createPlaylist } from '../api/playlists';
import { anoAMostrar, anoDaEstacao, paginaComDados, type AnoEmMusica } from '../lib/anoEmMusica';
import { avisarErro, avisarInfo } from '../lib/avisoDeRemocao';
import { partilharImagem } from '../lib/partilharImagem';
import { getAnoVistoEm, setAnoVistoEm } from '../lib/prefs';
import { useAbertura } from '../state/abertura';
import { useAuth } from '../state/auth';
import type { Track } from '../types';
import { HISTORIA_DO_ANO_HTML } from '../wrapped/historiaDoAno.gerado';
import { PalcoDaHistoria, type ControloDoPalco } from './PalcoDaHistoria';

/** Pedir a story de um ano, de fora (o Year in review). */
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
 */
export const useAnoNaHome = create<{ ano: number | null }>(() => ({ ano: null }));

/**
 * "Your 2026" (2/12/2026, `docs/wrapped-faixas-maquete.html`): a story do ano em
 * faixas de metal. Aparece sozinha uma vez por conta (em dezembro, ou na primeira
 * semana de janeiro para o ano que acabou); depois fica num cartão na Home, por cima
 * da Daily mix (CartaoDoAno), e no Year in review.
 *
 * A página é o src/wrapped/historia.html (WebGL); o iPhone mostra-a numa WebView e
 * o PC num iframe (PalcoDaHistoria). As contas são o lib/anoEmMusica.ts.
 */
export function HistoriaDoAno() {
  const sessao = useAuth((s) => s.session);
  const tapado = useAbertura((s) => s.aFrente);
  const pedido = usePedido();
  const [ano, setAno] = useState<AnoEmMusica | null>(null);

  // Sozinha, uma vez por conta. Marca-se como vista ao MOSTRAR. Depois, o cartão da Home.
  useEffect(() => {
    if (!sessao) { useAnoNaHome.setState({ ano: null }); return; }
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
        if (qual === estacao) useAnoNaHome.setState({ ano: qual });
        setAno(r);
      } else {
        // Sem música que chegue não há story; sem rede, tenta na próxima abertura.
        if (r === null) void setAnoVistoEm(String(qual)).catch(() => {});
        useHistoriaDoAnoAFrente.setState({ aFrente: false });
      }
    })();
    return () => { vivo = false; };
  }, [sessao]);

  // Pedida pelo Year in review.
  useEffect(() => {
    if (!pedido.n || pedido.ano === null || !sessao) return;
    let vivo = true;
    const qual = pedido.ano;
    void (async () => {
      const r = await lerAnoEmMusica(qual).catch(() => 'indisponivel' as const);
      if (!vivo) return;
      if (r === 'indisponivel') avisarErro("Couldn't load your year. Try again in a moment.");
      else if (!r) avisarInfo(`Not enough music in ${qual} for a story.`);
      else { useHistoriaDoAnoAFrente.setState({ aFrente: true }); setAno(r); }
    })();
    return () => { vivo = false; };
  }, [pedido.n, pedido.ano, sessao]);

  const fechar = useCallback(() => {
    setAno(null);
    useHistoriaDoAnoAFrente.setState({ aFrente: false });
  }, []);

  if (!ano || tapado) return null;
  return <StoryDoAno ano={ano} aoFechar={fechar} />;
}

function StoryDoAno({ ano, aoFechar }: { ano: AnoEmMusica; aoFechar: () => void }) {
  const safe = useSafeAreaInsets();
  const pc = Platform.OS === 'web';
  const palco = useRef<ControloDoPalco>(null);
  // As margens só contam ao abrir: a página não se refaz a meio por uma rotação.
  const margens = useRef(pc ? null : { topo: safe.top, baixo: safe.bottom }).current;
  const html = useMemo(
    () => paginaComDados(HISTORIA_DO_ANO_HTML, { ...ano.dados, modo: pc ? 'pc' : 'telefone', margens }),
    [ano, pc, margens],
  );
  const aGuardar = useRef(false);

  const aoMensagem = useCallback((m: unknown) => {
    if (!m || typeof m !== 'object') return;
    const msg = m as { tipo?: string; imagem?: unknown; nome?: unknown };
    if (msg.tipo === 'fechar') {
      aoFechar();
    } else if (msg.tipo === 'partilhar' && typeof msg.imagem === 'string' && msg.imagem.startsWith('data:image/')) {
      const nome = typeof msg.nome === 'string' && /^[\w.-]+$/.test(msg.nome) ? msg.nome : `your-${ano.dados.ano}-on-duotone.jpg`;
      partilharImagem(msg.imagem, nome).catch(() => avisarErro("Couldn't share the image."));
    } else if (msg.tipo === 'guardarLista') {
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
  }, [ano, aoFechar]);

  return <PalcoDaHistoria ref={palco} html={html} titulo={`Your ${ano.dados.ano}`} aoMensagem={aoMensagem} aoFechar={aoFechar} />;
}
