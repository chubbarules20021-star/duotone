# Verificar a 7.4.3 (só iPhone)

Só o iPhone: corrige o congelamento a abrir o leitor que o João mostrou no vídeo de 30/11. Já existia na 7.4.0. Nada mudou para o Windows, e a `win-v7.4.0` continua a ser a última do PC. **A mínima fica 7.4.0**: não há SQL nem Swift novo.

## O que se corrigiu (`cab80031`)

- **O caso**: tocar numa música **sem nenhuma a tocar** (a app acabada de abrir, ou depois de fechar a música pelo X).
- **A causa**: o leitor montava-se inteiro no toque, e as molas de abrir arrancavam ~200 ms depois, no instante em que a thread da interface ficava presa ~130 ms. Por isso, a abertura via-se já a meio.
- **A correção**: só nesse caso, as molas esperam dois fotogramas e depois correm inteiras.

## iPhone

1. **Abrir a app de fresco**, sem música, e tocar numa música de uma lista. O leitor abre do princípio ao fim, sem parar nem saltar. A capa pode chegar um pouco depois (ela monta-se com o download, como antes).
2. **Fechar a música pelo X e tocar noutra**: o mesmo.
3. **Com uma música já a tocar**, tocar noutra: o leitor abre como na 7.4.2 (nada mudou aqui).
4. Se der, um vídeo como o de 30/11. Entre o mini aparecer e o leitor abrir não deve haver fotogramas parados, nem um salto no primeiro fotograma da abertura.

Fica por fazer: um bloqueio de ~50 ms quando a capa 3D encaixa no fim do download (2,78 s no vídeo de 30/11).

Testes: typecheck e a suite inteira (409); o teste novo (`test-transicao-do-leitor.ts`) também numa cópia com CRLF.
