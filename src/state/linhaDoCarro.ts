import { Platform } from 'react-native';
import { definirLinhaDoAlbum } from '../../modules/duotone-remote-commands';
import { linhaDoNowPlaying, rotuloDaOrigem, ROTULO_DO_JAM } from '../lib/origemDaFila';
import { trackKey } from '../lib/shuffle';
import { useOuvirJuntos } from './ouvirJuntos';
import { usePlayer } from './player';

/**
 * A linha de origem no Now Playing do sistema (3/12, plano H2/H3, a maquete
 * `docs/carro-maquete.html`): no carro e no ecrã bloqueado, a terceira linha diz de
 * onde vem a música, com a mesma frase do topo do leitor (`rotuloDaOrigem`). Só iPhone;
 * escreve só quando a frase muda. Sem o binário novo (`setAlbumLine`), não faz nada.
 */
let ligada = false;

function linhaAgora(): string {
  if (useOuvirJuntos.getState().sessao) return linhaDoNowPlaying(ROTULO_DO_JAM);
  const s = usePlayer.getState();
  if (!s.current) return '';
  const chave = trackKey(s.current);
  return linhaDoNowPlaying(rotuloDaOrigem(s.origemDaFila, { sugerida: s.sugeridas.includes(chave), doRadio: s.doRadio.includes(chave) }));
}

/** No arranque (`App.tsx`). */
export function ligarLinhaDoCarro(): void {
  if (ligada || Platform.OS !== 'ios') return;
  ligada = true;
  let ultima: string | null = null;
  let faixa: unknown = null;
  const aplicar = () => {
    const s = usePlayer.getState();
    const linha = linhaAgora();
    // A cada música nova reescreve-se (o expo-video limpa o Now Playing ao trocar).
    if (linha === ultima && s.current === faixa) return;
    ultima = linha;
    faixa = s.current;
    definirLinhaDoAlbum(linha);
  };
  usePlayer.subscribe((s, p) => {
    if (s.current !== p.current || s.origemDaFila !== p.origemDaFila || s.sugeridas !== p.sugeridas || s.doRadio !== p.doRadio) aplicar();
  });
  useOuvirJuntos.subscribe((s, p) => { if (!!s.sessao !== !!p.sessao) aplicar(); });
  aplicar();
}
