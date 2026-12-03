import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { abrirHistoriaDoAno, useAnoNaHome, useOrigemDoAno, useSinalDoCartao } from '../components/HistoriaDoAno';
import type { Origem } from '../components/PassagemDaHistoria';
import { useAbertura } from '../state/abertura';
import { criarPintorDoCartao, faixaDeLuz, flutuacao, FORMA_PC } from '../wrapped/cartaoDoAno';
import { COR, ESP, FONT, RAIO, TIPO } from './tokens.web';
import { Button, marcar } from './ui.web';

type Controlo = { entrada(): void; abrir(): void; pousar(): void };

/**
 * "Your 2026" na Home do PC (3/12/2026): por cima do "Continue" e da Daily mix, a
 * toda a largura, com a forma dos dois (o quadrado de 132 à esquerda, a etiqueta, o
 * título, o botão). Depois de aparecer uma vez, a story fica aqui durante a época.
 *
 * O fundo é WebGL (`wrapped/cartaoDoAno.ts`, a maquete `docs/cartao-holografico-maquete.html`):
 * o holográfico só nas fitas dos cantos da direita, o quadrado com as duas luas, e o
 * cartão a flutuar e a inclinar com o rato. Metal, sem roxo. A 30 fotogramas quando só
 * flutua, a 60 com o rato perto; parado com a janela escondida ou o cartão fora de vista.
 * Sem WebGL fica o cartão de antes (o logótipo no quadrado e o fundo em gradiente).
 */
export function CartaoDoAno({ ano }: { ano: number }) {
  const V = View as any;
  const lugar = useRef<View>(null);
  const cartao = useRef<View>(null);
  const textos = useRef<View>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const controlo = useRef<Controlo | null>(null);
  const [comGL, setComGL] = useState(true);
  const tapado = useAbertura((s) => s.aFrente);
  // A estreia gasta-se ao montar: o cartão entra uma vez.
  const estreia = useRef(useAnoNaHome.getState().estreia).current;
  useEffect(() => { if (estreia) useAnoNaHome.setState({ estreia: false }); }, [estreia]);

  useEffect(() => {
    const noLugar = lugar.current as unknown as HTMLElement | null;
    const noCartao = cartao.current as unknown as HTMLElement | null;
    const noTextos = textos.current as unknown as HTMLElement | null;
    const cv = canvas.current;
    const pintor = cv && noLugar && noCartao ? criarPintorDoCartao(cv, FORMA_PC) : null;
    if (!pintor || !noLugar || !noCartao) { setComGL(false); return; }

    const t0 = performance.now();
    let antes = t0, ultimo = 0, pedido = 0, visivel = true;
    const P: [number, number] = [0, 0];
    let rato: { P: [number, number]; em: number } | null = null;
    let IN = estreia ? 0 : 1, entrada: number | null = null, FL = 0, sw0 = estreia ? Infinity : t0 + 600;
    const eo = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

    const ciclo = (agora: number) => {
      pedido = 0;
      if (!visivel || document.hidden) return;
      pedido = requestAnimationFrame(ciclo);
      const comRato = !!rato && agora - rato.em < 2000;
      // Só a flutuar, 30 fotogramas chegam; com o rato, os 60.
      if (!comRato && entrada === null && FL < 0.02 && agora - ultimo < 32) return;
      const dt = Math.min(0.1, (agora - antes) / 1000);
      antes = agora; ultimo = agora;
      const t = (agora - t0) / 1000;
      const alvo = comRato ? rato!.P : flutuacao(t, 1.7);
      P[0] += (alvo[0] - P[0]) * Math.min(1, dt * 4);
      P[1] += (alvo[1] - P[1]) * Math.min(1, dt * 4);
      if (entrada !== null) { const k = (agora - entrada) / 1300; IN = eo(k); if (k >= 1) { IN = 1; entrada = null; } }
      FL *= Math.exp(-dt * 2.6);
      if (agora - sw0 > 9000) sw0 = agora;
      // No PC o cartão é largo: inclina menos do que no iPhone.
      const bob = Math.sin(t * 1.15 + 1.7) * 1.6;
      const esc = (0.97 + 0.03 * IN) * (1 + FL * 0.02);
      noCartao.style.transform = `perspective(1400px) translateY(${(bob + (1 - IN) * 12).toFixed(2)}px) rotateX(${(P[1] * 3).toFixed(2)}deg) rotateY(${(P[0] * 3.5).toFixed(2)}deg) scale(${esc.toFixed(4)})`;
      noCartao.style.opacity = String(Math.min(1, IN * 2.2));
      noCartao.style.boxShadow = `${(-P[0] * 8).toFixed(1)}px ${(12 + P[1] * 6 - bob).toFixed(1)}px 30px rgba(0,0,0,.45), inset 0 0 0 1px ${COR.linhaSuave}`;
      if (noTextos) noTextos.style.opacity = String(Math.min(1, Math.max(0, (IN - 0.35) / 0.45)));
      pintor.pintar({ t, P, IN, FL, SW: faixaDeLuz(agora - sw0, noCartao.clientWidth / Math.max(1, noCartao.clientHeight)) });
    };
    const andar = () => { if (!pedido && visivel && !document.hidden) { antes = performance.now(); pedido = requestAnimationFrame(ciclo); } };

    // O rato: a inclinação segue-o perto do cartão (o lugar não mexe; é por ele que se mede).
    const aoMover = (e: PointerEvent) => {
      const r = noLugar.getBoundingClientRect();
      if (!r.width) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
      const perto = Math.max(0, 1 - Math.max(0, Math.hypot(nx * 0.6, ny * 0.35) - 0.9));
      if (perto <= 0) return;
      rato = { P: [Math.max(-1, Math.min(1, nx)) * perto, Math.max(-1, Math.min(1, ny)) * perto], em: performance.now() };
    };
    window.addEventListener('pointermove', aoMover, { passive: true });
    const aoMudarVisibilidade = () => andar();
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([e]) => { visivel = !!e?.isIntersecting; andar(); })
      : null;
    io?.observe(noLugar);

    controlo.current = {
      entrada() { entrada = performance.now(); IN = 0; sw0 = entrada + 250; andar(); },
      abrir() { FL = 1; sw0 = performance.now(); andar(); },
      pousar() { FL = 0.45; sw0 = performance.now() + 150; andar(); },
    };
    andar();
    return () => {
      cancelAnimationFrame(pedido);
      window.removeEventListener('pointermove', aoMover);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      io?.disconnect();
      controlo.current = null;
      pintor.destruir();
    };
  }, [estreia]);

  // A estreia: depois de a abertura sair da frente.
  const entrou = useRef(false);
  useEffect(() => {
    if (!estreia || entrou.current || tapado) return;
    entrou.current = true;
    controlo.current?.entrada();
  }, [estreia, tapado]);

  // A passagem sai daqui (o clarão) e volta para aqui (pousa).
  const sinal = useSinalDoCartao((s) => s.n);
  useEffect(() => {
    const tipo = useSinalDoCartao.getState().tipo;
    if (!sinal || !tipo) return;
    if (tipo === 'abrir') controlo.current?.abrir(); else controlo.current?.pousar();
  }, [sinal]);

  // Onde está o cartão, para o eclipse nascer nele.
  useEffect(() => {
    const medir = async (): Promise<Origem | null> => {
      const no = lugar.current as unknown as HTMLElement | null;
      const r = no?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
    };
    useOrigemDoAno.setState({ medir });
    return () => { if (useOrigemDoAno.getState().medir === medir) useOrigemDoAno.setState({ medir: null }); };
  }, []);

  return <View ref={lugar} style={estilos.lugar}>
    <V ref={cartao} {...marcar('cartao', 'brilho')} style={[estilos.cartao, !comGL && { backgroundImage: `linear-gradient(120deg, ${COR.hover} 0%, ${COR.painel} 45%, ${COR.fundo} 100%)` }]}>
      {comGL ? React.createElement('canvas', { ref: canvas, style: { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' } }) : null}
      {/* Com WebGL o quadrado é desenhado (as luas juntam-se na entrada); este só guarda o lugar. */}
      <View style={[estilos.quadrado, comGL && estilos.quadradoVazio]}>
        {!comGL ? <Image source={require('../../assets/auth-logo.png')} style={{ width: 84, height: 84 }} resizeMode="contain" /> : null}
      </View>
      <View ref={textos} style={estilos.texto}>
        <Text style={estilos.etiqueta}>Your year in music</Text>
        <Text numberOfLines={1} style={estilos.titulo}>Your {ano}</Text>
        <Text numberOfLines={1} style={estilos.legenda}>Your minutes, top artists and song of the year.</Text>
        <View style={{ alignSelf: 'flex-start', marginTop: ESP.md }}>
          <Button icon="play" onPress={() => abrirHistoriaDoAno(ano)}>{`Watch your ${ano}`}</Button>
        </View>
      </View>
    </V>
  </View>;
}

const estilos = StyleSheet.create({
  lugar: { flexBasis: '100%' } as any,
  cartao: { flexDirection: 'row', alignItems: 'center', gap: ESP.lg, padding: ESP.lg, height: 164, borderRadius: RAIO.superficie,
    overflow: 'hidden', backgroundColor: COR.fundo, boxShadow: `inset 0 0 0 1px ${COR.linhaSuave}` } as any,
  quadrado: { width: 132, height: 132, flexShrink: 0, borderRadius: RAIO.cartao, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COR.fundo, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  quadradoVazio: { backgroundColor: 'transparent', borderColor: 'transparent' },
  texto: { flex: 1, minWidth: 0, gap: 3 },
  etiqueta: { ...TIPO.micro, color: 'rgba(233,234,238,0.62)' },
  titulo: { fontFamily: FONT.display, fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: COR.texto, marginTop: 2 },
  legenda: { ...TIPO.corpo, color: COR.textoMedio },
});
