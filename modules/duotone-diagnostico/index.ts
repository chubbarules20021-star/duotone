import { requireOptionalNativeModule } from 'expo';

/**
 * Ponte para o MetricKit (ver ios/DuotoneDiagnosticoModule.swift). `null` num
 * binário sem o módulo, e aí a app conta só o que o JS vê.
 */
const nativo = requireOptionalNativeModule<{
  lerEApagar(): string;
  cpuDoProcesso?(): string;
  estadoDeEnergia?(): { termico?: unknown; poupanca?: unknown };
  definirFluidez?(alta: boolean): void;
  medirFotogramas?(ms: number): void;
  lerFotogramas?(): { quadros?: unknown; perdidos?: unknown; maiorMs?: unknown; maiorEmMs?: unknown; primeiroMs?: unknown; periodoMs?: unknown };
}>('DuotoneDiagnostico');

/**
 * Os fotogramas da thread principal numa janela de tempo (30/11). `maiorEmMs`: quando
 * acabou o pior intervalo (1/12; -1 num binário anterior).
 */
export type Fotogramas = { quadros: number; perdidos: number; maiorMs: number; maiorEmMs: number; primeiroMs: number; periodoMs: number };

/**
 * Começa a contar os fotogramas da thread principal durante `ms`
 * (ios/DuotoneMedidorDeFotogramas.swift): a abertura do leitor mede-se com isto.
 * Num binário sem a função (anterior a 30/11), não faz nada.
 */
export function medirFotogramas(ms: number): boolean {
  try {
    if (!nativo?.medirFotogramas) return false;
    nativo.medirFotogramas(ms);
    return true;
  } catch {
    return false;
  }
}

/** O que se contou desde o último `medirFotogramas`. `null` sem a função. */
export function lerFotogramas(): Fotogramas | null {
  try {
    const f = nativo?.lerFotogramas?.();
    if (!f) return null;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : -1);
    return { quadros: n(f.quadros), perdidos: n(f.perdidos), maiorMs: n(f.maiorMs), maiorEmMs: n(f.maiorEmMs), primeiroMs: n(f.primeiroMs), periodoMs: n(f.periodoMs) };
  } catch {
    return null;
  }
}

/**
 * Os 120 Hz das animações (3/10, ios/DuotoneFluidez.swift): ligados durante
 * as transições e os gestos, desligados em repouso. Num binário sem a função
 * (anterior a 3/10), não faz nada. Quem decide é `src/state/fluidez.ts`.
 */
export function definirFluidez(alta: boolean): void {
  try { nativo?.definirFluidez?.(alta); } catch { /* sem 120 Hz, como antes */ }
}

/** Os resumos que o iOS entregou desde a última leitura. Ler apaga-os. */
export function lerDiagnosticosDoSistema(): unknown[] {
  try {
    const lista = JSON.parse(nativo?.lerEApagar() ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

/**
 * O CPU gasto pelo processo até agora (total e por thread viva) e o estado
 * térmico. `null` num binário sem a função (anterior a 1/10) ou se falhar.
 * Ver `lib/energiaEmSegundoPlano.ts`.
 */
export function cpuDoProcesso(): unknown {
  try {
    const texto = nativo?.cpuDoProcesso?.();
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

const TERMICOS = new Set(['nominal', 'fair', 'serious', 'critical']);

/**
 * O estado térmico e o modo de poupança, agora (2/10). Leve: é o Smart Cache
 * que pergunta, a cada música (`lib/adiantarFaixas.ts`). `null` num binário
 * sem a função, e aí adianta-se como sempre.
 */
export function estadoDeEnergia(): { termico: 'nominal' | 'fair' | 'serious' | 'critical' | 'unknown'; poupanca: boolean } | null {
  try {
    const e = nativo?.estadoDeEnergia?.();
    if (!e) return null;
    const termico = typeof e.termico === 'string' && TERMICOS.has(e.termico) ? e.termico as 'nominal' : 'unknown';
    return { termico, poupanca: e.poupanca === true };
  } catch {
    return null;
  }
}
