import { readFileSync } from 'node:fs';
import {
  aoTocar,
  BANDAS,
  BANDAS_NO_ECRA,
  chaveDaFaixa,
  CHAVE_DO_PADRAO,
  compensacaoDb,
  compensacaoLinear,
  daPersistencia,
  definirPreAmpAutomatico,
  ePlano,
  ETIQUETAS_BANDAS,
  fundirAjustes,
  GANHO_MAXIMO,
  ganhosNoEcra,
  ganhosPorOmissao,
  guardar,
  MAX_FAIXAS,
  migrarCurvaAntiga,
  normalizar,
  ondaDoEqualizador,
  ORDEM_NO_ECRA,
  padraoGuardado,
  perfilDe,
  perfilPorId,
  PERFIS,
  picoDb,
  preAmpAutomatico,
  PLANO,
  podar,
  respostaDb,
  TIPOS,
  type MemoriaDeAjustes,
} from '../src/lib/equalizer.ts';

let bad = 0;
const check = (label: string, cond: boolean, extra = '') => {
  if (!cond) bad++;
  console.log(`  ${cond ? 'ok   ' : 'FALHA'} ${label}${extra ? '  -> ' + extra : ''}`);
};

console.log('\nas bandas');
check('sao dez', BANDAS.length === 10);
check('as pontas sao shelves de bass e treble',
  BANDAS[0] === 105 && TIPOS[0] === 'lowshelf' && BANDAS[9] === 10000 && TIPOS[9] === 'highshelf');
// A ordem dos ganhos nao muda (1/12, opcao B): e a do Swift e a de tudo o que
// esta guardado. So o ecra passa a ir por frequencia.
check('os ids das bandas continuam na ordem dos ganhos',
  ETIQUETAS_BANDAS.join(',') === 'BASS,SUB,PUNCH,WARM,BODY,MIDS,PRES,CLEAR,AIR,TREBLE');
check('a ordem dos ganhos e a de sempre',
  BANDAS.join(',') === '105,64,125,250,500,1000,2000,4000,8000,10000');

console.log('\no ecra, por frequencia (1/12)');
check('o mapa do ecra passa por cada banda uma vez',
  ORDEM_NO_ECRA.length === BANDAS.length && [...ORDEM_NO_ECRA].sort((a, b) => a - b).join(',') === '0,1,2,3,4,5,6,7,8,9');
check('64 Hz primeiro, depois a prateleira de graves, e o resto como estava',
  ORDEM_NO_ECRA.join(',') === '1,0,2,3,4,5,6,7,8,9');
check('da esquerda para a direita, a frequencia sobe',
  ORDEM_NO_ECRA.every((b, i) => i === 0 || BANDAS[b] > BANDAS[ORDEM_NO_ECRA[i - 1]]));
check('as colunas sao as do mapa', BANDAS_NO_ECRA.length === 10 && BANDAS_NO_ECRA.every((c, i) => c.banda === ORDEM_NO_ECRA[i]));
check('as etiquetas sao as frequencias',
  BANDAS_NO_ECRA.map((c) => c.etiqueta).join(',') === '64,105,125,250,500,1k,2k,4k,8k,10k');
check('as etiquetas batem com as frequencias dos filtros',
  BANDAS_NO_ECRA.every((c) => {
    const hz = c.etiqueta.endsWith('k') ? Number(c.etiqueta.slice(0, -1)) * 1000 : Number(c.etiqueta);
    return hz === BANDAS[c.banda];
  }));
check('so as pontas sao prateleiras, e batem com os filtros',
  BANDAS_NO_ECRA.every((c) => c.prateleira === (TIPOS[c.banda] === 'lowshelf' ? 'graves' : TIPOS[c.banda] === 'highshelf' ? 'agudos' : null)));
check('a prateleira de graves e a segunda, a de agudos a ultima',
  BANDAS_NO_ECRA[1].prateleira === 'graves' && BANDAS_NO_ECRA[9].prateleira === 'agudos');
check('cada coluna diz o nome e o que faz',
  BANDAS_NO_ECRA.every((c) => / · [A-Z][a-z]+$/.test(c.titulo) && c.frase.length > 10 && c.frase.length <= 60),
  BANDAS_NO_ECRA.filter((c) => c.frase.length > 60).map((c) => c.titulo).join(', '));
check('os nomes sao os escolhidos',
  BANDAS_NO_ECRA.map((c) => c.titulo.split(' · ')[1]).join(',') === 'Sub,Bass,Punch,Body,Box,Vocals,Edge,Clarity,Brightness,Air');
check('as prateleiras dizem que apanham tudo para la',
  BANDAS_NO_ECRA[1].titulo.startsWith('Below 105 Hz') && BANDAS_NO_ECRA[9].titulo.startsWith('Above 10 kHz'));
{
  const g = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  check('os ganhos no ecra seguem o mapa', ganhosNoEcra(g).join(',') === '2,1,3,4,5,6,7,8,9,10');
  check('e o original nao se mexe', g.join(',') === '1,2,3,4,5,6,7,8,9,10');
}

console.log('\nnormalizar');
check('o plano sao dez zeros', PLANO.length === 10 && ePlano(PLANO));
check('o default e sempre uma copia plana',
  ePlano(ganhosPorOmissao()) && ganhosPorOmissao() !== PLANO);
check('prende no maximo', normalizar([99])[0] === GANHO_MAXIMO);
check('prende no minimo', normalizar([-99])[0] === -GANHO_MAXIMO);
check('arredonda a uma casa', normalizar([3.14159])[0] === 3.1);
check('faltas viram zero', normalizar([3])[5] === 0);
check('lixo vira zero', normalizar([NaN, Infinity, 'x' as any])[0] === 0);
check('null nao rebenta', normalizar(null).length === 10 && ePlano(normalizar(null)));
check('sobras sao ignoradas', normalizar(new Array(40).fill(2)).length === 10);

console.log('\nos perfis sao para MUSICA');
check('ha seis', PERFIS.length === 6);
check('todos tem dez bandas', PERFIS.every((p) => p.ganhos.length === 10));
check('nenhum passa dos limites',
  PERFIS.every((p) => p.ganhos.every((g) => Math.abs(g) <= GANHO_MAXIMO)));
check('o flat e mesmo plano', ePlano(perfilPorId('flat')!.ganhos));
// Bass/Bright sao de proposito aditivos: o erro anterior era baixar a musica
// inteira para criar a ilusao de reforco.
check('bass e bright nao cortam nenhuma banda',
  ['bass', 'bright'].every((id) => perfilPorId(id)!.ganhos.every((g) => g >= 0)));
check('o bass boost pesa em baixo e nao em cima',
  perfilPorId('bass')!.ganhos[0] > 3 && perfilPorId('bass')!.ganhos[8] < 3);
check('o bright faz o contrario',
  perfilPorId('bright')!.ganhos[0] === 0 && perfilPorId('bright')!.ganhos[9] > 3);
check('nao ha FPS Competition nem coisas de jogo',
  !PERFIS.some((p) => /fps|game|jogo|competition/i.test(p.nome + p.id)));
check('ids unicos', new Set(PERFIS.map((p) => p.id)).size === PERFIS.length);
check('id desconhecido nao rebenta', perfilPorId('nao-existe') === null);

console.log('\nreconhecer o perfil a partir dos ganhos');
check('reconhece o bass boost', perfilDe(perfilPorId('bass')!.ganhos)?.id === 'bass');
check('o plano e o flat', perfilDe(PLANO)?.id === 'flat');
check('uma curva a mao nao e perfil nenhum',
  perfilDe([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) === null);

console.log('\na resposta em frequencia');
const bass = perfilPorId('bass')!.ganhos;
const bright = perfilPorId('bright')!.ganhos;
const perto = (a: number, b: number, tol = 0.15) => Math.abs(a - b) <= tol;
check('o plano nao mexe em nada',
  [30, 60, 200, 1000, 8000, 16000].every((f) => Math.abs(respostaDb(PLANO, f)) < 0.001));

const SO_BASS = [6, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const SO_TREBLE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 6];
check('o low-shelf chega aos subgraves e desaparece nos medios',
  respostaDb(SO_BASS, 30) > 5.5 && Math.abs(respostaDb(SO_BASS, 1000)) < 0.1,
  `30:${respostaDb(SO_BASS, 30).toFixed(1)} 1k:${respostaDb(SO_BASS, 1000).toFixed(1)}`);
check('o high-shelf chega ao ar e desaparece nos medios',
  respostaDb(SO_TREBLE, 16000) > 5 && Math.abs(respostaDb(SO_TREBLE, 1000)) < 0.1,
  `16k:${respostaDb(SO_TREBLE, 16000).toFixed(1)} 1k:${respostaDb(SO_TREBLE, 1000).toFixed(1)}`);
check('o pico da curva e medido', picoDb(bass) >= 5);

console.log('\no bass boost tem de se OUVIR como bass boost');
// A queixa que originou isto: "o bass boost reduz o volume nos graves". A
// versao antiga punha a forca a 32-64 Hz, que uma coluna de portatil nao
// reproduz, e ja estava NEGATIVA aos 200 Hz -- so se ouvia o corte.
const efectivo = (f: number) => respostaDb(bass, f) + compensacaoDb(bass);
check('levanta onde os graves se ouvem em colunas pequenas (60-200 Hz)',
  [60, 80, 100, 150, 200].every((f, i) => efectivo(f) >= [4, 4, 3.5, 2, 1][i]),
  [60, 80, 100, 150, 200].map((f) => `${f}:${efectivo(f).toFixed(1)}`).join(' '));
check('medios e agudos ficam no volume original',
  [500, 1000, 2000, 4000, 8000, 16000].every((f) => Math.abs(efectivo(f)) < 0.2),
  [500, 1000, 4000, 16000].map((f) => `${f}:${efectivo(f).toFixed(1)}`).join(' '));

console.log('\no reforco de agudos também tem de ser aditivo');
const agudoEfectivo = (f: number) => respostaDb(bright, f) + compensacaoDb(bright);
check('levanta detalhe e ar entre 4 e 16 kHz',
  [4000, 8000, 12000, 16000].every((f) => agudoEfectivo(f) >= 1.5),
  [4000, 8000, 12000, 16000].map((f) => `${f}:${agudoEfectivo(f).toFixed(1)}`).join(' '));
check('nao transforma bright num simples corte global',
  agudoEfectivo(8000) > 2 && Math.abs(agudoEfectivo(1000)) < 0.2,
  `8k:${agudoEfectivo(8000).toFixed(1)} 1k:${agudoEfectivo(1000).toFixed(1)}`);

console.log('\nsem atenuacao global');
check('o plano nao precisa de margem', compensacaoDb(PLANO) === 0 && compensacaoLinear(PLANO) === 1);
check('uma curva so a cortar tambem nao', compensacaoDb(BANDAS.map(() => -6)) === 0);
check('a compatibilidade nunca AUMENTA o volume',
  PERFIS.every((p) => compensacaoLinear(p.ganhos) <= 1));
check('o multiplicador de compatibilidade e valido',
  PERFIS.every((p) => { const m = compensacaoLinear(p.ganhos); return m > 0 && m <= 1; }));
check('nenhum perfil baixa o master',
  PERFIS.every((p) => compensacaoDb(p.ganhos) === 0 && compensacaoLinear(p.ganhos) === 1));
// E o reforco continua la: e disto que a funcionalidade trata.
check('sem atenuacao, o bass boost levanta os graves',
  respostaDb(bass, 60) + compensacaoDb(bass) > 3,
  (respostaDb(bass, 60) + compensacaoDb(bass)).toFixed(1));
check('sem atenuacao, o bright levanta os agudos',
  respostaDb(bright, 8000) + compensacaoDb(bright) > 2,
  (respostaDb(bright, 8000) + compensacaoDb(bright)).toFixed(1));
check('e o bass nao baixa onde a curva nao mexe',
  Math.abs(respostaDb(bass, 1000) + compensacaoDb(bass)) < 0.1);

console.log('\no Auto pre-amp (2/12): desligado de origem; ligado, baixa pelo pico da curva');
{
  const grelha = Array.from({ length: 241 }, (_, i) => 20 * Math.pow(2, (i / 240) * Math.log2(1000)));
  const topo = (g: readonly number[]) => Math.max(...grelha.map((f) => respostaDb(g, f) + compensacaoDb(g, true)));
  check('desligado de origem', preAmpAutomatico() === false && compensacaoDb(bass) === 0);
  check('ligado, baixa exatamente o pico da curva', compensacaoDb(bass, true) === -picoDb(bass), String(compensacaoDb(bass, true)));
  check('o ponto mais reforçado fica ao nível do original (nada passa de 0 dB)',
    [bass, bright, BANDAS.map((_, i) => (i === 0 ? GANHO_MAXIMO : 0)), BANDAS.map(() => GANHO_MAXIMO)].every((g) => topo(g) <= 0.1),
    topo(bass).toFixed(2));
  check('a diferença entre graves e médios é a mesma de sem pre-amp',
    Math.abs((respostaDb(bass, 60) - respostaDb(bass, 1000)) - ((respostaDb(bass, 60) + compensacaoDb(bass, true)) - (respostaDb(bass, 1000) + compensacaoDb(bass, true)))) < 1e-9);
  check('uma curva só a cortar não baixa nada', compensacaoDb(BANDAS.map(() => -6), true) === 0);
  check('o plano também não', compensacaoDb(PLANO, true) === 0);
  check('+20 em tudo baixa pelo menos 20 dB', compensacaoDb(BANDAS.map(() => GANHO_MAXIMO), true) <= -GANHO_MAXIMO);
  definirPreAmpAutomatico(true);
  const ligado = compensacaoLinear(bass);
  definirPreAmpAutomatico(false);
  check('o interruptor muda o que os motores recebem, e volta',
    ligado < 1 && Math.abs(ligado - Math.pow(10, -picoDb(bass) / 20)) < 1e-9 && compensacaoLinear(bass) === 1,
    ligado.toFixed(3));
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  check('o motor do iPhone reaplica a margem quando o interruptor muda',
    /\}, \[backend, player, eqGanhos, preAmpAutomatico\]\);/.test(ler('src/components/YouTubePlayerView.tsx')));
  check('a store liga o cálculo e reaplica no PC',
    /setPreAmpAutomatico: \(v\) => \{\n\s*definirPreAmpAutomatico\(v\);\n\s*set\(\{ preAmpAutomatico: v \}\);\n\s*void aplicarEqNoMotor\(ganhosEmVigor\(get\(\)\)\);/.test(ler('src/state/player.ts')));
  check('é do aparelho, como o EQ padrão', /'pref:preAmpAutomatico',/.test(ler('src/lib/prefsFusao.ts')));
}

console.log('\nmemoria por faixa');
const agora = Date.UTC(2026, 7, 29, 12, 0, 0);
const chave = chaveDaFaixa({ source: 'youtube', sourceId: 'abc' });
check('a chave e fonte:id', chave === 'youtube:abc');

let m: MemoriaDeAjustes = {};
// O ponto: uma faixa no normal NAO deixa registo, senao a memoria enchia-se de
// entradas que nao dizem nada.
m = guardar(m, chave, { rate: 1, ganhos: PLANO }, agora);
check('normal e plano nao deixa registo', Object.keys(m).length === 0);

m = guardar(m, chave, { rate: 0.8, ganhos: PLANO }, agora);
check('so a velocidade ja e registo', !!m[chave]);
check('guarda a velocidade', m[chave].rate === 0.8);
check('e nao guarda ganhos planos', m[chave].ganhos === null);

m = guardar(m, chave, { rate: 1, ganhos: perfilPorId('bass')!.ganhos }, agora);
check('so o EQ tambem e registo', m[chave].ganhos !== null);
check('e nao guarda a velocidade normal', m[chave].rate === null);

// Voltar tudo ao normal e como o utilizador desfaz.
m = guardar(m, chave, { rate: 1, ganhos: PLANO }, agora);
check('voltar ao normal APAGA a entrada', m[chave] === undefined);

console.log('\naplicar ao tocar');
let m2: MemoriaDeAjustes = {};
m2 = guardar(m2, 'youtube:x', { rate: 0.8, ganhos: perfilPorId('warm')!.ganhos }, agora);
const comRegisto = aoTocar(m2, 'youtube:x', { rate: 1, ganhos: PLANO });
check('devolve o que estava guardado', comRegisto.rate === 0.8 && comRegisto.lembrado === true);
check('e os ganhos guardados', comRegisto.ganhos[0] === perfilPorId('warm')!.ganhos[0]);

// O ajuste de uma faixa nao pode pingar para a seguinte.
const semRegisto = aoTocar(m2, 'youtube:outra', { rate: 1, ganhos: PLANO });
check('faixa sem registo volta ao padrao', semRegisto.rate === 1 && ePlano(semRegisto.ganhos));
check('e diz que nao era lembrada', semRegisto.lembrado === false);

const soRate = aoTocar(guardar({}, 'k', { rate: 1.5, ganhos: PLANO }, agora), 'k', { rate: 1, ganhos: PLANO });
check('registo so de velocidade nao inventa EQ', ePlano(soRate.ganhos) && soRate.rate === 1.5);

console.log('\nos ajustes NAO pingam de uma faixa para a seguinte');
// O bug relatado: pos-se uma musica lenta e a seguinte vinha lenta tambem. A
// causa era o padrao passado ser o estado ATUAL em vez do das Definicoes.
const memoria = guardar({}, 'youtube:lenta', { rate: 0.5, ganhos: PLANO }, agora);
const padrao = { rate: 1, ganhos: PLANO };
const primeira = aoTocar(memoria, 'youtube:lenta', padrao);
check('a faixa com registo vem lenta', primeira.rate === 0.5);
// A seguinte nao tem registo: TEM de voltar ao padrao, e nao herdar o 0.5.
const seguinte = aoTocar(memoria, 'youtube:outra', padrao);
check('a seguinte volta ao padrao e nao herda', seguinte.rate === 1);
check('e tambem nao herda o EQ',
  ePlano(aoTocar(guardar(memoria, 'youtube:eq', { rate: 1, ganhos: perfilPorId('bass')!.ganhos }, agora),
    'youtube:limpa', padrao).ganhos));
// E se o padrao NAO for 1, a faixa sem registo tem de vir com o padrao.
const comPadrao = aoTocar(memoria, 'youtube:nova', { rate: 1.5, ganhos: perfilPorId('warm')!.ganhos });
check('o padrao das Definicoes e que manda nas faixas sem registo',
  comPadrao.rate === 1.5 && comPadrao.ganhos[0] === perfilPorId('warm')!.ganhos[0]);

console.log('\no teto de faixas lembradas');
let grande: MemoriaDeAjustes = {};
for (let i = 0; i < MAX_FAIXAS + 50; i++) {
  grande = guardar(grande, `k${i}`, { rate: 1.2, ganhos: PLANO }, agora + i);
}
check('nao passa do teto', Object.keys(grande).length === MAX_FAIXAS, String(Object.keys(grande).length));
check('as que ficam sao as MAIS RECENTES', !!grande[`k${MAX_FAIXAS + 49}`] && !grande['k0']);
check('podar uma memoria pequena nao mexe nela',
  Object.keys(podar({ a: { rate: 1.1, ganhos: null, visto: 1 } })).length === 1);

console.log('\nreafinar um perfil nao pode deixar o que estava guardado orfao');
// O que se guarda por faixa sao os GANHOS, nao o nome do perfil. Quando o Bass
// boost foi reafinado, tudo o que estava guardado com a curva velha ficou a
// tocar a versao velha E deixou de corresponder a botao nenhum -- nem se
// percebia em que estado se estava. Instalar por cima nao limpa nada.
const BASS_ANTIGO = [6, 5, 3.5, 1, -1, -1.5, -0.5, 0, 0.5, 1];
check('a curva antiga do bass boost vira a nova',
  migrarCurvaAntiga(BASS_ANTIGO).every((g, i) => g === perfilPorId('bass')!.ganhos[i]),
  migrarCurvaAntiga(BASS_ANTIGO).join(','));
check('e passa a ser reconhecida como perfil', perfilDe(migrarCurvaAntiga(BASS_ANTIGO))?.id === 'bass');
check('um perfil ATUAL nao e tocado',
  migrarCurvaAntiga(perfilPorId('warm')!.ganhos).every((g, i) => g === perfilPorId('warm')!.ganhos[i]));
// Uma curva feita a mao e do utilizador: nao se lhe mexe.
check('uma curva a mao fica como esta',
  migrarCurvaAntiga([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])[3] === 4);
check('o plano fica plano', ePlano(migrarCurvaAntiga(PLANO)));
// E a migracao tem de acontecer AO LER, senao nao serve de nada.
check('a persistencia ja devolve a curva migrada',
  daPersistencia(JSON.stringify({ 'youtube:x': { rate: null, ganhos: BASS_ANTIGO, visto: 1 } }))['youtube:x']
    .ganhos!.every((g, i) => g === perfilPorId('bass')!.ganhos[i]));

console.log('\nler a persistencia sem confiar nela');
check('vazio da vazio', Object.keys(daPersistencia(null)).length === 0);
check('json partido da vazio', Object.keys(daPersistencia('{{{')).length === 0);
check('um array nao e memoria', Object.keys(daPersistencia('[1,2,3]')).length === 0);
check('entradas sem nada sao deitadas fora',
  Object.keys(daPersistencia('{"a":{"rate":null,"ganhos":null}}')).length === 0);
check('ganhos fora dos limites sao presos',
  daPersistencia('{"a":{"rate":null,"ganhos":[99,0,0,0,0,0,0,0,0,0],"visto":1}}').a.ganhos![0] === GANHO_MAXIMO);
check('rate invalido nao passa',
  daPersistencia('{"a":{"rate":"rapido","ganhos":[3,0,0,0,0,0,0,0,0,0],"visto":1}}').a.rate === null);
const ida = JSON.stringify(guardar({}, 'youtube:z', { rate: 0.7, ganhos: perfilPorId('vocal')!.ganhos }, agora));
check('ida e volta pela persistencia mantem tudo',
  JSON.stringify(daPersistencia(ida)) === ida, ida.slice(0, 60));

console.log('\no equalizador base, na mesma memoria das faixas');
// A chave nao pode colidir com faixa nenhuma: a app so conhece 'youtube' e
// 'spotify', e nenhuma delas sai do chaveDaFaixa como 'padrao'.
check('a chave e padrao:global', CHAVE_DO_PADRAO === 'padrao:global');
check('nao e a chave de uma faixa',
  chaveDaFaixa({ source: 'youtube', sourceId: 'global' }) !== CHAVE_DO_PADRAO);
check('sem linha nenhuma nao ha padrao guardado', padraoGuardado({}) === null);
const memoriaComPadrao: MemoriaDeAjustes = {
  [CHAVE_DO_PADRAO]: { rate: 1.25, ganhos: normalizar([4, 0, 0, 0, 0, 0, 0, 0, 0, 0]), visto: 10 },
};
check('a linha le-se de volta', padraoGuardado(memoriaComPadrao)?.rate === 1.25);
check('e nao se confunde com o que uma faixa lembra',
  aoTocar(memoriaComPadrao, 'youtube:abc', { rate: 1, ganhos: PLANO }).lembrado === false);

// Uma definicao nao caduca por se ouvirem trezentas musicas depois dela.
const cheia: MemoriaDeAjustes = { ...memoriaComPadrao };
for (let i = 0; i < MAX_FAIXAS + 50; i++) {
  cheia['youtube:t' + i] = { rate: 1.1, ganhos: null, visto: 1000 + i };
}
const podada = podar(cheia);
check('o padrao sobrevive a poda', padraoGuardado(podada)?.rate === 1.25);
check('e nao rouba lugar as faixas',
  Object.keys(podada).filter((k) => k !== CHAVE_DO_PADRAO).length === MAX_FAIXAS);
check('a poda deitou fora as mais antigas', podada['youtube:t0'] === undefined);

// Voltar a plano E a 1x e uma escolha explicita, e tem de viajar como as
// outras. Com os dois campos a null a linha era deitada fora pela
// persistencia -- e e por isso que o `guardarOPadrao` escreve sempre valores
// concretos, nunca nulls.
const raso = JSON.stringify({ [CHAVE_DO_PADRAO]: { rate: 1, ganhos: PLANO, visto: 5 } });
check('plano e 1x sobrevivem a persistencia', padraoGuardado(daPersistencia(raso))?.rate === 1);
check('com os dois a null nao sobreviveria',
  padraoGuardado(daPersistencia(JSON.stringify(
    { [CHAVE_DO_PADRAO]: { rate: null, ganhos: null, visto: 5 } }))) === null);

// A fusao e a mesma das faixas: a edicao mais recente ganha, venha de onde vier.
const doOutroAparelho: MemoriaDeAjustes = {
  [CHAVE_DO_PADRAO]: { rate: 0.9, ganhos: PLANO, visto: 20 },
};
check('o aparelho com a edicao mais recente ganha',
  padraoGuardado(fundirAjustes(memoriaComPadrao, doOutroAparelho))?.rate === 0.9);
check('e uma edicao antiga nao ressuscita',
  padraoGuardado(fundirAjustes(doOutroAparelho, memoriaComPadrao))?.rate === 0.9);

// A onda do telemovel: passa nos pontos que o dedo arrasta, e nao sai da caixa.
{
  const largura = 340, altura = 150, coluna = largura / BANDAS.length;
  const ganhos = [4.5, 0, 6, 0, -20, 20, 0, 0, 0, 5.5];
  const onda = ondaDoEqualizador(ganhos, largura, altura);
  // Pela ordem do ecra: a coluna i passa no ganho da banda ORDEM_NO_ECRA[i].
  const noPonto = ORDEM_NO_ECRA.every((b, i) =>
    Math.abs(onda((i + 0.5) * coluna) - (1 - (ganhos[b] + GANHO_MAXIMO) / (GANHO_MAXIMO * 2)) * altura) < 1e-6);
  check('a onda passa em todos os pontos das bandas, pela ordem do ecra', noPonto);
  check('a primeira coluna e a dos 64 Hz, nao a prateleira',
    Math.abs(onda(coluna / 2) - altura / 2) < 1e-6 && Math.abs(onda(1.5 * coluna) - (1 - (4.5 + GANHO_MAXIMO) / (GANHO_MAXIMO * 2)) * altura) < 1e-6);
  let dentro = true;
  for (let x = -10; x <= largura + 10; x += 0.5) {
    const y = onda(x);
    if (!(y >= 0 && y <= altura)) dentro = false;
  }
  check('e nunca sai da caixa, mesmo entre -20 e +20', dentro);
  check('antes da primeira banda fica direita', onda(0) === onda(coluna / 2));
  const plana = ondaDoEqualizador(PLANO, largura, altura);
  check('com o EQ plano e uma linha a meio', [0, 17, 170, 339].every((x) => plana(x) === altura / 2));
  check('sem largura nao rebenta', Number.isFinite(ondaDoEqualizador(ganhos, 0, altura)(5)));
}

console.log(bad === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${bad} caso(s) a falhar.\n`);
process.exit(bad === 0 ? 0 : 1);
