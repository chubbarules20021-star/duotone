# Verificar a 7.4.4 (iPhone e Windows)

A build da 7.4.3 do iPhone foi cancelada a meio a pedido do João (30/11). A 7.4.4 leva o que ela tinha e as músicas repetidas nos artistas. **A mínima fica 7.4.0**: não há SQL nem Swift novo.

- O iPhone traz o que mudou desde a 7.4.2.
- O Windows traz o que mudou desde a `win-v7.4.0`. Para o PC, foram só as músicas repetidas: o resto da 7.4.1 à 7.4.3 é do iPhone.

## iPhone

1. **A abertura do leitor na primeira música** (`cab80031`, da 7.4.3): abrir a app sem música e tocar numa, ou fechar a música pelo X e tocar noutra. O leitor abre do princípio ao fim, sem parar nem saltar. Com uma música já a tocar, nada mudou.
2. **Músicas repetidas num artista** (`99443d1a`): abrir o Playboi Carti e ver "See all songs".
   - "@ MEH", "RATHER LIE", "Rockstar Made", "ALL RED", "FlatBed Freestyle" e "Over" aparecem uma vez cada.
   - "Meh" e "@ MEH" continuam as duas: são músicas diferentes.
   - As tuas continuam marcadas com o coração.

## Windows

1. **Músicas repetidas num artista**: o mesmo da captura de 30/11 (o Playboi Carti, ordenado por Most played). Cada música aparece uma vez.
2. O Play e o Shuffle da página do artista já não metem a mesma música duas vezes na fila.

Testes: typecheck e a suite inteira, numa cópia com LF e noutra com CRLF (a do Windows).
