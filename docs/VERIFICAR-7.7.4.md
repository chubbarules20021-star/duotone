# Verificar a 7.7.4 (iPhone e Windows)

**A mínima fica 7.4.0.** Sem SQL novo.

Nasceu do relatório de um amigo na 7.7.1 (2/12): o Radio chegou a "$UICIDEBOY$ - ANTARCTICA (Lyric Video)", um vídeo com idade, com o ecrã bloqueado. A app leu-o como bloqueio, mandou-o ao embed (que também não toca vídeos com idade) e a fila ficou parada 10 minutos.

- `d54d8d8b`: "This video may be inappropriate for some users." passa a ser idade (o "confirm you're not a bot" deixa de o ser), e o veredito do HLS conta antes de ir ao embed.
- `ddb8caa6`: a idade toca por outra cópia, a canção do YouTube Music primeiro (`api/copiaDaFaixa.ts`). O PC usa a mesma procura quando um vídeo é recusado.

## iPhone

1. **Um vídeo com idade na fila, com o ecrã bloqueado**: pôr a tocar uma música e, a seguir na fila, um vídeo com idade (ex.: "$UICIDEBOY$ - ANTARCTICA (Lyric Video)"). Bloquear o ecrã. Na vez dela toca a mesma música (com o título da original), sem parar. No relatório, em "queue decisions": "age-restricted, another copy found (…)".
2. **Tocar o vídeo com idade diretamente** (tocar nele numa lista): aparece "This track is age-restricted. Looking for another copy…" e a seguir toca a cópia.
3. **Da segunda vez**: a mesma música já toca a cópia logo, sem procurar.
4. **Sem cópia segura**: salta para a seguinte com "No safe equivalent was found. Skipping this track." e a fila continua.
5. **Uma faixa trocada assim não faz crossfade com a anterior** (esperado): entra pelo caminho normal.

## Windows

1. **Uma música que o leitor recusa** (removida, ou o dono não deixa tocar fora do YouTube): a substituta é, de preferência, o áudio oficial da mesma música, com o aviso "Found a playable copy and saved it for next time."

Testes: typecheck e a suite inteira no commit da 7.7.4, numa cópia com CRLF (pelo `git archive`). O caminho real (a cópia a tocar no iPhone) não foi provado contra o YouTube daqui, para não gastar pedidos.
