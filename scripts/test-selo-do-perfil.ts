/**
 * O selo "OG" no perfil (30/11) -- src/lib/seloDoPerfil.ts e supabase/selos-do-perfil.sql.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SELO_DA_COROA, seloDoPerfil } from '../src/lib/seloDoPerfil.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

console.log('\no selo que se mostra');
caso('o OG mostra-se; sem selo, ou um valor estranho, nada', () => {
  assert.equal(seloDoPerfil({ selo: 'OG' }), 'OG');
  assert.equal(seloDoPerfil({ selo: ' OG ' }), 'OG');
  assert.equal(seloDoPerfil({ selo: null }), null);
  assert.equal(seloDoPerfil({}), null, 'sem a migração o servidor não o manda');
  assert.equal(seloDoPerfil(null), null);
  assert.equal(seloDoPerfil({ selo: 'og' }), null, 'só maiúsculas');
  assert.equal(seloDoPerfil({ selo: 'LEGENDARY' }), null, 'curto: é uma etiqueta');
  assert.equal(seloDoPerfil({ selo: '<b>' }), null);
});

caso('a coroa da conta do João (1/12): um selo como os outros, que o servidor aceita', () => {
  assert.equal(SELO_DA_COROA, 'CROWN');
  assert.equal(seloDoPerfil({ selo: SELO_DA_COROA }), 'CROWN');
  assert.match(SELO_DA_COROA, /^[A-Z0-9]{1,6}$/, 'a regra do selos-do-perfil.sql');
});
caso('a coroa desenha-se na mesma moeda de prata, gravada, no lugar das letras (a A, "moeda de prata")', () => {
  const selo = ler('src/components/SeloDoPerfil.tsx');
  assert.match(selo, /const coroa = selo === SELO_DA_COROA;/);
  assert.match(selo, /\{coroa\n\s*\/\/[^\n]*\n\s*\? <MaterialCommunityIcons name="crown" [^\n]*color=\{estilos\.texto\.color\} style=\{estilos\.gravado\} \/>\n\s*: <Text style=\{\[estilos\.texto,/);
  assert.match(selo, /accessibilityLabel=\{coroa \? 'Crown' : selo\}/);
  assert.match(ler('src/i18n/fr.ts'), /"Crown": "Couronne",/);
  // Prata, como o OG: nada de ouro (a B ficou de fora).
  assert.doesNotMatch(selo, /ouro|gold|#d4a/i);
});

console.log('\nquem o dá');
caso('só o João, no SQL Editor: RLS sem políticas e nada para a app', () => {
  const sql = ler('supabase/selos-do-perfil.sql');
  assert.match(sql, /alter table public\.selos_do_perfil enable row level security;/);
  assert.match(sql, /revoke all on public\.selos_do_perfil from anon, authenticated;/);
  assert.doesNotMatch(sql, /^\s*create policy/m, 'nenhuma política: ninguém se dá o selo pela app');
  assert.match(sql, /check \(selo ~ '\^\[A-Z0-9\]\{1,6\}\$'\)/, 'a mesma regra do lado do servidor');
});
caso('vem no pedido que o perfil já faz (sem pedidos novos)', () => {
  const sql = ler('supabase/selos-do-perfil.sql');
  assert.match(sql, /create or replace function public\.get_social_profile\(target_user_id uuid\)/);
  assert.match(sql, /'selo',\(select s\.selo from public\.selos_do_perfil s where s\.user_id=target_user_id\)\);/);
  // O resto da função é o do perfil-limitado.sql: nada do que já se mostrava se perde.
  const limitado = ler('supabase/perfil-limitado.sql');
  const corpo = (t: string) => t.slice(t.indexOf("return jsonb_build_object('profile'"), t.indexOf("'statsPublic'"));
  assert.equal(corpo(sql), corpo(limitado));
  assert.match(ler('src/lib/migracoes.ts'), /\{ ficheiro: 'selos-do-perfil\.sql', marca: 'tab:selos_do_perfil'/);
});

console.log('\nonde se vê');
caso('na foto, como uma moeda no canto (o sítio escolhido a 30/11), no iPhone e no PC', () => {
  const iphone = ler('src/components/ProfileHero.tsx');
  assert.match(iphone, /<FriendAvatar [^\n]*size=\{AVATAR\}\/>\n\s*\{\/\*[^\n]*\*\/\}\n\s*\{seloDoPerfil\(profile\)\?<View style=\{\{position:'absolute',right:-4,bottom:-4\}\}>\n\s*<SeloDoPerfil selo=\{seloDoPerfil\(profile\)!\} forma="moeda" tamanho=\{11\}\/>/);
  const pc = ler('src/components/ProfileHeroPc.web.tsx');
  assert.match(pc, /\{selo \? <View style=\{estilos\.seloNaFoto\}><SeloDoPerfil selo=\{selo\} forma="moeda" tamanho=\{13\} \/><\/View> : null\}/);
  // O anel tem overflow hidden: a moeda fica numa caixa à volta dele, não dentro.
  assert.match(pc, /<View style=\{estilos\.caraComSelo\}>\n\s*<View style=\{estilos\.anel\}>/);
  // O nome volta à largura toda: o selo já não está ao lado dele.
  assert.match(pc, /const tamanho = tamanhoDoNome\(nome, largura\);/);
  assert.doesNotMatch(iphone, /<SeloDoPerfil selo=\{seloDoPerfil\(profile\)!\}\/>/);
});
caso('metal escovado, com o O e o G juntos (a escolha do João, 30/11)', () => {
  const selo = ler('src/components/SeloDoPerfil.tsx');
  assert.match(selo, /<LinearGradient colors=\{CORES_DO_SELO\}/, 'o metal');
  assert.match(selo, /letterSpacing: tamanho \* 0\.01/, '"O e G estão muito separados": quase sem espaço entre letras');
  assert.match(selo, /color: '#17181d'/, 'gravado a escuro');
  assert.match(selo, /moeda \? \{ width: altura \} : \{ paddingHorizontal/, 'redonda na foto');
  assert.match(selo, /moeda && \{ backgroundColor: ARO_DA_MOEDA \}/, 'com um aro escuro a separá-la da foto');
});

if (falhas) { console.error(`\n  ${falhas} caso(s) falharam.\n`); process.exit(1); }
console.log('\n  Todos os casos passaram.\n');
