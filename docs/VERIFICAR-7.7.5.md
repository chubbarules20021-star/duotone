# Verificar a 7.7.5 (iPhone e Windows)

**A mínima fica 7.4.0.** Sem SQL novo.

A primeira 7.7.5 (só iPhone, `e946f690`) foi cancelada a meio da build a pedido do João, antes de haver release: a tag `ios-v7.7.5` passou para o commit desta, que junta o AutoMix no PC (`de2fb980`). O iPhone leva o mesmo que levava; o Windows ganha o AutoMix.

## iPhone

Nasceu do vídeo do João de 2/12 (19:54, 7.7.4): a capa demorava a ficar em HD, o fundo desfocado só aparecia no fim, o coração esvaziava um instante e o play mostrava ▶ antes do ⏸.

- `0483519a`: o coração lido no render; o ⏸ desde o toque; a capa grande pedida no toque; o fundo desfocado sempre com o raio da capa grande.
- `ee64f57c`: a capa HD entra no fim da mola de abrir (repouso a meio ponto, ~712 ms de mola) e não por um relógio; o relatório mede onde estava a folha no pior fotograma e quando entrou a HD.

1. **Tocar numa música de uma lista** (de preferência com o leitor fechado pelo ✕ antes): o coração não pisca (cheio fica cheio do princípio ao fim); o botão mostra ⏸ desde o toque, sem passar por ▶.
2. **A capa HD**: fica nítida logo que a folha pára (~0,8 s do toque, mais se a rede for lenta), e não ~1,3 s depois.
3. **O fundo desfocado**: está lá desde o primeiro fotograma da abertura e não muda quando a HD chega. O mesmo ao saltar de música.
4. **A animação**: a abertura não ganha nenhum encravamento novo (fica o pequeno do fim do ressalto, que vem da 7.7.1). No relatório, em "player opening": `HD cover ~700-900 ms` e, no pior fotograma, `(sheet X% from rest then)`; com a HD, X tem de estar abaixo de ~0,06 %.

## Windows (o AutoMix, `de2fb980`)

1. **Ligar**: Definições › Sound › "AutoMix", por baixo do Crossfade (só na Duotone em Tauri). Fica ligado depois de fechar e abrir.
2. **Uma passagem na batida**: duas músicas de andamentos parecidos (ex.: duas de trap a ~140 BPM). A seguinte entra no "um", com os graves trocados, sem as batidas a galopar; a que entrou não muda de andamento de repente no fim (volta ao dela em 8 s).
3. **Andamentos diferentes**: um corte ou um filtro no fim de uma frase. Sem batida clara: um crossfade curto.
4. **Com a janela escondida** (minimizada): a passagem acontece na mesma.
5. **Pausar a meio da passagem** e voltar: sem estalos, e sem as duas músicas a tocar por cima uma da outra.
6. **No relatório de reprodução do PC** ("queue decisions"): `... (PC)` com o plano de cada passagem, ou porque ficou o crossfade.
7. **A Jam e seguir um amigo**: sem AutoMix, como no iPhone.

Testes: typecheck e a suite inteira no commit da 7.7.5, numa cópia com CRLF (pelo `git archive`); no Chromium, as curvas longas no fader e nos filtros e cancelá-las a meio (a pausa) sem erro.
