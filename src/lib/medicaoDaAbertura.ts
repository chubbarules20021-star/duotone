/**
 * A abertura do leitor do iPhone, medida (30/11).
 *
 * Os vídeos do João diziam o quê (470 ms até começar, 100 ms presa no primeiro
 * fotograma); isto diz onde, no iPhone dele, a cada abertura depois de tocar
 * numa música. Os tempos contam do toque:
 *
 *  - `molas`: as molas de abrir arrancaram;
 *  - `previa`: o leitor desenhou a música tocada (só no caminho do toque);
 *  - `faixa`: a música nova chegou ao leitor (o `set` do `playTrack`);
 *  - `fonte` e `item` (1/12): a troca de fonte pedida ao motor nativo, e a resposta
 *    dele (o item novo no AVPlayer). Na 7.5.1 a thread que desenha ficava presa
 *    ~270 ms a meio da abertura no toque, e não se sabia o que corria nesse instante;
 *  - `som` (2/12): o motor começou a tocar a música nova (o AVPlayer em `.playing`,
 *    a confirmação `a-tocar`). É o atraso que se ouve: o João notou-o na 7.7.0, e a
 *    medição só ia até ao `item`. Pode chegar depois da janela: espera-se por ele até
 *    `PRAZO_DO_SOM_MS`;
 *  - `capa` (2/12): a prévia saiu e entrou a capa grande (e o fundo dela), quando a
 *    mola de abrir assenta (`REPOUSO_DA_ABERTURA` do PlayerRoot: meio ponto);
 *  - `fim`: a mola assentou;
 *  - `jsMaiorMs`: o maior buraco entre fotogramas do JavaScript na janela;
 *  - `ui`: os fotogramas da thread que desenha (o medidor nativo): o primeiro
 *    (quanto tardou a thread a responder), os perdidos e o pior intervalo, e
 *    desde quando (`maiorEmMs` é o fim dele: o começo é `maiorEmMs - maiorMs`).
 *
 * `caminho`: "toque" (as molas arrancam no toque, desde 30/11) ou "efeito" (o
 * de antes: a primeira música, ou o toque recusado).
 *
 * Sem imports: `scripts/test-medicao-da-abertura.ts`.
 */

export type CaminhoDaAbertura = 'toque' | 'efeito';

export type FotogramasDaAbertura = {
  quadros: number;
  perdidos: number;
  maiorMs: number;
  /** Quando acabou o pior intervalo (1/12). Ausente ou negativo num binário anterior. */
  maiorEmMs?: number;
  primeiroMs: number;
  periodoMs: number;
};

export type MedicaoDaAbertura = {
  caminho: CaminhoDaAbertura;
  /**
   * Porque não abriu no toque ("sem-faixa", "a-arrastar"...), ou o que o toque
   * teve de fazer antes ("cancelou-a-aterragem"). `null` sem nada a dizer.
   */
  motivo: string | null;
  molas: number | null;
  previa: number | null;
  faixa: number | null;
  fonte: number | null;
  item: number | null;
  som: number | null;
  capa: number | null;
  fim: number | null;
  jsMaiorMs: number;
  ui: FotogramasDaAbertura | null;
};

export type EtapaDaAbertura = 'molas' | 'previa' | 'faixa' | 'fonte' | 'item' | 'som' | 'capa' | 'fim';

/** Quanto dura a janela da medição (a mola de abrir assenta em ~0,6 s). */
export const JANELA_DA_MEDICAO_MS = 1000;
/** Até quando a medição espera pelo som, contado do toque (uma música que ainda descarrega). */
export const PRAZO_DO_SOM_MS = 5000;

/**
 * A partir de quanto uma abertura é lenta (e vai para o `app_events`). Um
 * fotograma a 120 Hz são 8,3 ms e a 60 Hz 16,7: 50 ms são três a seis
 * fotogramas, já se veem.
 */
export const LIMITES_DA_ABERTURA = {
  molasMs: 50,
  primeiroMs: 50,
  perdidos: 3,
  maiorMs: 50,
  /** O som da música nova (2/12): na 7.6.0 chegava aos ~0,3-0,6 s do toque, na 7.7.0 aos ~0,9-1,0. */
  somMs: 800,
} as const;

export function novaMedicao(caminho: CaminhoDaAbertura, motivo: string | null = null): MedicaoDaAbertura {
  return { caminho, motivo, molas: null, previa: null, faixa: null, fonte: null, item: null, som: null, capa: null, fim: null, jsMaiorMs: 0, ui: null };
}

/** Marca uma etapa (só a primeira vez conta). Devolve a medição, mudada ou não. */
export function marcarEtapa(m: MedicaoDaAbertura, etapa: EtapaDaAbertura, ms: number): MedicaoDaAbertura {
  if (m[etapa] != null || !Number.isFinite(ms)) return m;
  return { ...m, [etapa]: Math.max(0, Math.round(ms)) };
}

/** Se a abertura se viu lenta: as molas tarde, a thread que desenha presa, ou o som tarde (2/12). */
export function aberturaLenta(m: MedicaoDaAbertura): boolean {
  if (m.molas == null || m.molas > LIMITES_DA_ABERTURA.molasMs) return true;
  if (m.som != null && m.som > LIMITES_DA_ABERTURA.somMs) return true;
  const ui = m.ui;
  if (!ui || ui.quadros <= 0) return false;
  return ui.primeiroMs > LIMITES_DA_ABERTURA.primeiroMs
    || ui.perdidos >= LIMITES_DA_ABERTURA.perdidos
    || ui.maiorMs > LIMITES_DA_ABERTURA.maiorMs;
}

const ms = (v: number | null) => (v == null ? '—' : `${Math.round(v)} ms`);

/**
 * A mola de abrir do leitor (`MOLA_DE_ABRIR` do PlayerRoot: resposta em s,
 * amortecimento). O `test-medicao-da-abertura.ts` confirma que são as mesmas.
 */
export const MOLA_MEDIDA = { resposta: 0.5, amortecimento: 0.82 } as const;

/**
 * Quanto falta à folha para o sítio, em % do caminho, `msDeMola` depois de as
 * molas arrancarem (2/12, "verifica que a animação não fica a travar"). Com o
 * pior fotograma dá se o encravamento se VIU: com a folha a menos de ~0,06 %
 * (meio ponto num ecrã de ~850 pt) não há nada a mexer que se veja parar.
 */
export function restoDaMolaPct(msDeMola: number, mola: { resposta: number; amortecimento: number } = MOLA_MEDIDA): number {
  if (!Number.isFinite(msDeMola) || msDeMola <= 0) return 100;
  const w = (2 * Math.PI) / mola.resposta;
  const z = Math.min(Math.max(mola.amortecimento, 0), 0.999);
  const wd = w * Math.sqrt(1 - z * z);
  const k = z / Math.sqrt(1 - z * z);
  const t = msDeMola / 1000;
  return Math.abs(Math.exp(-z * w * t) * (Math.cos(wd * t) + k * Math.sin(wd * t))) * 100;
}

/** A folha, em % do caminho, quando começou o pior fotograma (só no caminho do toque). */
export function folhaNoPiorFotograma(m: MedicaoDaAbertura): number | null {
  const desde = piorDesde(m.ui);
  if (m.caminho !== 'toque' || desde == null || m.molas == null) return null;
  return restoDaMolaPct(desde - m.molas);
}

/** Desde quando a thread que desenha esteve presa no pior intervalo (`null` sem o dado). */
export function piorDesde(ui: FotogramasDaAbertura | null): number | null {
  if (!ui || ui.maiorEmMs == null || ui.maiorEmMs < 0 || ui.maiorMs < 0) return null;
  return Math.max(0, Math.round(ui.maiorEmMs - ui.maiorMs));
}

/** A linha do relatório de reprodução (em inglês, como o resto do relatório). */
export function linhaDaAbertura(m: MedicaoDaAbertura): string {
  const partes = [
    `${m.caminho === 'toque' ? 'on tap' : 'after the update'}${m.motivo ? ` (${m.motivo})` : ''}`,
    `springs ${ms(m.molas)}`,
  ];
  if (m.caminho === 'toque') partes.push(`preview ${ms(m.previa)}`);
  partes.push(`song ${ms(m.faixa)}`);
  if (m.fonte != null || m.item != null) partes.push(`source ${ms(m.fonte)} · item ${ms(m.item)}`);
  if (m.som != null) partes.push(`sound ${ms(m.som)}`);
  if (m.capa != null) partes.push(`HD cover ${ms(m.capa)}`);
  partes.push(`settled ${ms(m.fim)}`, `JS worst gap ${ms(m.jsMaiorMs)}`);
  const ui = m.ui;
  const desde = piorDesde(ui);
  const folha = folhaNoPiorFotograma(m);
  partes.push(ui && ui.quadros > 0
    ? `UI first frame ${ms(ui.primeiroMs)}, ${ui.quadros} frames, ${ui.perdidos} dropped, worst ${ms(ui.maiorMs)}${desde != null ? ` from ${desde} ms` : ''}`
      + (folha != null ? ` (sheet ${folha.toFixed(2)}% from rest then)` : '')
    : 'UI frames unknown (older build)');
  return `${aberturaLenta(m) ? 'SLOW ' : ''}open: ${partes.join(' · ')}`;
}

/** Os números para o `app_events` (só números e o caminho, nada da música). */
export function dadosDaAbertura(m: MedicaoDaAbertura): Record<string, string | number> {
  const d: Record<string, string | number> = { caminho: m.caminho, js_maior_ms: Math.round(m.jsMaiorMs) };
  if (m.motivo) d.motivo = m.motivo;
  for (const k of ['molas', 'previa', 'faixa', 'fonte', 'item', 'som', 'capa', 'fim'] as const) if (m[k] != null) d[`${k}_ms`] = m[k]!;
  if (m.ui && m.ui.quadros > 0) {
    d.ui_quadros = m.ui.quadros;
    d.ui_perdidos = m.ui.perdidos;
    d.ui_maior_ms = Math.round(m.ui.maiorMs);
    d.ui_primeiro_ms = Math.round(m.ui.primeiroMs);
    const desde = piorDesde(m.ui);
    if (desde != null) d.ui_maior_desde_ms = desde;
    // Em centésimas de %: 6 = meio ponto, o limite do que se vê.
    const folha = folhaNoPiorFotograma(m);
    if (folha != null) d.folha_no_pior_cpct = Math.round(folha * 100);
  }
  return d;
}
