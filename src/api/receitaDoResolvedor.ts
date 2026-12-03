import AsyncStorage from '@react-native-async-storage/async-storage';
import { lerReceita, type Receita } from '../lib/receitaDoResolvedor';

/**
 * Ir buscar e guardar a receita do resolvedor (3/12): o que valida e aplica é
 * o `src/lib/receitaDoResolvedor.ts`.
 *
 * - **Nunca atrasa uma música.** A cascata lê a que está em memória (ou no
 *   disco, uma vez por arranque); ir ao portfólio é sempre por trás.
 * - **Quanto custa:** um GET de ~2 KB ao portfólio (Vercel, não o Supabase)
 *   no máximo a cada `PRAZO_MS`, mais um quando a cascata falha toda (no máximo
 *   a cada `DEPOIS_DE_FALHAR_MS`), que é quando pode haver uma correção à
 *   espera. Nenhum pedido ao YouTube.
 * - **Sem rede ou com o ficheiro estragado**, fica a que havia. **Um 404**
 *   (o ficheiro tirado do portfólio) volta aos valores de origem.
 */

export const URL_DA_RECEITA = 'https://joaoafonso.vercel.app/ota/resolvedor.json';
const CHAVE = 'duotone:receita-do-resolvedor';
/** De quanto em quanto tempo se vai ver se há receita nova. */
export const PRAZO_MS = 2 * 60 * 60 * 1000;
/** Depois de a cascata falhar toda, ir ver outra vez, mas não mais do que isto. */
export const DEPOIS_DE_FALHAR_MS = 10 * 60 * 1000;
const ESPERA_MAXIMA_MS = 10_000;

let receita: Receita | null = null;
let verificadaEm = 0;
/** Só em memória: sem rede, cada música não volta a tentar (no máximo a cada 10 min). */
let tentadaEm = 0;
let carregar: Promise<void> | null = null;
let emCurso: Promise<void> | null = null;

function lerDoDisco(): Promise<void> {
  carregar ??= (async () => {
    try {
      const guardada = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? 'null');
      if (guardada && typeof guardada.verificadaEm === 'number') {
        verificadaEm = guardada.verificadaEm;
        receita = lerReceita(guardada.bruto);
      }
    } catch {
      // Um disco estragado é o mesmo que não ter receita.
    }
  })();
  return carregar;
}

/** A receita a usar agora (`null` = os valores de origem). Se estiver velha, vai buscar outra por trás. */
export async function receitaAtual(): Promise<Receita | null> {
  await lerDoDisco();
  if (Date.now() - verificadaEm >= PRAZO_MS) void atualizarReceita();
  return receita;
}

/** Vai ao portfólio se a última vez já foi há mais de `prazoMs`. Nunca lança. */
export async function atualizarReceita(prazoMs = PRAZO_MS): Promise<void> {
  await lerDoDisco();
  if (emCurso) return emCurso;
  if (Date.now() - verificadaEm < prazoMs || Date.now() - tentadaEm < DEPOIS_DE_FALHAR_MS) return;
  tentadaEm = Date.now();
  emCurso = (async () => {
    const controlador = new AbortController();
    const relogio = setTimeout(() => controlador.abort(), ESPERA_MAXIMA_MS);
    try {
      const res = await fetch(URL_DA_RECEITA, { cache: 'no-store', signal: controlador.signal });
      if (res.status === 404) {
        await guardar(null);
        return;
      }
      if (!res.ok) return;
      const bruto = await res.json();
      // Um ficheiro que não é uma receita não apaga a que estava a funcionar.
      if (lerReceita(bruto)) await guardar(bruto);
    } catch {
      // Sem rede: fica a que havia, e tenta-se no próximo prazo.
    } finally {
      clearTimeout(relogio);
      emCurso = null;
    }
  })();
  return emCurso;
}

async function guardar(bruto: unknown): Promise<void> {
  receita = lerReceita(bruto);
  verificadaEm = Date.now();
  await AsyncStorage.setItem(CHAVE, JSON.stringify({ verificadaEm, bruto })).catch(() => {});
}

/** A cascata falhou toda: pode haver uma receita nova à espera (no máximo a cada 10 min). */
export function pedirReceitaNova(): void {
  void atualizarReceita(DEPOIS_DE_FALHAR_MS);
}

/** Só para os testes: esquecer o que está em memória. */
export function esquecerReceitaEmMemoria(): void {
  receita = null;
  verificadaEm = 0;
  tentadaEm = 0;
  carregar = null;
  emCurso = null;
}
