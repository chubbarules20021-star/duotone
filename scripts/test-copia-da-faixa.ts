/**
 * A cópia de uma faixa que não toca (2/12, src/lib/copiaDaFaixa.ts), e onde o
 * iPhone a usa.
 *
 * O caso que a fez nascer: "$UICIDEBOY$ - ANTARCTICA (Lyric Video)" tem idade
 * e a app pede sem conta. A canção do YouTube Music ao lado não tem idade, e é
 * essa que deve tocar no lugar dele -- sem trocar a música por um remix.
 *
 * Correr: node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-copia-da-faixa.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escolherCopia, type Procurada } from '../src/lib/copiaDaFaixa.ts';
import { resultadosDasCancoes } from '../src/lib/cancoesDoYtMusic.ts';
import { recuperacao } from '../src/lib/playbackDiagnostics.ts';

const procurada: Procurada = { sourceId: 's1-0lt7b-78', titulo: 'ANTARCTICA', artista: '$UICIDEBOY$', duracaoSec: 128 };
const cancao = (videoId: string, titulo: string, artista: string, duracaoSec: number, explicita = true) =>
  ({ videoId, titulo, artista, album: null, duracaoSec, explicita });
const video = (sourceId: string, title: string, artist: string, durationSeconds: number) =>
  ({ source: 'youtube' as const, sourceId, title, artist, durationSeconds, artworkUrl: '' });

// 1. A canção do YouTube Music ganha.
{
  const cancoes = resultadosDasCancoes([
    cancao('topic1', 'ANTARCTICA', '$uicideboy$', 127),
    cancao('remix1', 'ANTARCTICA (Remix)', 'Alguém', 150),
  ]);
  assert.equal(escolherCopia(procurada, cancoes, [])?.sourceId, 'topic1', 'a canção do Topic');
}

// 2. O próprio vídeo e os que já falharam nunca são a cópia.
{
  const cancoes = resultadosDasCancoes([cancao('s1-0lt7b-78', 'ANTARCTICA', '$uicideboy$', 128)]);
  assert.equal(escolherCopia(procurada, cancoes, []), null, 'o próprio vídeo não é cópia de si');
  const outra = resultadosDasCancoes([cancao('topic1', 'ANTARCTICA', '$uicideboy$', 127)]);
  assert.equal(escolherCopia(procurada, outra, [], new Set(['topic1'])), null, 'a que já falhou fica de fora');
}

// 3. Sem uma escolha segura, nada: mais vale saltar do que tocar outra música.
{
  const cancoes = resultadosDasCancoes([cancao('outra', 'Something Else', 'Other Artist', 200)]);
  assert.equal(escolherCopia(procurada, cancoes, []), null, 'outra música não é cópia');
  const remix = resultadosDasCancoes([cancao('remix1', 'ANTARCTICA (Remix)', '$uicideboy$', 160)]);
  assert.equal(escolherCopia(procurada, remix, []), null, 'um remix não é cópia');
  assert.equal(escolherCopia(procurada, [], []), null, 'sem resultados, nada');
}

// 4. Sem canções, um vídeo seguro serve (o caminho de sempre do PC).
{
  const videos = [video('audio1', '$uicideboy$ - Antarctica (Audio)', '$uicideboy$', 128)];
  assert.equal(escolherCopia(procurada, [], videos)?.sourceId, 'audio1', 'o áudio oficial em vídeo');
}

// 5. A idade procura cópia e não vai ao embed (que também pede a conta).
assert.equal(recuperacao('restrito-idade').alternativa, true);
assert.equal(recuperacao('restrito-idade').embed, false);

// 6. Onde o iPhone a usa: na vez dela, no recurso do download e ao adiantar.
const motor = readFileSync(new URL('../src/components/YouTubePlayerView.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.match(motor, /if \(plano\.alternativa && await tocarCopia\(tipo, alive\)\) return;/, 'na vez dela');
assert.match(motor, /if \(await tocarCopia\(tipo, ainda\)\) return true;/, 'no recurso do download');
assert.match(motor, /await applyPlaybackAlternative\(daFila\)/, 'adianta a cópia aprendida');
assert.match(motor, /const copia = await copiaParaAIdade\(faixa, tipo\);\n\s+if \(!copia \|\| abandonada\(\)\) return;\n\s+await rememberPlaybackAlternative/,
  'ao adiantar uma com idade, procura e aprende a cópia');
assert.match(motor, /if \(tipo !== 'restrito-idade' \|\| copiasPostas\.has\(faixa\.sourceId\)\) return null;/,
  'só a idade, e nunca a cópia da cópia');
// O PC usa a mesma procura.
const pc = readFileSync(new URL('../src/components/YouTubePlayerView.web.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.match(pc, /await procurarCopia\(run\.original, run\.failedIds\)/, 'o PC procura da mesma maneira');

console.log('Cópia de uma faixa: a canção do YouTube Music no lugar do vídeo com idade, sem remixes.');
