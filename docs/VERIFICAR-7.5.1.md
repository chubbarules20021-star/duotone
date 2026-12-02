# Verificar a 7.5.1 (iPhone e Windows)

A 7.5.0 foi cancelada a meio da build a pedido do João (30/11), para entrar o selo OG. A 7.5.1 leva tudo o que ela tinha (ver `VERIFICAR-7.5.0.md`) e o OG. **A mínima fica 7.4.0.**

## Antes: o SQL do OG

Correr `supabase/selos-do-perfil.sql` no SQL Editor, com os @ dos amigos no lugar de `'trocar-pelos-usernames'` (sem o "@", em minúsculas, separados por vírgulas: `'calito', 'afghankush'`). Pode correr-se outra vez. Sem ele a app não mostra selo nenhum (e nada parte).

Confirmar: `select p.username, s.selo from public.selos_do_perfil s join public.profiles p on p.id = s.user_id;`

## iPhone

1. Tudo o da `VERIFICAR-7.5.0.md` (o leitor a abrir no toque, o relatório "player opening", vários artistas, as repetidas).
2. **O OG** (`3203981c`): abrir o perfil de um amigo com selo. Uma moeda de metal com "OG" no canto de baixo à direita da foto, com um aro escuro. O nome fica igual (sem encolher). No perfil de quem não tem selo, nada. A própria pessoa também o vê no seu perfil.

## Windows

1. Tudo o da `VERIFICAR-7.5.0.md` (o modo limpo em janela, a capa ao redimensionar, vários artistas, as repetidas).
2. **O OG**: o mesmo, no perfil com capa (a foto grande) e sem capa.

Testes: typecheck e a suite inteira, numa cópia exata do commit com LF e noutra com CRLF.
