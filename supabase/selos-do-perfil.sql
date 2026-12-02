-- ============================================================
-- Duotone — o selo "OG" no perfil (30/11/2026)
-- Correr UMA VEZ no SQL Editor do Supabase, depois do perfil-limitado.sql.
-- Pode correr-se outra vez.
--
-- PORQUÊ: o João quer uma etiqueta "OG" no perfil dos amigos que escolher,
-- vista por toda a gente que abra esse perfil (iPhone e PC), e também por eles.
--
-- QUEM A DÁ: só o João, aqui no SQL Editor. A tabela tem RLS ligado e NENHUMA
-- política: pela app ninguém a lê nem a escreve (ninguém se dá o selo a si
-- próprio). Lê-se só pelo get_social_profile (security definer), no pedido
-- que o perfil já faz: zero pedidos novos.
-- ============================================================

begin;

create table if not exists public.selos_do_perfil (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  -- Curto e em maiúsculas: é uma etiqueta, não uma frase ("OG", e talvez outras).
  selo      text not null check (selo ~ '^[A-Z0-9]{1,6}$'),
  criado_em timestamptz not null default now()
);
alter table public.selos_do_perfil enable row level security;
revoke all on public.selos_do_perfil from anon, authenticated;

-- O perfil de sempre (perfil-limitado.sql, igual), mais o `selo`.
create or replace function public.get_social_profile(target_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare perfil jsonb; permitido boolean := public.social_can_view(target_user_id);
begin
  if auth.uid() is null then raise exception 'Sessão necessária' using errcode='42501'; end if;
  select to_jsonb(p) into perfil from public.get_public_profiles(array[target_user_id]) p;
  if perfil is null then raise exception 'Perfil não encontrado' using errcode='P0002'; end if;
  return jsonb_build_object('profile',perfil,'canView',permitido,
    'appearance',case when permitido then (select to_jsonb(a)-'pinned_playlist_ids'-'moment_track_id' from public.profile_appearance a where a.user_id=target_user_id) end,
    'stats',case when permitido then (
      select jsonb_build_object('totalPlays',coalesce(sum(play_count),0),'uniqueTracks',count(*),
        'topArtist',(select jsonb_build_object('name',artist,'plays',sum(play_count))
          from public.user_play_counts where user_id=target_user_id and artist is not null
          group by artist order by sum(play_count) desc,artist limit 1))
      from public.user_play_counts where user_id=target_user_id) end,
    'friendCount',case when permitido then (select count(*) from public.friendships
      where status='accepted' and target_user_id in (user_id_1,user_id_2)) end,
    'limited',case when not permitido then (
      select case when pr.estatisticas_publicas then jsonb_build_object(
        'memberSince',pr.created_at::date,
        'totalPlays',coalesce((select sum(c.play_count) from public.user_play_counts c where c.user_id=pr.id),0),
        'uniqueTracks',(select count(*) from public.user_play_counts c where c.user_id=pr.id),
        'lastPlayedOn',(select max(c.last_played)::date from public.user_play_counts c where c.user_id=pr.id)) end
      from public.profiles pr where pr.id=target_user_id) end,
    'statsPublic',case when target_user_id=auth.uid() then (
      select estatisticas_publicas from public.profiles where id=target_user_id) end,
    -- O selo (30/11): a toda a gente, amiga ou não.
    'selo',(select s.selo from public.selos_do_perfil s where s.user_id=target_user_id));
end; $$;
revoke all on function public.get_social_profile(uuid) from public;
grant execute on function public.get_social_profile(uuid) to authenticated;

-- Quem tem o OG: os @ que o João escolheu (sem o "@", em minúsculas).
insert into public.selos_do_perfil (user_id, selo)
select id, 'OG' from public.profiles
where lower(username) in (
  'trocar-pelos-usernames'
)
on conflict (user_id) do update set selo = excluded.selo;

commit;

-- ---------------------------------------------------------------------------
-- Como confirmar que pegou
--
--   select p.username, s.selo from public.selos_do_perfil s join public.profiles p on p.id = s.user_id;
--
-- Dar o selo a mais alguém, depois:
--   insert into public.selos_do_perfil (user_id, selo)
--   select id, 'OG' from public.profiles where lower(username) = 'fulano'
--   on conflict (user_id) do update set selo = excluded.selo;
-- Tirar:
--   delete from public.selos_do_perfil where user_id = (select id from public.profiles where lower(username) = 'fulano');
-- ---------------------------------------------------------------------------
