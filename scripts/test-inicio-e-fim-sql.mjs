/**
 * supabase/inicio-e-fim.sql numa base a sério (PGlite), com a RLS ligada.
 *
 * O que se prende: as versões antigas continuam a gravar o EQ e a velocidade
 * com os cinco argumentos de sempre; o corte grava-se numa linha à parte
 * (`source = 'corte'`), com a mesma regra de "o mais recente ganha"; a
 * reposição (início 0, sem fim) é aceite; e as linhas que não fazem sentido
 * (um corte com velocidade, um fim antes do início, uma linha vazia) não entram.
 *
 * Correr: node scripts/test-inicio-e-fim-sql.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const ler = (n) => fs.readFileSync(new URL(`../supabase/${n}`, import.meta.url), 'utf8');
const db = new PGlite();
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const como = (n) => db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${n ? uid(n) : ''}',false);`);
const admin = () => db.exec('reset role;');
const q = (sql, args = []) => db.query(sql, args);

let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log(`  ok - ${nome}`); }
  catch (e) { falhas++; console.error(`  FALHOU - ${nome}\n    ${e.message}`); }
}

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to authenticated, anon;
`);
for (const f of ['schema.sql', 'listening-stats.sql', 'funcoes-existentes.sql', 'social-setup.sql', 'group-chats.sql',
  'track-adjustments.sql', 'eq-padrao-sincronizado.sql']) {
  await db.exec(ler(f).replace('create extension if not exists "pgcrypto";', ''));
}
await db.exec('grant all on all tables in schema public to authenticated;');
await db.exec(ler('escritas-atomicas.sql'));
// Duas vezes: tem de se poder voltar a correr.
await db.exec(ler('inicio-e-fim.sql'));
await db.exec(ler('inicio-e-fim.sql'));
await q(`insert into auth.users (id, email, raw_user_meta_data) values ($1,'um@x.test','{}'),($2,'dois@x.test','{}')`, [uid(1), uid(2)]);
await q(`insert into public.profiles (id) values ($1),($2) on conflict do nothing`, [uid(1), uid(2)]);

const linha = async (n, source, sourceId) => {
  await admin();
  return (await q(`select rate, gains, start_ms, end_ms from public.user_track_adjustments
    where user_id=$1 and source=$2 and source_id=$3`, [uid(n), source, sourceId])).rows[0];
};
const corte = (inicio, fim, em) => q(
  `select public.guardar_ajuste_da_faixa(p_source => 'corte', p_source_id => 'youtube:abc', p_rate => null,
     p_gains => null, p_seen_at => $3, p_start_ms => $1, p_end_ms => $2)`, [inicio, fim, em]);

console.log('\na função de sempre');
await caso('fica uma só, a de sete argumentos (com duas, o PostgREST não escolhia)', async () => {
  await admin();
  const { rows } = await q(`select pronargs from pg_proc where proname = 'guardar_ajuste_da_faixa' and pronamespace = 'public'::regnamespace`);
  assert.deepEqual(rows.map((r) => r.pronargs), [7]);
});
await caso('as versões antigas gravam o EQ e a velocidade com os cinco argumentos', async () => {
  await como(1);
  await q(`select public.guardar_ajuste_da_faixa(p_source => 'youtube', p_source_id => 'abc', p_rate => 1.25,
    p_gains => null, p_seen_at => '2026-12-01T10:00:00Z')`);
  const l = await linha(1, 'youtube', 'abc');
  assert.equal(l.rate, 1.25);
  assert.equal(l.start_ms, null);
});

console.log('\no corte');
await caso('grava o início e o fim numa linha à parte da do EQ', async () => {
  await como(1); await corte(30_000, 180_000, '2026-12-01T11:00:00Z');
  const l = await linha(1, 'corte', 'youtube:abc');
  assert.deepEqual([l.start_ms, l.end_ms, l.rate, l.gains], [30_000, 180_000, null, null]);
  assert.equal((await linha(1, 'youtube', 'abc')).rate, 1.25);
});
await caso('uma edição mais recente substitui; um envio atrasado não volta atrás', async () => {
  await como(1); await corte(45_000, null, '2026-12-01T12:00:00Z');
  await como(1); await corte(10_000, 90_000, '2026-12-01T11:30:00Z');
  const l = await linha(1, 'corte', 'youtube:abc');
  assert.deepEqual([l.start_ms, l.end_ms], [45_000, null]);
});
await caso('repor (início 0, sem fim) é aceite: tem de chegar ao outro aparelho', async () => {
  await como(1); await corte(0, null, '2026-12-01T13:00:00Z');
  const l = await linha(1, 'corte', 'youtube:abc');
  assert.deepEqual([l.start_ms, l.end_ms], [0, null]);
});
await caso('cada conta escreve e lê só as suas linhas', async () => {
  await como(2); await corte(20_000, null, '2026-12-01T09:00:00Z');
  assert.equal((await linha(2, 'corte', 'youtube:abc')).start_ms, 20_000);
  assert.equal((await linha(1, 'corte', 'youtube:abc')).start_ms, 0);
  await como(2);
  const { rows } = await q(`select count(*)::int as n from public.user_track_adjustments where user_id = $1`, [uid(1)]);
  assert.equal(rows[0].n, 0);
});

console.log('\no que não entra');
await caso('um corte sem dizer de que faixa é', async () => {
  await como(1);
  await assert.rejects(q(`select public.guardar_ajuste_da_faixa('corte', 'abc', null, null, now(), 30000, null)`), /corte_da_faixa/);
});
await caso('um corte com velocidade ou EQ', async () => {
  await como(1);
  await assert.rejects(q(`select public.guardar_ajuste_da_faixa('corte', 'youtube:xyz', 1.5, null, now(), 30000, null)`), /corte_da_faixa/);
});
await caso('um fim antes do início', async () => {
  await como(1);
  await assert.rejects(q(`select public.guardar_ajuste_da_faixa('corte', 'youtube:xyz', null, null, now(), 60000, 30000)`), /fim_depois_do_inicio/);
});
await caso('uma linha sem nada', async () => {
  await como(1);
  await assert.rejects(q(`select public.guardar_ajuste_da_faixa('corte', 'youtube:xyz', null, null, now(), null, null)`), /tem_alguma_coisa/);
});
await caso('uma fonte que não existe', async () => {
  await como(1);
  await assert.rejects(q(`select public.guardar_ajuste_da_faixa('outra', 'abc', 1.1, null, now())`), /source_check/);
});

if (falhas) { console.error(`\n  ${falhas} caso(s) a falhar.\n`); process.exit(1); }
console.log('\n  Início e fim: as versões antigas, o corte à parte e as linhas recusadas passaram.\n');
