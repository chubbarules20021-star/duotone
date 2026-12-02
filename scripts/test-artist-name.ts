import {
  agruparPorArtista,
  aprenderComABiblioteca,
  aprenderVocabulario,
  artistaPrincipal,
  artistasDoNome,
  artistasDaFaixa,
  eDoArtista,
  canonizar,
  chaveDeArtista,
  displayArtist,
  tituloDaFaixa,
  tituloNoLeitor,
  extractArtist,
  limparPrefixoDeUpload,
  ladosPorConfirmar,
  registarNomeDoCatalogo,
  nomesDeConfianca,
  procurarNoTexto,
  registarArtistasDoVideo,
  VOCABULARIO_VAZIO,
  type Vocabulario,
} from '../src/lib/artistName.ts';

let mau = 0;
const eq = (rotulo: string, veio: unknown, esperado: unknown) => {
  const ok = veio === esperado;
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${ok ? '' : `  -> esperado "${esperado}", veio "${veio}"`}`);
};
const check = (rotulo: string, ok: boolean, extra = '') => {
  if (!ok) mau++;
  console.log(`  ${ok ? 'ok   ' : 'FALHA'} ${rotulo}${extra ? '  -> ' + extra : ''}`);
};

console.log('\na chave que agrupa');
eq('ignora maiusculas', chaveDeArtista('JUICE WRLD'), chaveDeArtista('juice wrld'));
eq('ignora acentos', chaveDeArtista('Beyoncé'), 'beyonce');
eq('ignora pontuacao', chaveDeArtista('J. Cole'), 'j cole');
eq('a virgula nao parte o nome', chaveDeArtista('Tyler, The Creator'), 'tyler the creator');
// O cifrao e estilizacao, nao pontuacao: sem isto ficavam dois artistas.
eq('A$AP e ASAP sao o mesmo', chaveDeArtista('A$AP Rocky'), chaveDeArtista('ASAP Rocky'));
eq('vazio nao rebenta', chaveDeArtista(null), '');
check('NAO junta artistas diferentes', chaveDeArtista('Drake') !== chaveDeArtista('Drakeo'));

console.log('\ncolaboracoes: fica o principal');
eq('& corta', artistaPrincipal('Juice Wrld & Trippie Redd'), 'Juice Wrld');
eq('x corta', artistaPrincipal('Lil Tjay x Lil Durk'), 'Lil Tjay');
eq('feat corta', artistaPrincipal('Drake feat. Future'), 'Drake');
// O risco desta funcao: partir um nome que leva o separador dentro.
eq('a virgula NAO corta', artistaPrincipal('Tyler, The Creator'), 'Tyler, The Creator');
eq('um x no meio de uma palavra nao corta', artistaPrincipal('Rex Orange County'), 'Rex Orange County');
eq('um & sem espacos nao corta', artistaPrincipal('AC&DC'), 'AC&DC');

console.log('\nprefixos de quem faz upload');
eq('(LEAK)', limparPrefixoDeUpload('(LEAK) Lil Tjay x Lil Durk - No Talking'), 'Lil Tjay x Lil Durk - No Talking');
eq('[FREE]', limparPrefixoDeUpload('[FREE] Artista - Musica'), 'Artista - Musica');
eq('NEW solto', limparPrefixoDeUpload('NEW Artista - Musica'), 'Artista - Musica');
eq('dois seguidos', limparPrefixoDeUpload('(LEAK) [HQ] Artista - Musica'), 'Artista - Musica');
eq('um titulo normal fica igual', limparPrefixoDeUpload('Artista - Musica'), 'Artista - Musica');
// Nao pode comer um titulo que SEJA so um parentesis.
eq('nao devolve vazio', limparPrefixoDeUpload('(Interlude)'), '(Interlude)');

console.log('\nas 17 faixas reais da biblioteca');
// Estes titulos sao mesmo da biblioteca do Joao — foi neles que se mediram os
// 6 erros e os quatro grupos onde devia haver um.
const biblioteca = [
  { source: 'youtube', title: 'juice wrld - wishing well', artist: 'JuiceWRLDVEVO' },
  { source: 'youtube', title: 'JUICE WRLD - ROBBERY', artist: 'Some Uploader' },
  { source: 'youtube', title: 'Juice Wrld & Trippie Redd - Tell Me U Luv Me', artist: 'Rap Nation' },
  { source: 'youtube', title: 'Juice WRLD - Lucid Dreams', artist: 'Juice WRLD - Topic' },
  { source: 'youtube', title: 'Juice WRLD - Orlando', artist: 'Juice WRLD - Topic' },
  { source: 'youtube', title: '(LEAK) Lil Tjay x Lil Durk - No Talking', artist: 'Leak Channel' },
  { source: 'youtube', title: 'Lil Tjay - Calling My Phone', artist: 'Lil Tjay - Topic' },
  { source: 'youtube', title: 'Meus planos - BrazzaOg', artist: 'Uploads' },
  { source: 'youtube', title: 'Brazza Og - Outra', artist: 'Brazza Og - Topic' },
  { source: 'youtube', title: 'The Weeknd - Blinding Lights', artist: 'TheWeekndVEVO' },
  { source: 'youtube', title: 'Drake - Passionfruit', artist: 'Drake - Topic' },
  { source: 'youtube', title: 'Eminem - Lose Yourself', artist: 'EminemMusic' },
  { source: 'youtube', title: 'Kendrick Lamar - Poetic Justice', artist: 'Random' },
  { source: 'youtube', title: 'Travis Scott - SICKO MODE', artist: 'TravisScottVEVO' },
  { source: 'youtube', title: 'XXXTENTACION - what are you so afraid of', artist: 'Uploader' },
  { source: 'youtube', title: 'Future - Married to the Game', artist: 'Future - Topic' },
  { source: 'youtube', title: 'ZillaKami - THREATS', artist: 'ZillaKami' },
  // Caso real que criava um artista falso: o canal aparecia no fim do título
  // e, por ser mais comprido, ganhava ao artista verdadeiro.
  { source: 'youtube', title: 'Juice Wrld-Backspinn Prod.by Xan-Wrld999', artist: 'Xan-Wrld999' },
];

const vocabulario = aprenderVocabulario(biblioteca);
const grupos = agruparPorArtista(biblioteca);
const nomes = grupos.map((g) => g.nome);

// O ponto da funcionalidade: um so Juice WRLD, e escrito como deve ser.
const juice = grupos.filter((g) => chaveDeArtista(g.nome) === 'juice wrld');
check('ha UM so grupo de Juice WRLD', juice.length === 1, `${juice.length} grupos`);
eq('e escreve-se Juice WRLD', juice[0]?.nome, 'Juice WRLD');
check('com as seis faixas dele', juice[0]?.faixas.length === 6, String(juice[0]?.faixas.length));
check('o uploader Xan-Wrld999 NAO vira artista', !nomes.includes('Xan-Wrld999'));
eq('o caso exato da screenshot encontra Juice WRLD',
  displayArtist(biblioteca[biblioteca.length - 1], vocabulario), 'Juice WRLD');

const tjay = grupos.filter((g) => chaveDeArtista(g.nome) === 'lil tjay');
check('o (LEAK) x colaboracao junta-se ao Lil Tjay', tjay.length === 1 && tjay[0].faixas.length === 2,
  `${tjay.length} grupos, ${tjay[0]?.faixas.length} faixas`);

// O titulo ao contrario, que so o vocabulario resolve.
eq('titulo ao contrario, com o vocabulario',
  extractArtist('Meus planos - BrazzaOg', 'Uploads', vocabulario), 'Brazza Og');
eq('e SEM vocabulario nao se inventa',
  extractArtist('Meus planos - BrazzaOg', 'Uploads', VOCABULARIO_VAZIO), 'Meus planos');

console.log('\nos nomes ficam escritos como deve ser');
eq('do VEVO sai o nome separado', extractArtist('x', 'TheWeekndVEVO'), 'The Weeknd');
eq('o - Topic manda', extractArtist('seja o que for', 'Juice WRLD - Topic'), 'Juice WRLD');
eq('minusculas no titulo sao corrigidas',
  extractArtist('juice wrld - wishing well', 'qualquer', vocabulario), 'Juice WRLD');
eq('maiusculas tambem',
  extractArtist('JUICE WRLD - ROBBERY', 'qualquer', vocabulario), 'Juice WRLD');

console.log('\no que NAO se deve fazer');
// Fundir dois artistas diferentes e pior do que os separar: um desaparece.
check('Drake e Drakeo ficam separados',
  chaveDeArtista('Drake') !== chaveDeArtista('Drakeo the Ruler'));
check('nenhum grupo tem o nome vazio', grupos.every((g) => g.nome.trim().length > 0));
check('as faixas nao se perdem no agrupamento',
  grupos.reduce((n, g) => n + g.faixas.length, 0) === biblioteca.length,
  `${grupos.reduce((n, g) => n + g.faixas.length, 0)} de ${biblioteca.length}`);
check('nao ha duas chaves iguais', new Set(grupos.map((g) => g.chave)).size === grupos.length);
// Um titulo que nao diz o artista em lado nenhum NAO se adivinha.
eq('sem pistas, fica o canal', extractArtist('When It Rains It Pours', 'LusiEntertainment'), 'LusiEntertainment');
eq('um hifen de Remix nao inventa um artista',
  extractArtist('When It Rains-Remix', 'LusiEntertainment'), 'LusiEntertainment');
eq('Artista-Musica sem espacos funciona para nomes compostos',
  extractArtist('Brazza Og-Nova Musica', 'Uploads', vocabulario), 'Brazza Og');
eq('Artista-Musica sem espacos funciona quando o canal confirma um nome curto',
  extractArtist('ZillaKami-THREATS', 'ZillaKami', VOCABULARIO_VAZIO), 'ZillaKami');

console.log('\no Spotify nao passa pela extracao');
eq('o artista do Spotify e fiavel',
  displayArtist({ source: 'spotify', title: 'x', artist: 'Radiohead' }), 'Radiohead');
eq('mas a colaboracao continua a cortar-se',
  displayArtist({ source: 'spotify', title: 'x', artist: 'Drake feat. Future' }), 'Drake');

console.log('\ncompatibilidade: quem chama sem vocabulario continua a funcionar');
eq('dois argumentos ainda chegam', extractArtist('Drake - Passionfruit', 'Random'), 'Drake');
eq('displayArtist com um argumento',
  displayArtist({ source: 'youtube', title: 'Drake - Passionfruit', artist: 'Random' }), 'Drake');
eq('nada de nada da null', extractArtist(null, null), null);
eq('canonizar sem vocabulario da null', canonizar('Juice WRLD', VOCABULARIO_VAZIO), null);


console.log('\ntitulos ao contrario com sufixo de versao');
// Caso real, reportado com um print: a app abriu a pagina do artista
// chamada "poster boy" -- que e a MUSICA. O titulo era
// `poster boy - Zhollis (Perfectly Slowed)`, e o lado direito ficava
// `Zhollis (Perfectly Slowed)`, que nunca casava com `Zhollis` no
// vocabulario. O catalogo confirma quem e quem: "poster boy" e uma faixa
// do 2hollis.
{
  const vocab = aprenderVocabulario([
    { source: 'youtube', title: 'crush', artist: 'Zhollis - Topic' },
    { source: 'youtube', title: 'poster boy - Zhollis (Perfectly Slowed)', artist: 'Um Canal' },
  ]);
  const artista = (t: string) =>
    displayArtist({ source: 'youtube', title: t, artist: 'Um Canal' }, vocab);

  eq('destroca o titulo apesar do (Perfectly Slowed)',
    artista('poster boy - Zhollis (Perfectly Slowed)'), 'Zhollis');
  eq('e com dois sufixos colados',
    artista('poster boy - Zhollis (Perfectly Slowed) (Lyrics)'), 'Zhollis');
  eq('e com parentesis rectos',
    artista('poster boy - Zhollis [Official Audio]'), 'Zhollis');
  // O que NAO pode partir: um titulo na ordem certa fica na ordem certa.
  eq('a ordem normal continua a dar o artista',
    artista('Zhollis - poster boy'), 'Zhollis');
  eq('e um artista desconhecido de ambos os lados nao se troca',
    artista('alguma musica - alguem sem nome'), 'alguma musica');
}

console.log('\no vocabulario que a app usa por omissao');
// A razao de fundo do bug: o `displayArtist` sabia destrocar, mas a app
// chamava-o SEM vocabulario em 17 dos 19 sitios -- a maquinaria estava
// escrita e morta. Agora ha um vocabulario aprendido da biblioteca.
{
  const semNada = displayArtist({
    source: 'youtube', title: 'poster boy - Zhollis (Perfectly Slowed)', artist: 'Um Canal',
  });
  eq('antes de aprender fica o que o titulo diz', semNada, 'poster boy');

  aprenderComABiblioteca([
    { source: 'youtube', title: 'crush', artist: 'Zhollis - Topic' },
  ]);
  const depois = displayArtist({
    source: 'youtube', title: 'poster boy - Zhollis (Perfectly Slowed)', artist: 'Um Canal',
  });
  eq('depois de aprender, sem lhe passar nada, ja acerta', depois, 'Zhollis');

  // Aprender com uma lista vazia nao pode APAGAR o que ja se sabia.
  aprenderComABiblioteca([]);
  eq('uma leitura vazia nao desaprende', displayArtist({
    source: 'youtube', title: 'poster boy - Zhollis (Perfectly Slowed)', artist: 'Um Canal',
  }), 'Zhollis');
}

console.log('\nconfirmacao automatica pelo catalogo');
{
  const faixas = ['(Slowed)', '(Lyrics)', '(Looped)'].map((versao) => ({
    source: 'youtube', title: `Tema Desconhecido - Artista Novo ${versao}`, artist: 'Uploads',
  }));
  const vocab = aprenderVocabulario(faixas);
  eq('versoes repetidas nao confirmam um artista', ladosPorConfirmar(faixas[0], vocab).join('|'), 'Tema Desconhecido|Artista Novo');
  eq('canal oficial dispensa catalogo', ladosPorConfirmar({ ...faixas[0], artist: 'Artista Novo - Topic' }, vocab).length, 0);
  eq('Spotify dispensa catalogo', ladosPorConfirmar({ ...faixas[0], source: 'spotify' }, vocab).length, 0);
  registarNomeDoCatalogo('Tema Desconhecido', null);
  registarNomeDoCatalogo('Artista Novo', 'Artista Novo');
  aprenderComABiblioteca(faixas);
  eq('destroca sem canais oficiais', displayArtist(faixas[0]), 'Artista Novo');
  eq('agrupamento usa a mesma confirmacao', agruparPorArtista(faixas)[0].nome, 'Artista Novo');
  check('as recomendacoes confiam no artista confirmado', nomesDeConfianca(faixas).has('artista novo'));
  check('as versoes nao transformam a musica em artista', !nomesDeConfianca(faixas).has('tema desconhecido'));
  registarNomeDoCatalogo('Grafia Errada', 'Nome Correto');
  aprenderComABiblioteca([{ source: 'youtube', title: 'Outra Faixa - Grafia Errada (Lyrics)', artist: 'Uploads' }]);
  eq('confirmacao da faixa corrige tambem a grafia', displayArtist({ source: 'youtube', title: 'Outra Faixa - Grafia Errada (Lyrics)', artist: 'Uploads' }), 'Nome Correto');
  registarNomeDoCatalogo('Primeiro Artista', 'Primeiro Artista');
  registarNomeDoCatalogo('Segundo Artista', 'Segundo Artista');
  eq('dois artistas confirmados preservam a ordem', displayArtist({ source: 'youtube', title: 'Primeiro Artista - Segundo Artista', artist: 'Uploads' }, aprenderVocabulario([])), 'Primeiro Artista');
}

// --- Nomes que são títulos, apanhados na biblioteca real (2.694 faixas) ---
// O número de faixa de um rip não é parte do nome: sem isto ficava um cartão
// `01. N.W.A` ao lado do `N.W.A` que a pessoa já tinha.
eq('número de faixa sai do artista', extractArtist('01. N.W.A - Straight Outta Compton', null), 'N.W.A');
eq('número de faixa com ponto e espaço', extractArtist('9. L7NNON - Alguma Coisa', null), 'L7NNON');
// Um artista não se chama "(Official Music Video)": quando a marca de título
// está à esquerda, o título está ao contrário.
eq('marca de vídeo denuncia o lado errado',
  extractArtist('BURN IT DOWN (Official Music Video) [4K Upgrade] - Linkin Park', null), 'Linkin Park');
eq('marca em português também conta',
  extractArtist('CARNÍVORO (Clipe Oficial) - MC Alguem', null), 'MC Alguem');
// Parêntese por fechar é um título cortado a meio, nunca um nome.
eq('parêntese por fechar não é artista', extractArtist('That Go! (feat. T - alguem', null), 'alguem');
// E o caso normal não pode mexer-se.
eq('título normal continua igual', extractArtist('Juice WRLD - Lucid Dreams', null), 'Juice WRLD');

// --- O título mostrado, sem o artista à frente nem marcas de upload ---
const yt = (title: string, artist: string | null = null) => ({ source: 'youtube', title, artist });
eq('tira o artista e a marca do fim',
  tituloDaFaixa(yt('Playboi Carti - @ MEH [Official Video]')), '@ MEH');
eq('a marca sozinha entre parênteses também sai',
  tituloDaFaixa(yt('Bankroll Mafia - No Color (Audio)')), 'No Color');
eq('número de faixa e marca ao mesmo tempo',
  tituloDaFaixa(yt('5. Yunk Vino - Magic City (Official Visual)')), 'Magic City');
// O `feat.` é parte do nome da música e FICA; só a marca é que sai.
eq('o feat fica, a marca sai',
  tituloDaFaixa(yt('Seether - Broken (feat. Amy Lee) (Official Audio)')), 'Broken (feat. Amy Lee)');
// As versões de leaks dizem qual é o ficheiro: não são marketing.
eq('as versões ficam',
  tituloDaFaixa(yt('Juice WRLD - Following My Lead (v2)')), 'Following My Lead (v2)');
eq('sem marcas fica só o título', tituloDaFaixa(yt('Deftones - Root')), 'Root');
// Sem traço não há o que cortar, e um título que não é do artista fica inteiro.
eq('título sem traço não se toca', tituloDaFaixa(yt('Uma Música Sem Traço')), 'Uma Música Sem Traço');
// Fora do YouTube o título já vem limpo da API da fonte.
eq('o Spotify não passa por isto',
  tituloDaFaixa({ source: 'spotify', title: 'Drake - Passionfruit', artist: 'Drake' }),
  'Drake - Passionfruit');

// --- O título no Now Playing: sem nenhum parêntese no fim ---
eq('o que vem entre parênteses no fim sai',
  tituloNoLeitor(yt('TESLA (Slowed electro mix)')), 'TESLA');
eq('o feat também sai, e a marca com ele',
  tituloNoLeitor(yt('Seether - Broken (feat. Amy Lee) (Official Audio)')), 'Broken');
eq('parênteses e parênteses retos seguidos',
  tituloNoLeitor(yt('Song (Slowed) [Reverb]')), 'Song');
eq('um parêntese a meio do título fica',
  tituloNoLeitor(yt('Song (Remix) Pt. 2')), 'Song (Remix) Pt. 2');
eq('um título que é só parênteses fica como estava',
  tituloNoLeitor(yt('(Intro)')), '(Intro)');
// As listas não mudam: é lá que se distingue a versão.
eq('as listas continuam com a versão',
  tituloDaFaixa(yt('TESLA (Slowed electro mix)')), 'TESLA (Slowed electro mix)');

// ------------------------------------------------ o aquecimento (6/10) ----
console.log('\na procura no texto pelas palavras dá o mesmo que percorrer o vocabulário');
{
  // O algoritmo de antes, tal e qual: é a referência.
  const antes = (texto: string, v: Vocabulario): string | null => {
    const chaveDoTexto = ` ${chaveDeArtista(texto)} `;
    let melhor: string | null = null, melhorTamanho = 0;
    for (const [chave, nome] of v.fiaveis) {
      if (chave.length < 3) continue;
      if (chave.length > melhorTamanho && chaveDoTexto.includes(` ${chave} `)) { melhor = nome; melhorTamanho = chave.length; }
    }
    return melhor;
  };
  let semente = 11;
  const aleatorio = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff; };
  const palavras = ['juice', 'wrld', 'lil', 'uzi', 'vert', 'carti', 'ab', 'x', 'the', 'kid', 'cudi', 'mac', 'miller', '21', 'savage', 'a', 'rocky', 'sza', 'go'];
  const frase = (n: number) => Array.from({ length: n }, () => palavras[Math.floor(aleatorio() * palavras.length)]).join(' ');
  let iguais = 0, total = 0;
  for (let ronda = 0; ronda < 60; ronda++) {
    const fiaveis = new Map<string, string>();
    for (let i = 0; i < 40; i++) {
      const nome = frase(1 + Math.floor(aleatorio() * 3));
      const chave = chaveDeArtista(nome);
      // Grafias diferentes para chaves do mesmo tamanho: o empate decide-se pela ordem.
      if (!fiaveis.has(chave)) fiaveis.set(chave, `${nome.toUpperCase()}#${i}`);
    }
    const v: Vocabulario = { ...VOCABULARIO_VAZIO, fiaveis };
    for (let i = 0; i < 40; i++) {
      const texto = `${frase(1 + Math.floor(aleatorio() * 7))} (Official Video)`;
      total++;
      if (procurarNoTexto(texto, v) === antes(texto, v)) iguais++;
    }
  }
  check(`o mesmo resultado em ${total} textos ao acaso`, iguais === total, `${total - iguais} diferentes`);
  const v: Vocabulario = { ...VOCABULARIO_VAZIO, fiaveis: new Map([['juice', 'Juice'], ['juice wrld', 'Juice WRLD'], ['go', 'Go']]) };
  eq('fica com o nome mais longo', procurarNoTexto('Juice Wrld Lucid Dreams', v), 'Juice WRLD');
  eq('nomes com menos de três letras não contam', procurarNoTexto('go go go', v), null);
  eq('texto vazio', procurarNoTexto('', v), null);
}

console.log('\na memória do nome e do título é por vocabulário');
{
  const t = { source: 'youtube', title: 'Meus planos - BrazzaOg', artist: 'Canal Qualquer' };
  const sem = displayArtist(t, VOCABULARIO_VAZIO);
  const comBrazza = aprenderVocabulario([{ title: 'x', artist: 'BrazzaOg - Topic' }]);
  eq('sem vocabulário, o lado esquerdo', sem, 'Meus planos');
  eq('com outro vocabulário a resposta muda (não fica a antiga)', displayArtist(t, comBrazza), 'BrazzaOg');
  eq('e a primeira continua certa', displayArtist(t, VOCABULARIO_VAZIO), 'Meus planos');
  eq('o título também', tituloDaFaixa(t, comBrazza), 'Meus planos');
  eq('repetir dá o mesmo', displayArtist(t, comBrazza), 'BrazzaOg');
}

console.log('\na confiança guardada só vale para o mesmo conteúdo e o mesmo catálogo');
{
  const tres = (artista: string) => ['Um', 'Dois', 'Tres'].map((m) => ({ title: `${artista} - ${m}`, artist: 'uploads' }));
  const lista = [...tres('Artista Guardado')];
  const k = chaveDeArtista('Artista Guardado');
  check('três faixas: de confiança', nomesDeConfianca(lista).has(k));
  const devolvida = nomesDeConfianca(lista);
  devolvida.clear();
  check('mexer no que se devolveu não estraga a guardada', nomesDeConfianca(lista).has(k));
  check('com uma faixa a menos o resultado é outro', !nomesDeConfianca(lista.slice(0, 2)).has(k));
  // O catálogo diz que o nome não é artista: tem de contar, mesmo com o conteúdo igual.
  registarNomeDoCatalogo('Artista Guardado', null);
  check('uma resposta nova do catálogo refaz a conta', !nomesDeConfianca(lista).has(k));
}

// 9/10: "às vezes há artistas no nome do título e o título no sítio do artista".
console.log('\no artista e o título no sítio certo');
{
  const v = VOCABULARIO_VAZIO;
  const wshh = { source: 'youtube', title: 'Rich The Kid "Plug" Feat. Kodak Black (WSHH Exclusive - Official Music Video)', artist: 'WORLDSTARHIPHOP' };
  eq('um traço dentro de parênteses não separa artista e título', displayArtist(wshh, v), 'Rich The Kid');
  eq('e o título é o que está entre aspas, com o feat.', tituloDaFaixa(wshh, v), 'Plug Feat. Kodak Black');
  eq('Artista "Título" com uma marca de upload', displayArtist({ source: 'youtube', title: 'Lil Tecca "Ransom" (Official Music Video)', artist: 'Lyrical Lemonade' }, v), 'Lil Tecca');
  eq('sem sinal nenhum, as aspas não inventam um artista', displayArtist({ source: 'youtube', title: 'Say "Hello"', artist: 'Um Canal' }, v), 'Um Canal');
  eq('o traço fora dos parênteses continua a separar', displayArtist({ source: 'youtube', title: 'DDG - Elon Musk ft. Gunna (Official Audio)', artist: 'DDG' }, v), 'DDG');
  eq('e o título também', tituloDaFaixa({ source: 'youtube', title: 'DDG - Elon Musk ft. Gunna (Official Audio)', artist: 'DDG' }, v), 'Elon Musk ft. Gunna');

  const aoContrario = { source: 'youtube', title: 'Max Win - Isak', artist: 'Isak' };
  eq('título ao contrário no canal do artista: troca-se', displayArtist(aoContrario, v), 'Isak');
  eq('e o título fica a música', tituloDaFaixa(aoContrario, v), 'Max Win');
  eq('canal com sufixo (Official) também confirma', displayArtist({ source: 'youtube', title: 'Max Win - Isak', artist: 'IsakOfficial' }, v), 'Isak');
  eq('o canal do lado esquerdo continua a mandar', displayArtist({ source: 'youtube', title: 'Isak - Max Win', artist: 'Isak' }, v), 'Isak');
  eq('um título curto que é o começo do canal não vira artista', displayArtist({ source: 'youtube', title: 'Rapper Novo - Music', artist: 'Music Lab' }, v), 'Rapper Novo');
  eq('um canal qualquer não troca nada', displayArtist({ source: 'youtube', title: 'Juice WRLD - Lucid Dreams', artist: 'Lyrical Lemonade' }, v), 'Juice WRLD');
}

// "Ft." colado ao nome (10/10): o Radio de "Eloy Ft.Randy" não arrancava.
{
  eq('Ft. colado no canal', displayArtist({ source: 'youtube', title: 'Fuera Del Planeta', artist: 'Eloy Ft.Randy' }), 'Eloy');
  eq('Ft. colado no título', displayArtist({ source: 'youtube', title: 'Eloy Ft.Randy - Fuera Del Planeta', artist: 'Uploads' }), 'Eloy');
  eq('feat. colado', artistaPrincipal('Drake feat.Future'), 'Drake');
  eq('um nome com "ft" lá dentro fica', artistaPrincipal('Daft Punk'), 'Daft Punk');
  eq('um ponto sem nada a seguir fica', artistaPrincipal('Lil Ft.'), 'Lil Ft.');
}

// 11/10: a página do Lil Uzi Vert dava às músicas o artista da página, e o
// "wokeuplikethis*" (do Playboi Carti, com ele) ficou "Lil Uzi Vert" no catálogo.
{
  console.log('\nos artistas de cada vídeo (a página do artista, 11/10)');
  const voc = aprenderVocabulario([]);
  registarArtistasDoVideo('wokeup', ['Playboi Carti', 'Lil Uzi Vert']);
  const guardada = { source: 'youtube', sourceId: 'wokeup', title: 'wokeuplikethis*', artist: 'Lil Uzi Vert' };
  eq('a guardada com o convidado mostra o principal', displayArtist(guardada, voc), 'Playboi Carti');
  eq('e o título fica', tituloDaFaixa(guardada, voc), 'wokeuplikethis*');
  eq('a guardada com o principal fica', displayArtist({ ...guardada, artist: 'Playboi Carti' }, voc), 'Playboi Carti');
  eq('um artista que não é do vídeo não se troca', displayArtist({ ...guardada, artist: 'Carti Fan Uploads' }, voc), 'Carti Fan Uploads');
  eq('sem o vídeo conhecido fica como estava', displayArtist({ ...guardada, sourceId: 'outro' }, voc), 'Lil Uzi Vert');
  eq('a faixa nova da página (todos, o principal primeiro)', displayArtist({ ...guardada, artist: 'Playboi Carti & Lil Uzi Vert' }, voc), 'Playboi Carti');
  eq('registar o mesmo outra vez não muda nada', registarArtistasDoVideo('wokeup', ['Playboi Carti', 'Lil Uzi Vert']), false);
  // O título do YouTube Music traz o convidado entre parênteses (11/10, a 4.9.2
  // ainda dizia "Lil Uzi Vert"): a procura no título não o pode apanhar.
  const vocDosDois = aprenderVocabulario([
    { source: 'youtube', title: 'XO Tour Llif3', artist: 'Lil Uzi Vert - Topic' },
    { source: 'youtube', title: 'Punk Monk', artist: 'Playboi Carti - Topic' },
  ]);
  const comFeat = { source: 'youtube', sourceId: 'w2', title: 'wokeuplikethis* (feat. Lil Uzi Vert)', artist: 'Playboi Carti & Lil Uzi Vert' };
  eq('"(feat. X)" no título não ganha ao artista', displayArtist(comFeat, vocDosDois), 'Playboi Carti');
  eq('"[ft. X]" também não', displayArtist({ ...comFeat, title: 'wokeuplikethis* [ft. Lil Uzi Vert]' }, vocDosDois), 'Playboi Carti');
  registarArtistasDoVideo('w3', ['Playboi Carti', 'Lil Uzi Vert']);
  eq('a guardada com o convidado, já aprendida', displayArtist({ ...comFeat, sourceId: 'w3', artist: 'Lil Uzi Vert' }, vocDosDois), 'Playboi Carti');
}

// 16/10 (auditoria 20): "Timeless" aparecia como artista de uma linha cujo
// título era "The Weeknd, Playboi Carti". O catálogo conhece um grupo alemão
// chamado Timeless (fica fiável), e o lado esquerdo, com a vírgula, não era
// conhecido como um todo: a regra do título ao contrário trocava os lados.
{
  console.log('\na lista de artistas com vírgula (o "Timeless", 16/10)');
  const voc0 = aprenderVocabulario([]);
  const faixa = { source: 'youtube', title: 'The Weeknd, Playboi Carti - Timeless (Official Audio)', artist: 'Uploads da Malta' };
  eq('o primeiro conhecido da lista basta: não se pergunta ao catálogo', ladosPorConfirmar(faixa, voc0).length, 0);
  registarNomeDoCatalogo('Timeless', 'Timeless');
  const voc = aprenderVocabulario([]);
  eq('o artista é o primeiro da lista', displayArtist(faixa, voc), 'The Weeknd');
  eq('e o título é a música', tituloDaFaixa(faixa, voc), 'Timeless');
  const doCanal = { source: 'youtube', title: 'The Weeknd, Playboi Carti - Timeless', artist: 'The Weeknd' };
  eq('no canal dele também', displayArtist(doCanal, voc), 'The Weeknd');
  eq('o título também', tituloDaFaixa(doCanal, voc), 'Timeless');
  // Um nome com vírgula continua inteiro quando a primeira parte não é um
  // artista conhecido.
  eq('"Tyler, The Creator" fica inteiro', displayArtist({ source: 'youtube', title: 'Tyler, The Creator - EARFQUAKE', artist: 'Uploads' }, voc), 'Tyler, The Creator');
  eq('ao contrário, de verdade, continua a trocar', displayArtist({ source: 'youtube', title: 'Uma Musica Qualquer - Timeless', artist: 'Uploads' }, voc), 'Timeless');
}

{
  console.log('\nvários artistas, cada um com a sua página (30/11)');
  const voc = aprenderVocabulario([]);
  const nomes = (n: string) => artistasDoNome(n, voc).join(' | ');
  eq('a lista corta-se', nomes('DaBoii, OHGEESY, Fenix Flexin'), 'DaBoii | OHGEESY | Fenix Flexin');
  eq('"Tyler, The Creator" fica inteiro', nomes('Tyler, The Creator'), 'Tyler, The Creator');
  eq('numa lista também', nomes('Tyler, The Creator, Kali Uchis'), 'Tyler, The Creator | Kali Uchis');
  eq('"The Weeknd" é um artista e não o fim de outro nome', nomes('Drake, The Weeknd'), 'Drake | The Weeknd');
  eq('sem vírgula fica como está', nomes('Lil Uzi Vert'), 'Lil Uzi Vert');
  eq('vazio não dá nomes', artistasDoNome('', voc).length, 0);
  const crestside = { source: 'youtube', sourceId: 'crest', title: 'Crestside (Remix) (Official Video) (ft. Slimmy B)', artist: 'DaBoii, OHGEESY, Fenix Flexin' };
  const doDaBoii = { source: 'youtube', sourceId: 'outra', title: 'Outra Musica', artist: 'DaBoii' };
  const grupos = agruparPorArtista([crestside, doDaBoii]);
  const de = (chave: string) => grupos.find((g) => g.chave === chave)?.faixas.length ?? 0;
  eq('o DaBoii tem as duas', de('daboii'), 2);
  eq('o OHGEESY tem a de todos', de('ohgeesy'), 1);
  eq('o Fenix Flexin também', de('fenix flexin'), 1);
  check('e não há um cartão dos três', !grupos.some((g) => g.chave === 'daboii ohgeesy fenix flexin'));
  check('a página do OHGEESY aceita-a', eDoArtista(crestside, 'ohgeesy', voc));
  check('a de outro não', !eDoArtista(crestside, 'slimmy b', voc));
}

{
  console.log('\nmuitos cantores: o título ao contrário com uma LISTA, e todos os nomes (1/12)');
  // Títulos reais do catálogo partilhado, com o canal que lá está. A lista inteira
  // nunca é conhecida nem é o canal, e a app ficava com a música no lugar do artista.
  const casos = [
    ['Fuck It Up - Disco Lines, SIDEPIECE, Mike Sherm (Official Visualizer)', 'Disco Lines', 'Disco Lines, SIDEPIECE, Mike Sherm', 'Fuck It Up'],
    ['FANTASMA - Kadu Martins, Ana Laura Lopes, MC Leozin, MC Menor DN, Gordão do PC (Lyric Vídeo)', 'Kadu Martins', 'Kadu Martins, Ana Laura Lopes, MC Leozin, MC Menor DN, Gordão do PC', 'FANTASMA'],
    ['JET NA BEIRA MAR - MC Ryan SP, MC Meno K, Boladin 211, MC Brinquedo, MC Rick, MC Luuky (DJ Japa NK', 'Mc Brinquedo', 'MC Ryan SP, MC Meno K, Boladin 211, MC Brinquedo, MC Rick, MC Luuky', 'JET NA BEIRA MAR'],
    ['Alamak - Rizky Febian, Adrian Khalif | Lirik Lagu', 'Rizky Febian', 'Rizky Febian, Adrian Khalif', 'Alamak'],
    ['BOYM - Maduming Kwarto, Just Hush & Oj River', 'Maduming Kwarto', 'Maduming Kwarto, Just Hush', 'BOYM'],
  ] as const;
  const faixas = casos.map(([title, artist]) => ({ source: 'youtube', title, artist }));
  const voc = aprenderVocabulario(faixas);
  for (const [i, [, canal, artista, titulo]] of casos.entries()) {
    eq(`"${titulo}" (canal ${canal}): o artista`, displayArtist(faixas[i]!, voc), artista);
    eq(`"${titulo}": o título`, tituloDaFaixa(faixas[i]!, voc), titulo);
  }
  // Pelo vocabulário: a lista à direita tem um nome conhecido e a esquerda não.
  const vocTravis = aprenderVocabulario([]);
  eq('"… - Travis Scott, James Blake" num canal de uploads', displayArtist({ source: 'youtube', title: 'stop trying to be god - Travis Scott, James Blake', artist: 'out here vibin' }, vocTravis), 'Travis Scott');
  // Os do lado certo não viram: títulos com vírgulas e listas à esquerda.
  const certos = [
    ["Stevie Wonder - Signed, Sealed, Delivered I'm Yours", 'Stevie Wonder', 'Stevie Wonder'],
    ['Stephen Sanchez - LOVE, LOVE, LOVE (Official Lyric Video)', 'Stephen Sanchez', 'Stephen Sanchez'],
    ["Jeff Buckley - Lover, You Should've Come Over", 'Jeff Buckley Music', 'Jeff Buckley'],
    ['Martinwhite, Cachirula, Santa Fe Klan, NEMJ - CHINGON 2 (Video Oficial)', 'Martinwhite', 'Martinwhite, Cachirula, Santa Fe Klan, NEMJ'],
  ] as const;
  const fc = certos.map(([title, artist]) => ({ source: 'youtube', title, artist }));
  const vocC = aprenderVocabulario(fc);
  for (const [i, [title, , artista]] of certos.entries()) eq(`"${title}" fica do lado certo`, displayArtist(fc[i]!, vocC), artista);
  // Uma lista com mais de 60 letras separa-se do título.
  const ysl = { source: 'youtube', title: 'Young Stoner Life, Young Thug, iyrus, Lito The Plug, Biggs money, Yung Kayo, Lil Unky - Bvlgari', artist: 'Young Stoner Life' };
  eq('a lista comprida separa-se do título', tituloDaFaixa(ysl, aprenderVocabulario([ysl])), 'Bvlgari');
  // "Earth, Wind & Fire" é UM nome (a semente), e não "Earth" e "Wind".
  const ewf = { source: 'youtube', title: "Earth, Wind & Fire - Let's Groove (Official HD Video)", artist: 'Earth Wind & Fire' };
  const vocE = aprenderVocabulario([ewf]);
  eq('"Earth, Wind & Fire" fica inteiro', displayArtist(ewf, vocE), 'Earth, Wind & Fire');
  eq('e é um só para mostrar', artistasDaFaixa(ewf, vocE).join(' | '), 'Earth, Wind & Fire');

  // Todos os nomes para mostrar, cada um a levar à página dele.
  const todos = (title: string, artist: string, v = aprenderVocabulario([{ source: 'youtube', title, artist }])) =>
    artistasDaFaixa({ source: 'youtube', title, artist }, v).join(' | ');
  eq('o "& X" do fim de uma lista entra', todos('Nuno Ribeiro, Calema & Mariza - Maria Joana', 'Nuno Ribeiro'), 'Nuno Ribeiro | Calema | Mariza');
  eq('o resto da lista que o principal deixa', todos('Post Malone, Tyla Yaweh - Tommy Lee (Lyrics)', 'Post Malone, Tyla Yaweh', aprenderVocabulario([])), 'Post Malone | Tyla Yaweh');
  eq('o "Tyler, The Creator" inteiro, e o último do "&"', todos('Tyler, The Creator, GloRilla, Sexyy Red & Lil Wayne - Sticky (Official Audio)', 'Tyler, The Creator'), 'Tyler, The Creator | GloRilla | Sexyy Red | Lil Wayne');
  eq('ao contrário também, sem o lixo depois do parêntese', todos('JANG BALIKAN - Wizz Baker, Toton Caribo & Jacson Zeran (Lirik Lagu) Sampe kapan ko mo toki sa terus', 'Wizz Baker'), 'Wizz Baker | Toton Caribo | Jacson Zeran');
  eq('um artista só é um só', todos('Stevie Wonder - Signed, Sealed, Delivered', 'Stevie Wonder'), 'Stevie Wonder');
  // Onde se mostram: cada nome é um toque (iPhone) ou um link (PC), com vírgulas.
  const { readFileSync } = await import('node:fs');
  const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const leitor = ler('src/components/PlayerRoot.tsx');
  check('iPhone: o leitor usa todos os artistas', /const nomesDoArtista = temArtista \? artistasDaFaixa\(faixaVista\) : \[\];/.test(leitor));
  check('iPhone: cada nome um toque, com vírgulas', /\{i > 0 \? ', ' : null\}\n\s*<Text accessibilityRole="link" accessibilityLabel=\{`View \$\{n\}`\}\n\s*onPress=\{\(\) => \{ hapticSelection\(\); irParaOArtista\(n\); \}\}>\{n\}<\/Text>/.test(leitor));
  check('iPhone: o menu "Artists" saiu', !/titulo="Artists"/.test(leitor));
  check('PC: as linhas usam todos os artistas', /<ArtistasLigados nome=\{displayArtist\(track\)\} nomes=\{artistasDaFaixa\(track\)\}/.test(ler('src/desktop/ui.web.tsx')));
  check('PC: o Now Playing também', /const nomesDaFaixa = temArtista \? artistasDaFaixa\(track\) : \[\];/.test(ler('src/desktop/paginas/NowPlayingPage.web.tsx')));
  registarArtistasDoVideo('vid-lista', ['Kodak Black', 'Gunna', 'Roddy Ricch']);
  eq('os do YouTube Music ganham ao título', artistasDaFaixa({ source: 'youtube', sourceId: 'vid-lista', title: 'Kodak Black - Endless Nights', artist: 'Kodak Black' } as any, aprenderVocabulario([])).join(' | '), 'Kodak Black | Gunna | Roddy Ricch');
}

{
  console.log('\num álbum com títulos em duas línguas (1/12, "Farewell Concert" dos Folk Crusaders)');
  const voc = aprenderVocabulario([]);
  const kitsune = { source: 'youtube', sourceId: 'pezBejT0Yys', title: 'きつね (Live at Osaka Festival Hall 1968) - Kitsune (Live at Osaka Festival Hall 1968)', artist: 'The Folk Crusaders' };
  eq('o mesmo parêntese dos dois lados: o traço não é "Artista - Música"', displayArtist(kitsune, voc), 'The Folk Crusaders');
  eq('e o título fica inteiro', tituloDaFaixa(kitsune, voc), kitsune.title);
  // Guardada antes, com o japonês no campo do artista: os artistas do YouTube Music
  // do vídeo (registados ao ler o álbum) ganham ao que o título dava.
  const guardada = { ...kitsune, sourceId: 'DALeT7ctqKM', title: 'ヨルダン河 (Live at Osaka Festival Hall 1968) - Jordan\'s River (Live at Osaka Festival Hall 1968)', artist: 'ヨルダン河 (Live at Osaka Festival Hall 1968)' };
  check('sem o YouTube Music, ainda o japonês (o que estava guardado)', displayArtist(guardada, aprenderVocabulario([])) !== 'The Folk Crusaders');
  registarArtistasDoVideo('DALeT7ctqKM', ['The Folk Crusaders']);
  eq('com os artistas do vídeo, o artista certo', displayArtist(guardada, aprenderVocabulario([])), 'The Folk Crusaders');
  // Um parêntese diferente de cada lado não é um título em duas línguas.
  eq('"Artista (x) - Música (y)" continua a separar', displayArtist({ source: 'youtube', title: 'Isak (BR) - Max Win (Official Video)', artist: 'Uploads' }, voc), 'Isak (BR)');
}

{
  console.log('\nas colaborações com " and " (1/12, o B3 do PLANO-FEEDBACK)');
  // Uma biblioteca com os dois sozinhos e a colaboração deles, e bandas com " and ".
  const f = (title: string, artist: string) => ({ source: 'youtube', title, artist });
  const biblioteca = [
    f('Sakura', 'Voice'), f('Yoru', 'モモイロウサギ'), f('Futari', 'Voice and モモイロウサギ'),
    f('Copa', 'DORETDEPLATINE'), f('Mi Gente', 'J Balvin'), f('Bajo', 'DORETDEPLATINE and J Balvin'),
    f('Welcome Home', 'Coheed and Cambria'), f('Lone', 'Cambria'),
    f('West End Blues', 'Louis Armstrong'), f('Hotter Than That', 'Louis Armstrong And His Orchestra'),
    f('Little Talks', 'Of Monsters and Men'),
  ];
  const voc = aprenderVocabulario(biblioteca);
  const nomes = (n: string) => artistasDoNome(n, voc).join(' | ');
  eq('os dois lados sozinhos na biblioteca: parte-se (com japonês)', nomes('Voice and モモイロウサギ'), 'Voice | モモイロウサギ');
  eq('outra colaboração a sério', nomes('DORETDEPLATINE and J Balvin'), 'DORETDEPLATINE | J Balvin');
  eq('uma banda fica inteira, mesmo com um lado sozinho', nomes('Coheed and Cambria'), 'Coheed and Cambria');
  eq('"… And His Orchestra" fica inteira', nomes('Louis Armstrong And His Orchestra'), 'Louis Armstrong And His Orchestra');
  eq('sem nenhum lado sozinho, inteira', nomes('Of Monsters and Men'), 'Of Monsters and Men');
  const grupos = agruparPorArtista(biblioteca);
  const de = (chave: string) => grupos.find((g) => g.chave === chave)?.faixas.length ?? 0;
  eq('o Voice tem a dele e a dos dois', de('voice'), 2);
  eq('a モモイロウサギ também', de('モモイロウサギ'), 2);
  check('e a colaboração já não é um cartão', !grupos.some((g) => /and/i.test(g.nome) && /voice|doretdeplatine/i.test(g.nome)));
  check('as bandas continuam cartões', grupos.some((g) => g.nome === 'Coheed and Cambria') && grupos.some((g) => g.nome === 'Of Monsters and Men'));
  eq('na linha do artista, cada um é um link', artistasDaFaixa(biblioteca[2]!, voc).join(' | '), 'Voice | モモイロウサギ');
  // O nome que o YouTube dá a um vídeo de vários artistas.
  eq('"X and 3 more" é o X', artistaPrincipal('League of Legends and 3 more'), 'League of Legends');
  eq('e mostra-se assim', displayArtist(f('Warriors', 'League of Legends and 3 more'), aprenderVocabulario([])), 'League of Legends');
}

console.log(mau === 0 ? '\n  Todos os casos passaram.\n' : `\n  ${mau} caso(s) a falhar.\n`);
process.exit(mau === 0 ? 0 : 1);
