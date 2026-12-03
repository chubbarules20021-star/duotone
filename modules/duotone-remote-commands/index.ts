import { requireOptionalNativeModule } from 'expo';

/**
 * Ponte JS para o módulo nativo de comandos remotos (ver ios/…Module.swift).
 *
 * `requireOptionalNativeModule` devolve null quando o binário não inclui o
 * módulo (Expo Go, build antiga, Android) — nesse caso tudo aqui é no-op,
 * para a app continuar a funcionar sem os botões no Lock Screen.
 */
const native = requireOptionalNativeModule('DuotoneRemoteCommands');

export function setRemoteCommandsEnabled(next: boolean, previous: boolean): void {
  native?.setCommandsEnabled(next, previous);
}

/** Regista handlers para os botões do Lock Screen; devolve o unsubscribe. */
export function addRemoteCommandListeners(
  onNext: () => void,
  onPrevious: () => void
): () => void {
  if (!native) return () => {};
  const a = native.addListener('onNextTrack', onNext);
  const b = native.addListener('onPreviousTrack', onPrevious);
  return () => {
    a.remove();
    b.remove();
  };
}

/**
 * O sistema a tirar e a devolver o áudio: uma chamada, um alarme, um vídeo do
 * Instagram a começar com som. Devolve o unsubscribe.
 *
 * O `onInterrompida` chega com o som JÁ cortado — não há nada a parar, só a
 * registar que a intenção caiu, senão a app continuava a mostrar-se a tocar. O
 * `onDevolvida` traz o `deveRetomar` do próprio iOS, que é quem sabe se aquilo
 * foi um som de passagem ou outra app de música a ficar com o áudio. Quem
 * decide o que fazer com os dois é o `src/lib/interrupcaoDeAudio.ts`.
 *
 * Sem o módulo nativo isto é um no-op, como o resto do ficheiro: a app fica
 * como estava, com a interrupção a passar despercebida.
 */
/** Por onde sai o som. Um binário anterior não a manda: vem `null`. */
export type SaidaDeAudio = { tipo: string; nome: string };

function lerSaida(valor: unknown): SaidaDeAudio | null {
  const s = valor as { tipo?: unknown; nome?: unknown } | null | undefined;
  return s && typeof s.tipo === 'string' && s.tipo
    ? { tipo: s.tipo, nome: typeof s.nome === 'string' ? s.nome : '' }
    : null;
}

export function addAudioInterruptionListeners(
  onInterrompida: (saida: SaidaDeAudio | null) => void,
  onDevolvida: (deveRetomar: boolean, saida: SaidaDeAudio | null) => void
): () => void {
  if (!native) return () => {};
  const a = native.addListener('onAudioInterrupted', (e: { saida?: unknown } | undefined) =>
    onInterrompida(lerSaida(e?.saida))
  );
  const b = native.addListener('onAudioResumable', (e: { deveRetomar?: boolean; saida?: unknown }) =>
    onDevolvida(!!e?.deveRetomar, lerSaida(e?.saida))
  );
  return () => {
    a.remove();
    b.remove();
  };
}

/**
 * A saída que estava a tocar desapareceu: fio puxado, Bluetooth desligado.
 * Devolve o unsubscribe.
 *
 * Chega com o som JÁ pausado pelo iOS — isto serve só para a app deixar de se
 * mostrar a tocar. Não há contraparte de "voltou a ligar", de propósito:
 * reconectar os auscultadores não retoma nada, como no Spotify.
 */
export function addAudioOutputRemovedListener(onRemovida: () => void): () => void {
  if (!native) return () => {};
  const a = native.addListener('onAudioOutputRemoved', onRemovida);
  return () => {
    a.remove();
  };
}

/**
 * Por onde sai o som agora, ou `null` num binário que não o sabe dizer (ou
 * fora do iOS). É o que diz se se está no carro: o CarPlay tem um tipo seu, e
 * um Bluetooth vem com o nome do aparelho (lib/presetsDoEqualizador.ts).
 */
export function lerSaidaDeAudio(): SaidaDeAudio | null {
  try {
    return typeof native?.saidaDeAudio === 'function' ? lerSaida(native.saidaDeAudio()) : null;
  } catch {
    return null;
  }
}

/**
 * Cada mudança da saída: ligar ou desligar o CarPlay, um Bluetooth, uns
 * auscultadores. Só informa -- não pausa nem retoma nada. Devolve o
 * unsubscribe.
 */
export function addAudioOutputChangedListener(aoMudar: (saida: SaidaDeAudio | null) => void): () => void {
  if (!native) return () => {};
  const a = native.addListener('onAudioOutputChanged', (e: { saida?: unknown } | undefined) =>
    aoMudar(lerSaida(e?.saida))
  );
  return () => {
    a.remove();
  };
}

/**
 * A terceira linha do Now Playing (o campo do álbum; no carro e no ecrã bloqueado), 3/12:
 * de onde vem a música. Um binário anterior não tem a função: não faz nada.
 */
export function definirLinhaDoAlbum(texto: string): void {
  if (typeof native?.setAlbumLine === 'function') native.setAlbumLine(texto);
}

/** Há módulo nativo para a capa? Sem ele deixamos o expo-video tratar dela. */
export function temCapaNativa(): boolean {
  return !!native?.setArtwork;
}

/**
 * Capa do Lock Screen / CarPlay, já sem as barras pretas do YouTube.
 *
 * As fontes vão por ordem de preferência (ver src/lib/capaDoEcraBloqueado.ts);
 * fica a primeira que responder. Lista vazia limpa a capa.
 */
export function definirCapaDoEcraBloqueado(urls: string[]): void {
  native?.setArtwork(urls);
}

/**
 * O aspeto da capa no ecrã bloqueado (10/11): a original, ou a dois tons, como
 * as capas do PC. O iOS usa-a no cartão, na capa em grande e no fundo. Um
 * binário anterior não tem a função: fica a original.
 */
export type EstiloDaCapaDoEcraBloqueado = 'original' | 'duotone';
export function definirEstiloDaCapaDoEcraBloqueado(estilo: EstiloDaCapaDoEcraBloqueado): void {
  native?.setArtworkStyle?.(estilo);
}


/**
 * A capa reduzida a uma grelha de médias (r,g,b seguidos).
 *
 * Existe para o telemóvel chegar às MESMAS células que o PC tira do `canvas`.
 * Devolve null quando não há módulo nativo, e quem chama volta ao blurhash.
 */
export async function amostrarCapaNativa(
  uri: string,
  colunas: number,
  linhas: number
): Promise<number[] | null> {
  if (!native?.sampleCells) return null;
  const valores = await native.sampleCells(uri, colunas, linhas);
  return Array.isArray(valores) && valores.length >= 3 ? (valores as number[]) : null;
}
