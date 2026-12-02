# Verificar a 7.6.0 (iPhone e Windows)

O que entrou desde a 7.5.1: o equalizador por frequência (opção B), o Liquid Glass de origem, o leitor do iPhone a abrir no primeiro toque, os artistas e os álbuns, e a página do álbum no PC. **A mínima fica 7.4.0.** Sem SQL novo.

## Antes: a coroa (só se ainda não estiver)

A coroa do perfil do João (`63160932`) é o selo `CROWN` na tabela que já existe. No SQL Editor:

`update public.selos_do_perfil set selo = 'CROWN' where user_id = (select id from public.profiles where lower(username) = 'joao');`

Se a conta não tiver linha nenhuma, um `insert into public.selos_do_perfil (user_id, selo) select id, 'CROWN' from public.profiles where lower(username) = 'joao';`. Sem isto aparece o OG, ou nada.

## iPhone

1. **O equalizador** (`fb204b36`): na folha do leitor e nas Definições, as etiquetas são 64, ◣105, 125 … 8k, 10k◢, a 11 pt e sem cortar. Por cima das bandas, "Touch a band to see what it does"; com o dedo numa banda, o nome, o valor e a frase, e a bola dessa banda maior, com um halo. Ao largar, volta a frase. Mexer na coluna do 64 mexe o som dos 64 Hz (o mesmo que o antigo "Sub"); um preset (Bass boost) soa como antes. A seguir um amigo ou numa Jam, a linha de cima não aparece.
2. **O Liquid Glass de origem** (`5fd5c993`): num iPhone que o tinha desligado, abre já com o vidro, a 15 % e 5 % (Customise). Desligá-lo, fechar e abrir a app: fica desligado. Num que já o usava, a opacidade e o desfocado ficam os que tinha. Se parecer baço: Reduzir transparência, no iPhone.
3. **O leitor a abrir no toque** (`9762f855`, `ad79f839`): fechar o leitor com o ✕ e tocar noutra música abre-o logo, já com a capa (antes ~700 ms sem capa). Fechar a arrastar e tocar logo noutra também abre no toque. Depois de usar um bocado, ler 2 ou 3 `abertura_lenta` no Supabase (a última hora): com música a tocar, o `ui_maior_desde_ms` diz QUANDO a thread principal fica presa; cruzar com a troca de fonte (ver `leitor-ios.md`, 1/12).
4. **Artistas e álbuns** (`ce3a973b`, `539f9b28`, `2b6cc7ad`): no Playboi Carti, ILoveUIHateU e R.I.P. só uma vez; um título ao contrário com vários cantores não troca o artista com a música; um álbum com músicas sem artista mostra o do álbum, com as durações.

## Windows

1. **O equalizador**: as etiquetas por frequência; o rato numa coluna ou numa etiqueta abre o balão por baixo dela, com a seta para a coluna, e nas pontas o balão encosta sem sair da janela. Nas Definições › Sound, o balão não fica cortado nem por baixo dos presets. Arrastar uma banda e largar fora da curva: o balão desaparece. A letra a rolar atrás do diálogo não o apaga.
2. **A página do álbum** (`0290871e`): abrir um álbum abre uma página, como as playlists, com as durações; "Add all to Liked Songs" no menu; fixar o álbum na lateral.
3. **Artistas e álbuns**: o mesmo do iPhone.

Testes: typecheck e a suite inteira, numa cópia do commit com CRLF.
