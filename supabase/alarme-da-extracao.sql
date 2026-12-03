-- ===========================================================================
-- O alarme da extração (3/12, plano da resiliência ao YouTube)
--
-- Quando o YouTube fecha a porta ao cliente que a app usa, cada faixa cai no
-- embed (ou falha várias seguidas), e até hoje isso só se sabia pelos amigos.
-- Isto conta de hora a hora, dentro da base de dados, os eventos que a app já
-- manda (`caiu_no_embed`, `extracao_bloqueada`, `app_aberta`, ver
-- `src/lib/eventos.ts`) e, quando saltam, manda um aviso ao telemóvel por um
-- webhook (Discord ou ntfy). A correção, na maior parte das vezes, é mudar a
-- receita do resolvedor no portfólio (`/ota/resolvedor.json`), sem build.
--
-- Corre-se UMA vez no SQL Editor. Depois:
--
--   1. O destino do aviso, guardado no Vault (o repositório é público, o URL
--      do webhook não pode estar aqui). Um dos dois:
--        Discord: Definições do canal › Integrações › Webhooks › Copiar URL
--        ntfy:    a app ntfy no telemóvel, subscrever um tópico difícil de adivinhar
--      select vault.create_secret('https://discord.com/api/webhooks/…', 'duotone_alarme_webhook');
--      select vault.create_secret('https://ntfy.sh/o-teu-topico-secreto', 'duotone_alarme_webhook');
--      (para trocar: select vault.update_secret(id, 'https://…') com o id de
--       select id from vault.secrets where name = 'duotone_alarme_webhook';)
--
--   2. Experimentar:   select public.vigiar_a_extracao(true);
--      (manda uma mensagem de teste com os números da última hora)
--
--   3. Desligar:       select cron.unschedule('vigiar-a-extracao');
--
-- Quando dispara (medido a 3/12, sete dias: 1616 aberturas, 25 `caiu_no_embed`,
-- 0 `extracao_bloqueada`; a pior hora teve 7 problemas e 95 % das horas no
-- máximo 1):
--   - 8 ou mais problemas (embed + bloqueadas) na última hora, de 3 contas ou mais; ou
--   - `extracao_bloqueada` de 2 contas ou mais (o aparelho só o manda depois
--     de várias faixas seguidas falharem: um só já é raro).
-- Um alarme aberto lembra de 6 em 6 horas, e fecha-se (com um "voltou ao
-- normal") numa hora com uso (3 aberturas ou mais) e no máximo 2 problemas.
--
-- Quanto custa: 24 execuções por dia, cada uma uma contagem pelo índice
-- (nome, em) sobre a última hora (dezenas de linhas). Nenhum pedido à API (sem
-- logs da API), nenhum egress para clientes; o `pg_net` só sai quando há
-- aviso, e as respostas dele apagam-se sozinhas (6 h). O `cron.job_run_details`
-- ganha 24 linhas por dia.
-- ===========================================================================

create extension if not exists pg_net with schema extensions;

-- Os alarmes abertos e fechados. Só o servidor lhes mexe.
create table if not exists public.alarmes_da_extracao (
  id           bigserial primary key,
  em           timestamptz not null default now(),
  lembrado_em  timestamptz not null default now(),
  problemas    int not null,
  bloqueadas   int not null,
  contas       int not null,
  aberturas    int not null,
  resolvido_em timestamptz
);

alter table public.alarmes_da_extracao enable row level security;
revoke all on public.alarmes_da_extracao from anon, authenticated;

create or replace function public.vigiar_a_extracao(testar boolean default false)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aberturas   int;
  v_embed       int;
  v_bloqueadas  int;
  v_contas      int;
  v_contas_bloq int;
  v_mau         boolean;
  v_aberto      public.alarmes_da_extracao;
  v_numeros     text;
  v_msg         text;
  v_url         text;
begin
  select
    count(*) filter (where nome = 'app_aberta'),
    count(*) filter (where nome = 'caiu_no_embed'),
    count(*) filter (where nome = 'extracao_bloqueada'),
    count(distinct user_id) filter (where nome in ('caiu_no_embed', 'extracao_bloqueada')),
    count(distinct user_id) filter (where nome = 'extracao_bloqueada')
  into v_aberturas, v_embed, v_bloqueadas, v_contas, v_contas_bloq
  from public.app_events
  where nome in ('app_aberta', 'caiu_no_embed', 'extracao_bloqueada')
    and em > now() - interval '1 hour';

  v_mau := (v_embed + v_bloqueadas >= 8 and v_contas >= 3) or v_contas_bloq >= 2;
  v_numeros := format('Última hora: %s aberturas, %s caíram no embed, %s bloqueios, %s contas afetadas.',
    v_aberturas, v_embed, v_bloqueadas, v_contas);

  select * into v_aberto
  from public.alarmes_da_extracao
  where resolvido_em is null
  order by em desc
  limit 1;

  if testar then
    v_msg := 'Duotone: teste do alarme. ' || v_numeros;
  elsif v_mau and v_aberto.id is null then
    insert into public.alarmes_da_extracao (problemas, bloqueadas, contas, aberturas)
    values (v_embed + v_bloqueadas, v_bloqueadas, v_contas, v_aberturas);
    v_msg := 'Duotone: a reprodução está a falhar para várias pessoas. ' || v_numeros
      || ' Ver o relatório de reprodução e a receita do resolvedor (/ota/resolvedor.json).';
  elsif v_mau and v_aberto.lembrado_em < now() - interval '6 hours' then
    update public.alarmes_da_extracao set lembrado_em = now() where id = v_aberto.id;
    v_msg := format('Duotone: continua a falhar (desde %s). ', to_char(v_aberto.em at time zone 'Europe/Lisbon', 'DD/MM HH24:MI')) || v_numeros;
  elsif not v_mau and v_aberto.id is not null and v_aberturas >= 3 and v_embed + v_bloqueadas <= 2 then
    update public.alarmes_da_extracao set resolvido_em = now() where id = v_aberto.id;
    v_msg := 'Duotone: a reprodução voltou ao normal. ' || v_numeros;
  end if;

  if v_msg is null then
    return 'ok: ' || v_numeros;
  end if;

  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'duotone_alarme_webhook'
  limit 1;
  if v_url is null then
    return 'sem webhook (falta o vault.create_secret): ' || v_msg;
  end if;

  if v_url ~ '^https://(discord|discordapp)\.com/api/webhooks/' then
    perform net.http_post(url := v_url, body := jsonb_build_object('content', v_msg));
  elsif v_url ~ '^https://[^/]+/[A-Za-z0-9_-]+$' then
    -- ntfy: https://ntfy.sh/<tópico>. O JSON vai para a raiz, com o tópico dentro.
    perform net.http_post(
      url := regexp_replace(v_url, '/[^/]+$', ''),
      body := jsonb_build_object(
        'topic', regexp_replace(v_url, '^.*/', ''),
        'title', 'Duotone',
        'message', v_msg,
        'priority', case when testar then 3 else 4 end,
        'tags', jsonb_build_array(case when v_msg like '%voltou ao normal%' then 'white_check_mark' else 'warning' end)
      )
    );
  else
    perform net.http_post(url := v_url, body := jsonb_build_object('text', v_msg));
  end if;
  return v_msg;
end;
$$;

-- Ninguém de fora o chama: seria uma forma de mandar mensagens ao telemóvel do João.
revoke all on function public.vigiar_a_extracao(boolean) from public, anon, authenticated;

-- De hora a hora, aos 7 minutos (longe das limpezas da madrugada).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('vigiar-a-extracao', '7 * * * *', 'select public.vigiar_a_extracao()');
  end if;
end;
$$;

-- Como confirmar que pegou:
--   select jobname, schedule from cron.job where jobname = 'vigiar-a-extracao';
--   select public.vigiar_a_extracao(true);
--   select * from public.alarmes_da_extracao order by em desc limit 5;
