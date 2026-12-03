-- ============================================================
-- Duotone — os artistas de cada vídeo, para todos (3/12/2026)
-- Correr UMA VEZ no SQL Editor do Supabase. Pode correr-se outra vez.
--
-- PORQUÊ: o canal que publica um vídeo muitas vezes não é o artista (letras,
-- editoras, uploads), e era ele que aparecia nas estatísticas, no Your 2026 e na
-- grelha dos Artists. O YouTube Music sabe quem é o artista de cada vídeo (os
-- "runs" da linha do artista que levam a uma página de ARTISTA, não de canal).
-- Cada aparelho pergunta-o devagar (no máximo 120 vídeos por dia, um a cada 15 s,
-- só com a app aberta) e guarda aqui a resposta: um vídeo resolve-se UMA vez
-- para toda a gente. Lista vazia = o YouTube Music não lhe dá artista nenhum
-- (é de um canal de uploads), o que também é uma resposta.
--
-- Como o track_catalog: ler é para todos, escrever é só acrescentar (a primeira
-- resposta fica; sem update nem delete).
-- ============================================================

create table if not exists public.artistas_dos_videos (
  video_id    text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  artistas    text[] not null check (
    cardinality(artistas) <= 6 and coalesce(length(array_to_string(artistas, '|')), 0) <= 300
  ),
  resolvido_em timestamptz not null default now()
);

alter table public.artistas_dos_videos enable row level security;

drop policy if exists "artistas_dos_videos: toda a gente lê" on public.artistas_dos_videos;
create policy "artistas_dos_videos: toda a gente lê"
  on public.artistas_dos_videos for select
  to authenticated
  using (true);

drop policy if exists "artistas_dos_videos: só acrescentar" on public.artistas_dos_videos;
create policy "artistas_dos_videos: só acrescentar"
  on public.artistas_dos_videos for insert
  to authenticated
  with check (true);

revoke update, delete on public.artistas_dos_videos from authenticated;
revoke all on public.artistas_dos_videos from anon;
