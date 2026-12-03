/**
 * A receita do resolvedor (3/12, plano da resiliência ao YouTube).
 *
 * Os clientes InnerTube que a cascata usa (`src/api/ytstream.ts`) estavam só
 * no código: quando o YouTube fecha um (a 2/8/2026 foi o ANDROID_VR), corrigir
 * pedia uma build, e no iPhone a build nova é o caminho lento. Agora um JSON do
 * portfólio (`/ota/resolvedor.json`, ao lado do `versions.json`) pode mudar a
 * ordem dos clientes e os valores de cada um, para todos, em minutos.
 *
 * **Só valores, nunca código.** Os clientes são os de uma lista conhecida (o
 * número de cada um fica no código), cada campo é validado por forma e
 * comprimento, e o que não passa fica com o valor de origem. Um ficheiro que
 * não é uma receita (outro `formato`, lixo) não muda nada.
 *
 * Este ficheiro é puro (sem React Native): ler e aplicar. Ir buscar e guardar
 * é o `src/api/receitaDoResolvedor.ts`.
 */

export const NOMES_DOS_CLIENTES = ['VISIONOS', 'IOS', 'ANDROID_VR', 'ANDROID'] as const;
export type NomeDoCliente = (typeof NOMES_DOS_CLIENTES)[number];

/** O que a receita pode mudar num cliente. O `clientNumber` e a chave ficam no código. */
export type CamposDoCliente = {
  clientVersion?: string;
  userAgent?: string;
  osName?: string;
  osVersion?: string;
  deviceMake?: string;
  deviceModel?: string;
  androidSdkVersion?: number;
  playerParams?: string;
};

export type Receita = {
  /** Uma etiqueta (ex.: "2026-12-03"), para o relatório dizer que receita tocou. */
  revisao: string | null;
  /** A ordem da cascata. Sem ela (ou inválida), a de origem. */
  ordem: NomeDoCliente[] | null;
  /** Os clientes do HLS de recurso, por ordem. */
  hls: NomeDoCliente[] | null;
  /** O cliente da renovação com identidade nova (depois de um 403 a meio). */
  renovacao: NomeDoCliente | null;
  clientes: Partial<Record<NomeDoCliente, CamposDoCliente>>;
};

export const FORMATO_DA_RECEITA = 1;

/** A forma de cada campo. Tudo ASCII visível: nada de quebras de linha num cabeçalho. */
const FORMAS: Record<Exclude<keyof CamposDoCliente, 'androidSdkVersion'>, RegExp> = {
  clientVersion: /^\d{1,4}(?:\.\d{1,8}){0,4}$/,
  userAgent: /^[\x20-\x7E]{8,400}$/,
  osName: /^[A-Za-z0-9 ._-]{1,32}$/,
  osVersion: /^[A-Za-z0-9._-]{1,40}$/,
  deviceMake: /^[A-Za-z0-9 ._-]{1,32}$/,
  deviceModel: /^[A-Za-z0-9 ,._-]{1,48}$/,
  playerParams: /^[A-Za-z0-9+/_=-]{1,128}$/,
};
const FORMA_DA_REVISAO = /^[A-Za-z0-9 ._:-]{1,40}$/;

const eNome = (v: unknown): v is NomeDoCliente => typeof v === 'string' && (NOMES_DOS_CLIENTES as readonly string[]).includes(v);

function lerLista(v: unknown): NomeDoCliente[] | null {
  if (!Array.isArray(v)) return null;
  const nomes: NomeDoCliente[] = [];
  for (const n of v) if (eNome(n) && !nomes.includes(n)) nomes.push(n);
  return nomes.length ? nomes : null;
}

function lerCampos(v: unknown): CamposDoCliente | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const campos: CamposDoCliente = {};
  for (const [campo, forma] of Object.entries(FORMAS) as [keyof typeof FORMAS, RegExp][]) {
    const valor = o[campo];
    if (typeof valor === 'string' && forma.test(valor)) campos[campo] = valor;
  }
  const sdk = o.androidSdkVersion;
  if (typeof sdk === 'number' && Number.isInteger(sdk) && sdk >= 1 && sdk <= 99) campos.androidSdkVersion = sdk;
  return Object.keys(campos).length ? campos : null;
}

/** O JSON do portfólio, validado. `null` se não for uma receita: fica tudo como está. */
export function lerReceita(bruto: unknown): Receita | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const o = bruto as Record<string, unknown>;
  if (o.formato !== FORMATO_DA_RECEITA) return null;
  const clientes: Receita['clientes'] = {};
  if (o.clientes && typeof o.clientes === 'object' && !Array.isArray(o.clientes)) {
    for (const [nome, campos] of Object.entries(o.clientes as Record<string, unknown>)) {
      if (!eNome(nome)) continue;
      const lidos = lerCampos(campos);
      if (lidos) clientes[nome] = lidos;
    }
  }
  return {
    revisao: typeof o.revisao === 'string' && FORMA_DA_REVISAO.test(o.revisao) ? o.revisao : null,
    ordem: lerLista(o.ordem),
    hls: lerLista(o.hls),
    renovacao: eNome(o.renovacao) ? o.renovacao : null,
    clientes,
  };
}

export type ClientesAplicados<T> = {
  clientes: Record<NomeDoCliente, T>;
  ordem: T[];
  hls: T[];
  renovacao: T;
  /** A revisão da receita em uso, ou `null` com os valores de origem. */
  revisao: string | null;
};

export const ORDEM_DE_ORIGEM: readonly NomeDoCliente[] = ['VISIONOS', 'IOS', 'ANDROID_VR', 'ANDROID'];
export const HLS_DE_ORIGEM: readonly NomeDoCliente[] = ['VISIONOS', 'IOS'];
export const RENOVACAO_DE_ORIGEM: NomeDoCliente = 'VISIONOS';

/** Os clientes de origem com a receita por cima (sem receita, os de origem tal e qual). */
export function aplicarReceita<T extends object>(origem: Record<NomeDoCliente, T>, receita: Receita | null): ClientesAplicados<T> {
  const clientes = {} as Record<NomeDoCliente, T>;
  for (const nome of NOMES_DOS_CLIENTES) {
    const campos = receita?.clientes[nome];
    clientes[nome] = campos ? { ...origem[nome], ...campos } : origem[nome];
  }
  return {
    clientes,
    ordem: (receita?.ordem ?? ORDEM_DE_ORIGEM).map((n) => clientes[n]),
    hls: (receita?.hls ?? HLS_DE_ORIGEM).map((n) => clientes[n]),
    renovacao: clientes[receita?.renovacao ?? RENOVACAO_DE_ORIGEM],
    revisao: receita ? receita.revisao ?? 'remota' : null,
  };
}
