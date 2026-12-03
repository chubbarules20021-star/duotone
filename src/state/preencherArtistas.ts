import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { artistasDosVideosConhecidos, registarArtistasDoVideo } from '../lib/artistName';
import { idDaConta } from '../lib/idDaConta';
import { emRecuo } from '../lib/pedidosAoYouTube';
import {
  gastar, INTERVALO_MS, restamHoje, videosAResolver, type Orcamento,
} from '../lib/preencherArtistas';
import { lerArtistasPartilhados, partilharArtistas } from '../api/artistasDosVideos';
import { escutasNoAparelho } from '../api/listeningStats';
import { artistasDoVideoNoYtMusic } from '../api/ytMusic';
import { useConnectivity } from './connectivity';

/**
 * Quem corre o preenchimento dos artistas (3/12, `lib/preencherArtistas.ts`): uma volta
 * ao abrir a app e outra sempre que ela volta ao primeiro plano (no máximo uma a cada
 * 10 minutos). Primeiro a tabela partilhada, depois o YouTube Music, um vídeo a cada
 * 15 s, só com a app à vista, com rede e fora do recuo do YouTube, e até 120 por dia.
 * Uma falha para a volta: não há novas tentativas seguidas. As escutas são as que já
 * estão no aparelho (`escutasNoAparelho`): nenhum pedido ao Supabase por elas.
 */
const CHAVE_VISTOS = 'artistas-dos-videos:vistos:v1';
const CHAVE_ORCAMENTO = 'artistas-dos-videos:orcamento:v1';
/**
 * Os vídeos a que o YouTube Music não dá artista. Os que têm artista vivem na memória dos
 * artistas (`state/artistasDosVideos.ts`); se de lá saírem (o teto de 5000), voltam a ser
 * candidatos e a tabela partilhada responde sem ir ao YouTube.
 */
const MAXIMO_DE_VISTOS = 20_000;
const ESCRITA_A_CADA = 10;
const ENTRE_VOLTAS_MS = 10 * 60_000;
const ESPERA_AO_ABRIR_MS = 60_000;

/** Os que se perguntaram à tabela nesta sessão (para não se perguntar outra vez a cada volta). */
const perguntadosATabela = new Set<string>();
let aCorrer = false;
let ultimaVolta = 0;
let ligado = false;

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const podeAgora = () => AppState.currentState === 'active' && !useConnectivity.getState().offline && !emRecuo();

async function lerJson<T>(chave: string): Promise<T | null> {
  try { const v = await AsyncStorage.getItem(chave); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}

async function volta(): Promise<void> {
  if (aCorrer || Date.now() - ultimaVolta < ENTRE_VOLTAS_MS || !podeAgora()) return;
  aCorrer = true;
  ultimaVolta = Date.now();
  let orcamento = await lerJson<Orcamento>(CHAVE_ORCAMENTO);
  const vistos = new Set(await lerJson<string[]>(CHAVE_VISTOS) ?? []);
  const respostas: { videoId: string; artistas: string[] }[] = [];
  const escrever = async () => {
    if (respostas.length) await partilharArtistas(respostas.splice(0));
    const lista = [...vistos].slice(-MAXIMO_DE_VISTOS);
    await AsyncStorage.setItem(CHAVE_VISTOS, JSON.stringify(lista)).catch(() => {});
    await AsyncStorage.setItem(CHAVE_ORCAMENTO, JSON.stringify(orcamento)).catch(() => {});
  };
  try {
    if (!(await idDaConta())) return;
    if (restamHoje(orcamento, Date.now()) <= 0) return;
    // Só o histórico já guardado no aparelho: o preenchimento não pede escutas ao Supabase.
    const rows = await escutasNoAparelho();
    if (!rows?.length) return;
    const candidatos = videosAResolver(rows, { conhecidos: artistasDosVideosConhecidos(), vistos });
    if (!candidatos.length) return;

    // 1) O que outro aparelho já resolveu.
    const aPerguntar = candidatos.filter((id) => !perguntadosATabela.has(id));
    const partilhados = await lerArtistasPartilhados(aPerguntar);
    aPerguntar.forEach((id) => perguntadosATabela.add(id));
    for (const [id, nomes] of partilhados) {
      if (nomes.length) registarArtistasDoVideo(id, nomes);
      else vistos.add(id);
    }

    // 2) O resto, devagar.
    const falta = candidatos.filter((id) => !partilhados.has(id)).slice(0, restamHoje(orcamento, Date.now()));
    for (const id of falta) {
      await esperar(INTERVALO_MS);
      if (!podeAgora() || restamHoje(orcamento, Date.now()) <= 0) break;
      const nomes = await artistasDoVideoNoYtMusic(id);
      orcamento = gastar(orcamento, 1, Date.now());
      if (nomes === null) break;
      if (!nomes.length) vistos.add(id);
      respostas.push({ videoId: id, artistas: nomes });
      if (respostas.length >= ESCRITA_A_CADA) await escrever();
    }
  } catch {
    // Fica para a próxima volta.
  } finally {
    await escrever().catch(() => {});
    aCorrer = false;
  }
}

/** No arranque (`App.tsx`), depois de lidos os artistas guardados. */
export function ligarPreenchimentoDosArtistas(): void {
  if (ligado) return;
  ligado = true;
  setTimeout(() => { void volta(); }, ESPERA_AO_ABRIR_MS);
  AppState.addEventListener('change', (estado) => { if (estado === 'active') void volta(); });
}
