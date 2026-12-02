import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { limitarFim, limitarInicio, relogioDoCorte } from '../lib/corteDaFaixa';
import { COR, RAIO, TIPO } from './tokens.web';
import { marcar } from './ui.web';

/** O RNW desenha uma View como <div>, mas os tipos do RN não conhecem `role`, `tabIndex` nem `onKeyDown`. */
const V = View as any;

type Qual = 'inicio' | 'fim';

/**
 * A barra do início e do fim de uma música, no PC (1/12, lib/corteDaFaixa.ts).
 *
 * A forma da barra da velocidade do PC (`BarraVelocidade.web.tsx`): o trilho
 * fino, o troço escolhido aceso, as bolas de metal. Duas bolas: o rato agarra
 * a mais próxima de onde carregou, e o tempo dela aparece por cima enquanto se
 * arrasta. Só se guarda ao largar.
 *
 * Teclado: cada bola é um `slider` à parte. As setas andam um segundo, com
 * shift cinco; Home e End vão aos extremos que ela pode ter.
 */
export function BarraDoCorte({
  duracaoS, inicioS, fimS, posicaoS, aoMudar,
}: {
  duracaoS: number;
  inicioS: number;
  fimS: number;
  /** Onde a música vai, quando é a que toca: uma risca no trilho. */
  posicaoS: number | null;
  aoMudar: (inicioS: number, fimS: number) => void;
}) {
  const trilho = useRef<any>(null);
  const [previa, setPrevia] = useState<{ inicio: number; fim: number; qual: Qual } | null>(null);
  // Uma mudança de fora (o "Set to now", o outro aparelho) cancela o arrasto por aplicar.
  useEffect(() => { setPrevia(null); }, [inicioS, fimS, duracaoS]);

  const segundosEm = useCallback((clientX: number) => {
    const r = trilho.current?.getBoundingClientRect?.();
    if (!r?.width) return 0;
    return (Math.max(0, Math.min(clientX - r.left, r.width)) / r.width) * duracaoS;
  }, [duracaoS]);

  const arrastar = useCallback((e: any) => {
    e.preventDefault?.();
    const x0 = e.clientX ?? e.touches?.[0]?.clientX;
    if (typeof x0 !== 'number') return;
    const s0 = segundosEm(x0);
    const qual: Qual = Math.abs(s0 - inicioS) < Math.abs(s0 - fimS) || (Math.abs(s0 - inicioS) === Math.abs(s0 - fimS) && s0 < inicioS) ? 'inicio' : 'fim';
    let atual = { inicio: inicioS, fim: fimS, qual };
    const aplicar = (s: number) => {
      atual = qual === 'inicio'
        ? { ...atual, inicio: limitarInicio(s, atual.fim, duracaoS) }
        : { ...atual, fim: limitarFim(s, atual.inicio, duracaoS) };
      setPrevia(atual);
    };
    aplicar(s0);
    const mover = (ev: any) => {
      const x = ev.clientX ?? ev.touches?.[0]?.clientX;
      if (typeof x === 'number') aplicar(segundosEm(x));
    };
    const largar = () => {
      window.removeEventListener('mousemove', mover);
      window.removeEventListener('mouseup', largar);
      window.removeEventListener('touchmove', mover);
      window.removeEventListener('touchend', largar);
      setPrevia(null);
      if (atual.inicio !== inicioS || atual.fim !== fimS) aoMudar(atual.inicio, atual.fim);
    };
    window.addEventListener('mousemove', mover);
    window.addEventListener('mouseup', largar);
    window.addEventListener('touchmove', mover);
    window.addEventListener('touchend', largar);
  }, [aoMudar, duracaoS, fimS, inicioS, segundosEm]);

  const teclas = (qual: Qual) => (e: any) => {
    const passo = e.shiftKey ? 5 : 1;
    let alvo: number | null = null;
    const agora = qual === 'inicio' ? inicioS : fimS;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') alvo = agora + passo;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') alvo = agora - passo;
    if (e.key === 'Home') alvo = 0;
    if (e.key === 'End') alvo = duracaoS;
    if (alvo == null) return;
    e.preventDefault();
    if (qual === 'inicio') {
      const novo = limitarInicio(alvo, fimS, duracaoS);
      if (novo !== inicioS) aoMudar(novo, fimS);
    } else {
      const novo = limitarFim(alvo, inicioS, duracaoS);
      if (novo !== fimS) aoMudar(inicioS, novo);
    }
  };

  const inicio = previa?.inicio ?? inicioS;
  const fim = previa?.fim ?? fimS;
  const fr = (s: number) => (duracaoS > 0 ? Math.max(0, Math.min(1, s / duracaoS)) : 0);
  const fInicio = fr(inicio), fFim = fr(fim);

  const bola = (qual: Qual, f: number, s: number) => (
    <V
      key={qual}
      role="slider"
      aria-label={qual === 'inicio' ? 'Start' : 'End'}
      aria-valuemin={0}
      aria-valuemax={Math.round(duracaoS)}
      aria-valuenow={Math.round(s)}
      aria-valuetext={relogioDoCorte(s)}
      tabIndex={0}
      onKeyDown={teclas(qual)}
      style={{
        position: 'absolute', top: '50%', left: `${f * 100}%`, width: 16, height: 16, marginTop: -8, marginLeft: -8,
        borderRadius: 8, zIndex: 1, cursor: 'grab',
        backgroundImage: 'radial-gradient(circle at 35% 30%, #fff, #C9CBD1 60%, #8E9199)', boxShadow: '0 3px 10px rgba(0,0,0,.6)',
      }}
    />
  );

  return (
    <View>
      {/* O tempo da bola que se arrasta, por cima dela. Altura fixa: nada salta. */}
      <View pointerEvents="none" style={{ height: 18 }}>
        {previa ? (
          <Text style={[TIPO.numero, {
            position: 'absolute', left: `${(previa.qual === 'inicio' ? fInicio : fFim) * 100}%`, width: 60, marginLeft: -30,
            textAlign: 'center', color: COR.texto, fontSize: 12,
          }]}>
            {relogioDoCorte(previa.qual === 'inicio' ? previa.inicio : previa.fim)}
          </Text>
        ) : null}
      </View>
      <V
        ref={trilho}
        onMouseDown={arrastar}
        onTouchStart={arrastar}
        {...marcar('calha')}
        style={{ height: 26, justifyContent: 'center', cursor: 'pointer' }}
      >
        <View style={{ height: 4, backgroundColor: 'rgba(233,234,238,0.08)', borderRadius: RAIO.pilula, overflow: 'hidden' }}>
          {/* O troço que se ouve; acende na cor do tema com o rato por cima, como a barra da velocidade. */}
          <V {...marcar('cheio')} style={{ position: 'absolute', left: `${fInicio * 100}%`, width: `${(fFim - fInicio) * 100}%`, height: 4, backgroundColor: COR.texto }} />
        </View>
        {posicaoS != null && duracaoS > 0 ? (
          <V pointerEvents="none" style={{
            position: 'absolute', left: `${fr(posicaoS) * 100}%`, top: '50%', width: 2, height: 12, marginTop: -6, marginLeft: -1,
            borderRadius: 1, backgroundColor: COR.textoFraco,
          }} />
        ) : null}
        {bola('inicio', fInicio, inicio)}
        {bola('fim', fFim, fim)}
      </V>
    </View>
  );
}
