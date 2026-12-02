-- ===========================================================================
-- O início e o fim de cada música, escolhidos à mão (1/12/2026)
-- ===========================================================================
--
-- Correr UMA vez no SQL Editor do Supabase. É seguro correr outra vez.
--
-- O pedido: uma música com uma intro longa começa sempre aos 0:30, e uma com
-- um fim comprido acaba onde a pessoa escolheu. Guardado na conta, para valer
-- no iPhone e no PC.
--
-- Vive na `user_track_adjustments`, que já é a memória do que cada música tem
-- de diferente (a velocidade e o EQ), e não numa tabela nova: a sincronização,
-- o canal do Realtime, a fila offline e o "o que mudou?" já lá estão, e uma
-- tabela nova era mais uma leitura ao arrancar e mais uma recuperação de meia
-- em meia hora. Medido a 1/12: 933 linhas em 178 contas, 328 kB.
--
-- O corte é uma linha À PARTE da do EQ, com `source = 'corte'` e o `source_id`
-- a dizer de que faixa é (`youtube:<id>`). À parte porque o EQ de cada música
-- é de cada plataforma (6.0.2, as linhas do PC levam `pc~`), e a intro de uma
-- música é a mesma nos dois: uma linha só, sem prefixo, que os dois leem.
--
-- As versões antigas da app ignoram estas linhas: no PC o `source_id` sem
-- `pc~` é "da outra plataforma", e no iPhone é uma faixa `corte:youtube:<id>`
-- que não existe, sem velocidade nem EQ (a app deita-a fora ao ler do disco).
--
-- ===========================================================================

begin;

-- Em milissegundos, como o resto das posições da app. NULL: não mexeste.
-- Repor (sem corte) viaja como `start_ms = 0`, para chegar ao outro aparelho;
-- é a mesma razão pela qual repor a velocidade viaja como 1x.
alter table public.user_track_adjustments
  add column if not exists start_ms integer check (start_ms is null or start_ms >= 0);
alter table public.user_track_adjustments
  add column if not exists end_ms integer check (end_ms is null or end_ms > 0);

-- O `source` passa a aceitar 'corte'. O nome do check é o que o Postgres dá a
-- um check de coluna, o mesmo que o `eq-padrao-sincronizado.sql` já trocou.
alter table public.user_track_adjustments
  drop constraint if exists user_track_adjustments_source_check;
alter table public.user_track_adjustments
  add constraint user_track_adjustments_source_check
  check (source in ('youtube', 'spotify', 'padrao', 'corte'));

-- Uma linha do corte diz sempre de que faixa é, e só leva o corte.
alter table public.user_track_adjustments
  drop constraint if exists user_track_adjustments_corte_da_faixa;
alter table public.user_track_adjustments
  add constraint user_track_adjustments_corte_da_faixa
  check (
    source <> 'corte'
    or (source_id ~ '^(youtube|spotify):.+' and rate is null and gains is null)
  );

-- O fim depois do início.
alter table public.user_track_adjustments
  drop constraint if exists user_track_adjustments_fim_depois_do_inicio;
alter table public.user_track_adjustments
  add constraint user_track_adjustments_fim_depois_do_inicio
  check (end_ms is null or end_ms > coalesce(start_ms, 0));

-- Uma linha sem nada continua a não poder existir; o corte também conta.
alter table public.user_track_adjustments
  drop constraint if exists user_track_adjustments_tem_alguma_coisa;
alter table public.user_track_adjustments
  add constraint user_track_adjustments_tem_alguma_coisa
  check (rate is not null or gains is not null or start_ms is not null or end_ms is not null);

-- A escrita de um ajuste ganha os dois campos, com valor por omissão: as
-- versões antigas continuam a chamá-la com cinco argumentos e caem aqui (o
-- PostgREST escolhe a função pelos nomes). Por isso a de cinco sai: com as
-- duas, uma chamada de cinco servia às duas e o PostgREST recusava escolher.
drop function if exists public.guardar_ajuste_da_faixa(text, text, real, real[], timestamptz);

create or replace function public.guardar_ajuste_da_faixa(
  p_source text, p_source_id text, p_rate real, p_gains real[], p_seen_at timestamptz,
  p_start_ms integer default null, p_end_ms integer default null
)
returns void
language sql
security invoker
set search_path = public
as $$
  insert into public.user_track_adjustments (user_id, source, source_id, rate, gains, start_ms, end_ms, seen_at)
  values (auth.uid(), p_source, p_source_id, p_rate, p_gains, p_start_ms, p_end_ms, p_seen_at)
  on conflict (user_id, source, source_id) do update
    set rate = excluded.rate, gains = excluded.gains,
        start_ms = excluded.start_ms, end_ms = excluded.end_ms,
        seen_at = excluded.seen_at
    where public.user_track_adjustments.seen_at < excluded.seen_at;
$$;

grant execute on function public.guardar_ajuste_da_faixa(text, text, real, real[], timestamptz, integer, integer) to authenticated;

commit;

-- O PostgREST guarda as funções em cache: sem isto, a de cinco argumentos
-- continuava a ser a que ele conhece até ao próximo arranque.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Confirmar que ficou: deve devolver 2 e 1.
-- ---------------------------------------------------------------------------
select 'colunas start_ms e end_ms' as o_que, count(*)::text as resultado
  from information_schema.columns
  where table_schema = 'public' and table_name = 'user_track_adjustments'
    and column_name in ('start_ms', 'end_ms')
union all
select 'guardar_ajuste_da_faixa com 7 argumentos', count(*)::text
  from pg_proc
  where proname = 'guardar_ajuste_da_faixa' and pronamespace = 'public'::regnamespace and pronargs = 7;
