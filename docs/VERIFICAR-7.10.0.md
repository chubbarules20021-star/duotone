# Verificar a 7.10.0 (iPhone e Windows)

**A mínima fica 7.8.0.** O feedback do João de 3/12 (`.claude/planos/PLANO-FEEDBACK-2026-12-03.md`).

**SQL por correr: `supabase/artistas-dos-videos.sql`** (a tabela partilhada dos artistas de cada vídeo; a 3/12 ainda não existia). Sem ela a app funciona: cada aparelho continua a perguntar devagar quem é o artista e guarda-o para si, só não o partilha (o primeiro pedido à tabela dá 404 e deixa de tentar nessa sessão). Pode correr antes ou depois da build.

No iPhone há Swift novo: a Live Activity no carro (`dd99f68f`, `modules/duotone-atividade` e `targets/controlos`) e o `setAlbumLine` (`04b2b389`, `modules/duotone-remote-commands`). No Windows não há nada na casca (nem Rust).

- `0b12c082`: os artistas que contam. O canal de quem pôs o vídeo só é artista com prova; as estatísticas, o Resumo do mês, a retrospetiva, o Your 2026 e a grelha dos Artists leem isto.
- `5d413744`: os artistas de cada vídeo. Um a cada 15 s, só com a app à vista, até 120 por dia (o `next` do YouTube Music, ~19 KB); no PC pela ponte das letras.
- `10cf68e2` e `6e5422e1`: a página do artista. Uma ordem só para a lista toda; no iPhone o seletor na linha do título "Songs".
- `89083735`: a Home segue o histórico do aparelho; o Discover daily deixa de fora os últimos 14 dias.
- `622074ed`: o Social. Passado o fim previsto da música (mais 20 s), sem outra anunciada, o amigo fica Online.
- `c53f78cf` (só Windows): as setas das prateleiras andam; o volume é uma barra uniforme.
- `dd99f68f` e `04b2b389` (só iPhone): o carro.
- `6c745b91`: importar uma playlist ensina só os artistas com página de artista; sem nenhum, o do cabeçalho do álbum.

## iPhone e Windows

1. **Os artistas**: abrir o Your 2026 e as estatísticas. Os "artists discovered" devem descer para um número realista, sem canais de uploads no top. Os artistas novos aparecem ao fim de uns dias de uso, à medida que o preenchimento corre.
2. **A Home**: o Discover daily e as prateleiras no estilo do que se ouve mais, sem as músicas das últimas duas semanas no Discover.
3. **Social**: um amigo para de ouvir. Uns 20 s depois do fim da música ele passa a Online, e não fica "no fim" dela. Os dois lados devem dizer o mesmo.
4. **A página do artista**: com Most played, as visualizações descem pela lista toda, e as sem número ficam no fim. Com Newest, os anos descem.

## Só iPhone

1. **A página do artista**: "Songs" com Most played / Newest à direita. Trocar reordena a grelha, que volta à primeira coluna; a folha do "›" tem a mesma ordem.
2. **No carro** (CarPlay, ou o Bluetooth marcado como carro):
   - a Live Activity mostra a música seguinte;
   - no iOS 26 o cartão pequeno aparece no painel do CarPlay;
   - o Now Playing do carro mostra o título sem "(Official Video)", o artista certo e, por baixo, "From Liked Songs" (ou a origem de onde se tocou).

## Só Windows

1. **As setas** das prateleiras da Home andam para a esquerda e para a direita.
2. **O volume**: a barra tem a mesma altura de ponta a ponta.

Testes: typecheck e a suite inteira (435) numa cópia dos ficheiros com CRLF, até ao `890990dd`. Três testes antigos que liam o código como texto ou tinham duplos a menos estavam partidos pelas mudanças de 3/12, e foram corrigidos (`6c745b91`, `30b0539f`, `890990dd`). Sem `cargo test` (a casca não mudou desde a 7.9.0). Nada visto num iPhone a sério, no carro, nem na app instalada.
