/**
 * Quando o som falha, o iPhone pára à segunda seguida (28/11, E18 da análise do
 * iPhone): antes varria a fila toda em segundos e fechava o leitor sem dizer nada
 * (visto no simulador: 8 músicas em ~9 s, depois o mini a desaparecer).
 *
 * Executa a store real com os duplos de disco/rede: registar-duplos.mjs.
 * Correr: node --experimental-strip-types --import ./scripts/registar-duplos.mjs scripts/test-falhas-seguidas.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENSAGEM_DE_FALHAS_SEGUIDAS, usePlayer } from '../src/state/player.ts';

await new Promise<void>(resolve => setImmediate(resolve)); // hidratação local
const faixa = (id: string) => ({ source: 'youtube' as const, sourceId: id, title: id, artist: 'Local', durationSeconds: 200 });
const [a, b, c] = [faixa('a'), faixa('b'), faixa('c')];
const comecar = (atual: typeof a, indice: number) => usePlayer.setState({
  current: atual, queue: [a, b, c], queueIndex: indice, shuffle: false, repeatMode: 'off', error: null,
  maquina: { intencao: 'tocar', fase: 'a-resolver' }, isPlaying: true, playbackConfirmed: false, tentativaDaFaixa: 0,
});

// 1. A primeira falha salta, como sempre.
comecar(a, 0);
await usePlayer.getState().skipUnavailableTrack('a', { limitar: true });
assert.equal(usePlayer.getState().current?.sourceId, 'b', 'a primeira salta para a seguinte');

// 2. A segunda seguida pára nela, com o aviso, e não fecha o leitor.
usePlayer.setState({ error: "This track did not start. Skipping…" });
await usePlayer.getState().skipUnavailableTrack('b', { limitar: true });
let s = usePlayer.getState();
assert.equal(s.current?.sourceId, 'b', 'fica na que falhou');
assert.equal(s.maquina.fase, 'falhou', 'parada numa falha: o aviso traz o "Try again" e o "Skip"');
assert.equal(s.isPlaying, false);
assert.equal(s.error, MENSAGEM_DE_FALHAS_SEGUIDAS, 'a mesma frase do PC');

// 3. O "Try again" resolve a mesma faixa outra vez, e as falhas recomeçam do zero.
s.tentarDeNovo();
s = usePlayer.getState();
assert.equal(s.tentativaDaFaixa, 1, 'o motor do iPhone ouve isto');
assert.equal(s.error, null);
assert.equal(s.current?.sourceId, 'b');
await usePlayer.getState().skipUnavailableTrack('b', { limitar: true });
assert.equal(usePlayer.getState().current?.sourceId, 'c', 'depois do Try again, a primeira falha volta a saltar');

// 4. Sem nada a seguir, pára na que falhou em vez de fechar o leitor.
comecar(c, 2);
usePlayer.getState()._onYtStateChange('playing'); // tocou: as falhas deixam de ser seguidas
usePlayer.setState({ error: "This track did not start. Skipping…" });
await usePlayer.getState().skipUnavailableTrack('c', { limitar: true });
s = usePlayer.getState();
assert.equal(s.current?.sourceId, 'c', 'a última não fecha o leitor');
assert.equal(s.maquina.fase, 'falhou');
assert.equal(s.error, "This song didn't load.", 'sem o "Skipping…" que já não é verdade');

// 5. Sem o `limitar` (o PC, que tem o seu limite no motor), tudo como antes.
comecar(a, 0);
await usePlayer.getState().skipUnavailableTrack('a');
await usePlayer.getState().skipUnavailableTrack('b');
assert.equal(usePlayer.getState().current?.sourceId, 'c', 'o PC continua a saltar');

// 6. O motor do iPhone pede o limite nos quatro sítios onde salta (o quarto, de
// 2/12: o download falhou e o HLS disse idade ou removido), e resolve de novo no Try again.
const motor = readFileSync(new URL('../src/components/YouTubePlayerView.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.equal((motor.match(/skipUnavailableTrack\(track\.sourceId, \{ limitar: true \}\)/g) ?? []).length, 4);
assert.equal((motor.match(/skipUnavailableTrack\(track\.sourceId(?!, \{ limitar: true \}\))/g) ?? []).length, 0,
  'nenhum salto sem o limite');
assert.match(motor, /\}, \[track\.sourceId, tentativaDaFaixa\]\);/);
const leitor = readFileSync(new URL('../src/components/PlayerRoot.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.match(leitor, /if \(st\.maquina\.fase === 'falhou'\) st\.tentarDeNovo\(\); else void st\.togglePlay\(\);/);

console.log('Falhas seguidas: a primeira salta, a segunda pára com o aviso, o Try again tenta de novo.');
