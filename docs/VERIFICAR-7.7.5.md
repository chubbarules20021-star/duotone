# Verificar a 7.7.5 (só iPhone)

**A mínima fica 7.4.0.** Sem SQL novo. **Só o iPhone**: nada do que mudou chega ao Windows (o PC não usa o `PlayerRoot`), por isso não há `win-v7.7.5` e o Windows fica na 7.7.4.

Nasceu do vídeo do João de 2/12 (19:54, 7.7.4): a capa demorava a ficar em HD, o fundo desfocado só aparecia no fim, o coração esvaziava um instante e o play mostrava ▶ antes do ⏸.

- `0483519a`: o coração lido no render; o ⏸ desde o toque; a capa grande pedida no toque; o fundo desfocado sempre com o raio da capa grande.
- `ee64f57c`: a capa HD entra no fim da mola de abrir (repouso a meio ponto, ~712 ms de mola) e não por um relógio; o relatório mede onde estava a folha no pior fotograma e quando entrou a HD.

## iPhone

1. **Tocar numa música de uma lista** (de preferência com o leitor fechado pelo ✕ antes): o coração não pisca (cheio fica cheio do princípio ao fim); o botão mostra ⏸ desde o toque, sem passar por ▶.
2. **A capa HD**: fica nítida logo que a folha pára (~0,8 s do toque, mais se a rede for lenta), e não ~1,3 s depois.
3. **O fundo desfocado**: está lá desde o primeiro fotograma da abertura e não muda quando a HD chega. O mesmo ao saltar de música.
4. **A animação**: a abertura não ganha nenhum encravamento novo (fica o pequeno do fim do ressalto, que vem da 7.7.1). No relatório, em "player opening": `HD cover ~700-900 ms` e, no pior fotograma, `(sheet X% from rest then)`; com a HD, X tem de estar abaixo de ~0,06 %.

Testes: typecheck e a suite inteira no commit da 7.7.5, numa cópia com CRLF (pelo `git archive`).
