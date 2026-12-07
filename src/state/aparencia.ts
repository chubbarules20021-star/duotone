import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  alternarBotao, alternarSecao, aplicarTema, capaDoTema, comVidroDeOrigem, lerAparencia, moverSecao, PADRAO, temaDe,
  type Aparencia, type BotaoDoLeitor, type IdDoTema, type SecaoDaHome,
} from '../lib/aparencia';
import { useCapaIOS } from './capaIOS';

/**
 * A personalização do iPhone (10/10, `lib/aparencia.ts`): a store que o leitor,
 * a barra de baixo, as listas e o fundo leem. Fica no aparelho
 * (`pref:aparencia`): o iPhone e o PC não se parecem, e não custa nada ao
 * Supabase. Carrega no arranque (`App.tsx`); até lá, o de sempre.
 */
const CHAVE = 'pref:aparencia';

type Estado = Aparencia & {
  carregar: () => Promise<void>;
  mudar: <K extends keyof Aparencia>(chave: K, valor: Aparencia[K]) => void;
  /** O aspeto do tema, e o estilo da capa dele (esse vive em `state/capaIOS.ts`). */
  escolherTema: (id: IdDoTema) => void;
  alternarBotao: (b: BotaoDoLeitor) => void;
  alternarSecao: (s: SecaoDaHome) => void;
  moverSecao: (s: SecaoDaHome, para: 'cima' | 'baixo' | 'topo') => void;
  /** Põe um aspeto inteiro de uma vez (um preset do Customise, 26/11). */
  restaurar: (a: Aparencia) => void;
};

function guardar(a: Aparencia): void {
  void AsyncStorage.setItem(CHAVE, JSON.stringify(a)).catch(() => {});
}
function soAparencia(s: Estado): Aparencia {
  const { carregar: _c, mudar: _m, escolherTema: _e, alternarBotao: _a, alternarSecao: _s, moverSecao: _v, restaurar: _r, ...a } = s;
  return a;
}

/** O aspeto de agora, sem as funções da store (para guardar um preset). */
export function aparenciaAtual(): Aparencia {
  return soAparencia(useAparencia.getState());
}

export const useAparencia = create<Estado>((set, get) => ({
  ...PADRAO,
  carregar: async () => {
    try {
      const v = await AsyncStorage.getItem(CHAVE);
      if (!v) { await AsyncStorage.setItem(CHAVE, JSON.stringify(PADRAO)); await AsyncStorage.setItem('pref:studio-v18', '1'); return; }
      const guardado = JSON.parse(v);
      const lida = lerAparencia(guardado);
      // O vidro de origem (1/12): quem o tinha desligado passa uma vez a tê-lo, e
      // guarda-se logo que passou, para que desligá-lo depois fique.
      const studio = await AsyncStorage.getItem('pref:studio-v18');
      if (!studio) {
        // Preserve the previous appearance for recovery; only presentation changes.
        if (!(await AsyncStorage.getItem('pref:studio-v18:previous'))) await AsyncStorage.setItem('pref:studio-v18:previous', v);
        const clean = { ...lida, fundoApp: PADRAO.fundoApp, topo: PADRAO.topo,
          titulo: PADRAO.titulo, barra: PADRAO.barra, play: PADRAO.play,
          metalNoPlay: true, controlos: PADRAO.controlos, flutuar: false,
          fundoLeitor: PADRAO.fundoLeitor, vidro: false, vidroDeOrigem: true,
          fundoDaMusica: false };
        set(clean);
        await AsyncStorage.setItem(CHAVE, JSON.stringify(clean));
        await AsyncStorage.setItem('pref:studio-v18', '1');
      } else {
        const comVidro = comVidroDeOrigem(guardado, lida);
        set(comVidro);
        if (comVidro !== lida) guardar(comVidro);
      }
    } catch { /* fica o de sempre */ }
  },
  mudar: (chave, valor) => {
    set({ [chave]: valor } as Partial<Aparencia>);
    guardar(soAparencia(get()));
  },
  escolherTema: (id) => {
    set(aplicarTema(id, soAparencia(get())));
    guardar(soAparencia(get()));
    useCapaIOS.getState().setStyle(capaDoTema(id));
  },
  alternarBotao: (b) => {
    set({ botoes: alternarBotao(get().botoes, b) });
    guardar(soAparencia(get()));
  },
  alternarSecao: (secao) => {
    set({ escondidasDaHome: alternarSecao(get().escondidasDaHome, secao) });
    guardar(soAparencia(get()));
  },
  moverSecao: (secao, para) => {
    set({ secoesDaHome: moverSecao(get().secoesDaHome, secao, para) });
    guardar(soAparencia(get()));
  },
  restaurar: (a) => {
    set(lerAparencia(a));
    guardar(soAparencia(get()));
  },
}));

/** O tema que as opções de agora (e o estilo da capa) fazem, ou "custom". */
export function useTemaDaAparencia(): IdDoTema | 'custom' {
  const capa = useCapaIOS((s) => s.style);
  return useAparencia((s) => temaDe(soAparencia(s), capa));
}
