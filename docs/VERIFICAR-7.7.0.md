# Verificar a 7.7.0 (iPhone e Windows)

O que entrou desde a 7.6.0: o início e o fim de cada música, o "Allow explicit content", a abertura do leitor do iPhone sem o encravamento, o vidro da janela do PC, o "via <canal>" e a página do canal, as tuas músicas primeiro na página do artista, as colaborações com " and ", e quatro correções do feedback de um amigo. **A mínima fica 7.4.0.**

## Antes: o SQL do início e do fim

`supabase/inicio-e-fim.sql` ainda não correu (1/12: a `user_track_adjustments` não tem `start_ms`). Corre-o uma vez no SQL Editor. Sem ele, o início e o fim ficam só no aparelho em que se marcaram, e o resto (velocidade e EQ) continua a sincronizar. Depois dele, **não voltar a correr o `escritas-atomicas.sql` inteiro** (recriava a função antiga ao lado da nova).

## iPhone

1. **O início e o fim** (`b5712826`): no menu de uma música, "Start and end…": as duas bolas e o "Set to now" na que toca. Marcar o início aos 0:30 e tocar do zero: começa aos 0:30. Marcar o fim: no fim marcado passa à seguinte, com o crossfade a acabar lá. Abrir a mesma música no PC (com o SQL corrido): tem o mesmo início e fim. Numa Jam não vale.
2. **"Allow explicit content"** (`55daf9bb`): nas Definições, ligada de origem. Desligada, a pesquisa traz a versão clean quando há, e o Radio e a Daily mix saltam as explícitas. A biblioteca não muda.
3. **A abertura do leitor** (`32b64b12`): tocar numa música abre a folha sem parar a meio nem saltar no fim. Até assentar, a prévia mostra o coração e a barra da música tocada.
4. **"Go to channel"** (`8da4bc3b`): pesquisar uma música de uma editora ou de um canal de uploads ("Santuarius Records"): no menu "…", "Go to channel" abre a página com "CHANNEL", só as músicas, sem ♥. Numa música de um canal "- Topic" ou do próprio artista, não aparece.
5. **Artistas** (`2c1386ad`, `c96175d2`): na página de um artista, as tuas (gostadas e das playlists) em cima. Um "A and B" com os dois na biblioteca aparece como os dois; "Simon and Garfunkel" fica inteiro.
6. **O EQ das Definições** (`f4807bdf`): numa música sem EQ próprio, mudar o EQ padrão ouve-se logo. Edit profile: o interruptor das estatísticas acende o Save, e o Cancel desfá-lo.

## Windows

1. **O vidro da janela** (`905c1ec0`): Definições, "Window effect" Off / Mica / Acrylic e "Window strength". De origem Off, igual à 7.6.0. Mica ou Acrylic pede "Restart now"; depois do reinício vê-se o fundo do Windows atrás da app. No Windows 10 só há Off e Acrylic (a Mica é do 11).
2. **O "via <canal>"** (`8da4bc3b`): na pesquisa, numa música posta por quem não é o artista, a linha diz "Artista · via Canal"; clicar no canal abre a página dele (os 100 vídeos mais recentes que parecem música). Fixá-la na lateral: diz "Channel". "Go to channel" no menu também.
3. **As capas** (`e1b294da`): as dos álbuns, das playlists e dos fixados não desaparecem depois de aparecer.
4. **O início e o fim, o explícito, os artistas e o EQ**: o mesmo do iPhone. Os artistas só numa playlist têm a marca de lista.
5. **O Reactive** (`f4807bdf`): com as animações do Windows desligadas fica parado, e a frase da definição di-lo.

Testes: typecheck, a suite inteira numa cópia do commit com CRLF, e o `cargo test` da casca (65).
