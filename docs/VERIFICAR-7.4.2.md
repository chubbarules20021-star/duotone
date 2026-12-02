# Verificar a 7.4.2 (só iPhone)

Só o iPhone: corrige três bugs que o João viu na 7.4.1 (vídeos e captura de 29/11). Nada mudou para o Windows, e a `win-v7.4.0` continua a ser a última do PC. **A mínima fica 7.4.0**: não há SQL para correr nem Swift novo.

## iPhone

1. **O leitor abre ao tocar numa música** (`fc07bf2a`). Na 7.4.1 demorava ou não abria: um hook depois do `if (!current) return` rebentava o `PlayerRoot`, e a barreira dele escondia-o. Para confirmar:
   - abrir a app de fresco e tocar numa música de uma lista: o leitor abre logo;
   - fechar a música pelo X e tocar noutra: abre logo outra vez;
   - repetir isto três ou quatro vezes seguidas: abre sempre.
2. **Abrir uma playlist pelo quadrado**, com "Background follows the song" ligado (`28efacc1`). O ecrã já não passa a preto durante o voo: a cor que cresce é o fundo da página (o roxo do vídeo), e não há salto quando a página aparece. O mesmo ao abrir um artista, e ao voltar pela seta.
3. **Artists** (`3c65ecd7`): as fotos têm um fio claro à volta, na prateleira "On repeat" e na grelha. O Drake já não parece cortado a direito em cima. Ver também que o fio não fica pesado nas fotos claras.

Testes: typecheck e a suite inteira (409); os dois testes novos (`test-transicao-do-leitor.ts` e `test-voo-do-quadrado.ts`) também numa cópia com CRLF.
