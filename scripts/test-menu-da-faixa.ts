/**
 * Os menus de uma faixa, iguais em todo o lado -- src/lib/menuDaFaixa.ts.
 *
 * Correr: node --experimental-strip-types scripts/test-menu-da-faixa.ts
 */
import assert from 'node:assert/strict';
import { GRUPO, menuDaFaixa, MOTIVOS, ORDEM, type ContextoDoMenu, type IdDaAcao } from '../src/lib/menuDaFaixa.ts';

let falhas = 0;
function caso(nome: string, fn: () => void): void {
  try { fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${(e as Error).message}`); }
}

const base: ContextoDoMenu = {
  plataforma: 'ios', onde: 'lista', semRede: false, tocaSemRede: false,
  guardada: false, podeDescarregar: true, download: 'nenhum', temArtista: true,
};
const menu = (over: Partial<ContextoDoMenu> = {}) => menuDaFaixa({ ...base, ...over });
const ids = (over: Partial<ContextoDoMenu> = {}) => menu(over).map((a) => a.id);
const achar = (id: IdDaAcao, over: Partial<ContextoDoMenu> = {}) => {
  const a = menu(over).find((x) => x.id === id);
  if (!a) throw new Error(`"${id}" não está no menu`);
  return a;
};

/** Todos os sítios onde há um menu de faixa, com o que cada um tem de contexto. */
const SITIOS: [string, Partial<ContextoDoMenu>][] = [
  ['listas do iPhone', {}],
  ['playlist do iPhone', { playlist: { podeEditar: true } }],
  ['leitor do iPhone', { onde: 'leitor' }],
  ['fila do iPhone', { onde: 'fila', fila: { emJam: false, mudou: false } }],
  ['PC, clique direito e "…"', { plataforma: 'pc', podeDescarregar: false }],
  ['playlist do PC', { plataforma: 'pc', podeDescarregar: false, playlist: { podeEditar: true } }],
  ['fila do PC', { plataforma: 'pc', podeDescarregar: false, onde: 'fila', fila: { emJam: false, mudou: false } }],
  ['barra do leitor do PC', { plataforma: 'pc', podeDescarregar: false, onde: 'barra' }],
  ['capa do Now Playing do PC', { plataforma: 'pc', podeDescarregar: false, onde: 'leitor' }],
  ['pesquisa do iPhone, posta por um canal', { canal: 'Santuarius Records Rap' }],
  ['pesquisa do PC, posta por um canal', { plataforma: 'pc', podeDescarregar: false, canal: 'Santuarius Records Rap' }],
];

console.log('\na mesma coisa em todo o lado');
caso('cada ação tem o mesmo nome e o mesmo ícone em todos os sítios', () => {
  const visto = new Map<string, string>();
  for (const [sitio, over] of SITIOS) {
    for (const a of menu(over)) {
      const chave = `${a.id}|${over.guardada ?? base.guardada}`;
      // As reticências não são o nome: no PC o "Add to playlist" abre um painel ao lado, com a seta (24/10).
      const nome = `${a.rotulo.replace(/…$/, '')} · ${a.icone}`;
      if (visto.has(chave)) assert.equal(nome, visto.get(chave), `${a.id} em ${sitio}`);
      else visto.set(chave, nome);
    }
  }
});
caso('e pela mesma ordem em todos os sítios', () => {
  for (const [sitio, over] of SITIOS) {
    const posicoes = ids(over).map((id) => ORDEM.indexOf(id));
    assert.deepEqual(posicoes, [...posicoes].sort((a, b) => a - b), sitio);
  }
});
caso('as ações comuns estão em todos os menus de lista, do iPhone e do PC', () => {
  const comuns: IdDaAcao[] = ['tocar-agora', 'tocar-a-seguir', 'por-na-fila', 'guardar', 'por-em-playlist', 'ver-artista', 'partilhar', 'recomendacoes'];
  for (const plataforma of ['ios', 'pc'] as const) {
    const tem = ids({ plataforma });
    for (const id of comuns) assert.ok(tem.includes(id), `${id} no ${plataforma}`);
  }
});
caso('o PC ganha o "Play next" que não tinha', () => {
  assert.ok(ids({ plataforma: 'pc' }).includes('tocar-a-seguir'));
});
caso('nada em português, e nenhum rótulo repetido num menu', () => {
  const PT = /[ãõçáéíóúâêô]|partilhar|adicionar|remover|tocar|guardar|amigo|fila\b/i;
  for (const [sitio, over] of SITIOS) {
    const rotulos = menu(over).map((a) => a.rotulo);
    for (const r of rotulos) assert.ok(!PT.test(r), `"${r}" em ${sitio}`);
    assert.equal(new Set(rotulos).size, rotulos.length, sitio);
  }
  for (const m of Object.values(MOTIVOS)) assert.ok(!PT.test(m), `motivo "${m}"`);
});

console.log('\no que não se aplica não aparece');
caso('no leitor não há "Play now", "Play next" nem "Add to queue"', () => {
  const tem = ids({ onde: 'leitor' });
  for (const id of ['tocar-agora', 'tocar-a-seguir', 'por-na-fila'] as IdDaAcao[]) assert.ok(!tem.includes(id), id);
  assert.ok(tem.includes('guardar') && tem.includes('partilhar'));
});
caso('na fila não há "Play next" nem "Add to queue" (já lá está)', () => {
  const tem = ids({ onde: 'fila', fila: { emJam: false, mudou: false } });
  assert.ok(tem.includes('tocar-agora'));
  assert.ok(!tem.includes('tocar-a-seguir') && !tem.includes('por-na-fila'));
  assert.equal(tem[tem.length - 1], 'tirar-da-fila');
});
caso('o download só onde se pode descarregar: no iPhone nas do YouTube, no PC com a casca em Tauri (25/11)', () => {
  // No PC quem diz `podeDescarregar` é a casca (lib/descarregarFaixa.web.ts): sem ela, não há.
  assert.ok(!ids({ plataforma: 'pc', podeDescarregar: false }).includes('descarregar'));
  assert.ok(ids({ plataforma: 'pc', podeDescarregar: true }).includes('descarregar'));
  assert.ok(!ids({ plataforma: 'pc', podeDescarregar: true, onde: 'leitor' }).includes('descarregar'), 'no menu curto do leitor não');
  assert.ok(ids({ podeDescarregar: true }).includes('descarregar'));
  assert.ok(!ids({ podeDescarregar: false }).includes('descarregar'));
  // Sem rede, o Play de uma que não está no PC diz porquê como no iPhone.
  assert.equal(achar('tocar-agora', { plataforma: 'pc', podeDescarregar: true, semRede: true, tocaSemRede: false }).indisponivel, 'Not downloaded · needs internet');
});
caso('tirar da playlist só dentro de uma playlist, e no fim', () => {
  assert.ok(!ids().includes('tirar-da-playlist'));
  const tem = ids({ playlist: { podeEditar: true } });
  assert.equal(tem[tem.length - 1], 'tirar-da-playlist');
  assert.equal(achar('tirar-da-playlist', { playlist: { podeEditar: true } }).destrutiva, true);
});

console.log('\no que não se pode fazer agora fica à vista, a dizer porquê');
caso('sem rede o menu tem as mesmas ações', () => {
  for (const [sitio, over] of SITIOS) {
    assert.deepEqual(ids({ ...over, semRede: true }), ids(over), sitio);
  }
});
caso('sem rede, o que precisa dela diz "Needs internet"', () => {
  for (const id of ['guardar', 'por-em-playlist', 'partilhar', 'recomendacoes', 'descarregar'] as IdDaAcao[]) {
    assert.equal(achar(id, { semRede: true }).indisponivel, MOTIVOS.semRede, id);
  }
});
caso('sem rede toca-se o que está descarregado, e o resto diz porquê', () => {
  assert.equal(achar('tocar-agora', { semRede: true, tocaSemRede: true }).indisponivel, null);
  assert.equal(achar('tocar-a-seguir', { semRede: true, tocaSemRede: false }).indisponivel, MOTIVOS.naoDescarregada);
  assert.equal(achar('por-na-fila', { plataforma: 'pc', podeDescarregar: false, semRede: true }).indisponivel, MOTIVOS.semRede);
});
caso('sem rede o artista e tirar um download continuam a funcionar', () => {
  assert.equal(achar('ver-artista', { semRede: true }).indisponivel, null);
  assert.equal(achar('descarregar', { semRede: true, download: 'descarregada' }).indisponivel, null);
  assert.equal(achar('descarregar', { semRede: true, download: 'a-descarregar' }).indisponivel, null);
});
caso('sem rede, "Download" de uma faixa que já está em disco só a guarda', () => {
  // Tocou antes e ficou em cache: guardá-la não precisa de rede nenhuma.
  assert.equal(achar('descarregar', { semRede: true, tocaSemRede: true }).indisponivel, null);
  assert.equal(achar('descarregar', { semRede: true, tocaSemRede: true }).rotulo, 'Download');
});
caso('dentro de um Jam, tirar da fila fica à vista e diz porquê', () => {
  const a = achar('tirar-da-fila', { onde: 'fila', fila: { emJam: true, mudou: false } });
  assert.equal(a.indisponivel, MOTIVOS.filaDoJam);
});
caso('uma fila que mudou por baixo do menu não deixa tirar a errada', () => {
  assert.equal(achar('tirar-da-fila', { onde: 'fila', fila: { emJam: false, mudou: true } }).indisponivel, MOTIVOS.filaMudou);
  assert.equal(achar('tirar-da-fila', { onde: 'fila', fila: { emJam: false, mudou: false } }).indisponivel, null);
});
caso('numa playlist que não é tua, tirar diz que só o dono pode', () => {
  assert.equal(achar('tirar-da-playlist', { playlist: { podeEditar: false } }).indisponivel, MOTIVOS.soODono);
});
caso('sem artista conhecido o "View artist" diz porquê', () => {
  assert.equal(achar('ver-artista', { temArtista: false }).indisponivel, MOTIVOS.semArtista);
});

console.log('\no guardar diz o que vai fazer');
caso('guardada diz "Remove from Liked Songs", por guardar diz "Add to Liked Songs"', () => {
  assert.equal(achar('guardar', { guardada: true }).rotulo, 'Remove from Liked Songs');
  assert.equal(achar('guardar', { guardada: false }).rotulo, 'Add to Liked Songs');
});
caso('enquanto não se sabe, não se adivinha', () => {
  const a = achar('guardar', { guardada: null });
  assert.equal(a.indisponivel, MOTIVOS.aVerificar);
});
caso('o download diz o que vai fazer', () => {
  assert.equal(achar('descarregar', { download: 'nenhum' }).rotulo, 'Download');
  assert.equal(achar('descarregar', { download: 'descarregada' }).rotulo, 'Remove download');
  assert.equal(achar('descarregar', { download: 'a-descarregar' }).rotulo, 'Cancel download');
});
caso('uma faixa que só TOCOU não diz "Remove download"', () => {
  // Estar em disco (tocaSemRede) não é ter sido descarregada: era o defeito.
  assert.equal(achar('descarregar', { tocaSemRede: true, download: 'nenhum' }).rotulo, 'Download');
});

// --- "Not interested" (7/10): só no que a app sugeriu, e também no leitor ---
caso('Not interested aparece nas sugestões, em todos os sítios', () => {
  for (const onde of ['lista', 'leitor', 'fila'] as const) {
    const fila = onde === 'fila' ? { emJam: false, mudou: false } : null;
    assert.ok(ids({ onde, fila, sugestao: true }).includes('nao-interessa'), `${onde}: com sugestão`);
    assert.ok(!ids({ onde, fila }).includes('nao-interessa'), `${onde}: sem sugestão não aparece`);
  }
  const a = achar('nao-interessa', { sugestao: true });
  assert.equal(a.rotulo, 'Not interested');
  assert.equal(a.indisponivel, null);
  assert.equal(achar('nao-interessa', { sugestao: true, semRede: true }).indisponivel, MOTIVOS.semRede, 'sem rede diz porquê');
});
caso('Not interested vem antes do Recommendations…, nas listas', () => {
  const l = ids({ sugestao: true });
  assert.ok(l.indexOf('nao-interessa') < l.indexOf('recomendacoes'));
});
caso('No leitor, uma sugestão continua com o menu curto mais o Not interested', () => {
  // O "Start and end…" (1/12) também está no curto: é ouvir e marcar.
  assert.deepEqual(ids({ onde: 'leitor', sugestao: true }), ['guardar', 'por-em-playlist', 'sobre', 'inicio-e-fim', 'partilhar', 'nao-interessa']);
});

caso('About this song (26/11): nas reticências do iPhone, no leitor e nas listas; nem na fila nem no PC', () => {
  assert.ok(ids({ onde: 'leitor' }).includes('sobre'));
  assert.ok(ids({ onde: 'lista' }).includes('sobre'));
  assert.ok(!ids({ onde: 'fila', fila: { emJam: false, mudou: false } } as any).includes('sobre'));
  assert.ok(!ids({ plataforma: 'pc', onde: 'lista' } as any).includes('sobre'), 'o PC tem a aba About');
  const sobre = achar('sobre', { onde: 'leitor', semRede: true });
  assert.equal(sobre.rotulo, 'About this song');
  assert.equal(sobre.indisponivel, null, 'sem rede abre na mesma: é tudo do aparelho');
});

caso('Na barra do leitor do PC (24/10): Open Now Playing primeiro, sem tocar nem pôr na fila (já está a tocar)', () => {
  const pc = { plataforma: 'pc' as const, podeDescarregar: false };
  assert.deepEqual(ids({ ...pc, onde: 'barra' }), ['abrir-leitor', 'radio', 'guardar', 'por-em-playlist', 'ver-artista', 'inicio-e-fim', 'partilhar', 'recomendacoes']);
  assert.equal(achar('abrir-leitor', { ...pc, onde: 'barra', semRede: true }).indisponivel, null, 'abrir o leitor não precisa de rede');
  assert.equal(achar('abrir-leitor', { ...pc, onde: 'barra' }).rotulo, 'Open Now Playing');
});
// --- "Start Radio" (15/11): o Radio desta música, nas listas, na fila e na barra do PC ---
caso('Start Radio em todos os menus menos o curto do leitor, logo a seguir ao Add to queue', () => {
  for (const [sitio, over] of SITIOS) {
    const tem = ids(over).includes('radio');
    assert.equal(tem, over.onde !== 'leitor', sitio);
  }
  const l = ids();
  assert.equal(l.indexOf('radio'), l.indexOf('por-na-fila') + 1);
  const a = achar('radio');
  assert.equal(a.rotulo, 'Start Radio');
  assert.equal(a.icone, 'radio-outline');
  assert.equal(a.indisponivel, null);
});
caso('Start Radio sem rede e numa Jam fica à vista e diz porquê', () => {
  assert.equal(achar('radio', { semRede: true }).indisponivel, MOTIVOS.semRede);
  assert.equal(achar('radio', { emJam: true }).indisponivel, MOTIVOS.radioNaJam);
  assert.equal(achar('radio', { plataforma: 'pc', podeDescarregar: false, onde: 'fila', fila: { emJam: true, mudou: false }, emJam: true }).indisponivel, MOTIVOS.radioNaJam);
});
caso('Start Radio no grupo de tocar do menu compacto do iPhone', () => {
  assert.equal(GRUPO.radio, GRUPO['por-na-fila']);
});

caso('O Open Now Playing só existe na barra', () => {
  for (const [sitio, over] of SITIOS) {
    if (over.onde === 'barra') continue;
    assert.ok(!ids(over).includes('abrir-leitor'), sitio);
  }
});

console.log('\na tua música do momento, no perfil (24/11)');
caso('o "Remove from profile" só aparece na tua música do momento, nas duas plataformas', () => {
  for (const plataforma of ['ios', 'pc'] as const) {
    assert.ok(!ids({ plataforma }).includes('tirar-do-perfil'), `${plataforma}: numa lista qualquer não há`);
    const tirar = achar('tirar-do-perfil', { plataforma, momentoDoPerfil: true });
    assert.equal(tirar.rotulo, 'Remove from profile');
    assert.equal(tirar.destrutiva, true);
  }
});
caso('fora de uma lista (leitor, fila) nunca aparece', () => {
  assert.ok(!ids({ onde: 'leitor', momentoDoPerfil: true }).includes('tirar-do-perfil'));
  assert.ok(!ids({ onde: 'fila', fila: { emJam: false, mudou: false }, momentoDoPerfil: true }).includes('tirar-do-perfil'));
});
caso('sem rede fica à vista, apagado, a dizer porquê', () => {
  assert.ok(achar('tirar-do-perfil', { momentoDoPerfil: true, semRede: true }).indisponivel);
});
caso('é o resto do menu de sempre, mais uma linha (não a folha antiga)', () => {
  assert.deepEqual(ids({ momentoDoPerfil: true }).filter((id) => id !== 'tirar-do-perfil'), ids());
  assert.equal(GRUPO['tirar-do-perfil'], GRUPO['tirar-da-playlist']);
});

console.log('\no canal que pôs a música (1/12, o B2)');
caso('"Go to channel" só quando quem a pôs não é o artista', () => {
  assert.ok(!ids().includes('ver-canal'));
  assert.ok(!ids({ canal: null }).includes('ver-canal'));
  for (const plataforma of ['ios', 'pc'] as const) {
    const tem = ids({ plataforma, canal: 'Santuarius Records Rap' });
    assert.equal(tem[tem.indexOf('ver-artista') + 1], 'ver-canal', `logo a seguir ao "View artist" (${plataforma})`);
  }
  assert.equal(achar('ver-canal', { canal: 'X' }).rotulo, 'Go to channel');
  assert.equal(GRUPO['ver-canal'], GRUPO['ver-artista']);
});
caso('não no leitor (não tem o "View artist" também), e sem rede apagado', () => {
  assert.ok(!ids({ onde: 'leitor', canal: 'X' }).includes('ver-canal'));
  assert.equal(achar('ver-canal', { canal: 'X', semRede: true }).indisponivel, MOTIVOS.semRede);
});

if (falhas) {
  console.error(`\n  ${falhas} caso(s) falharam.\n`);
  process.exit(1);
}
console.log('\n  Todos os casos passaram.\n');
