# Verificar a 7.7.1 (iPhone e Windows)

O que entrou desde a 7.7.0: o som da música tocada mais cedo (iPhone) e o "Auto pre-amp" (as duas). **A mínima fica 7.4.0.** Sem SQL novo.

## iPhone

1. **O som mais cedo** (`54d8dacc`): tocar numa música com outra a tocar. A folha continua a subir lisa, sem parar perto do fim, e a música começa mais cedo do que na 7.7.0 (lá chegava aos ~0,9-1,0 s do toque).
   - Depois de usar um bocado, ler 3 ou 4 `abertura_lenta` da 7.7.1 no Supabase (a última hora). Comparar o `som_ms` (o momento em que o som começa, novo) com os ~0,9-1,0 s da 7.7.0, e confirmar que o `ui_maior_desde_ms` vem DEPOIS de `molas_ms` + ~320 ms (a folha parada).
   - Se o pesado cair antes disso, ou a folha voltar a encravar perto do fim: voltar a música ao assentar (`ANTECIPACAO_DA_MUSICA_MS` a 0, no `PlayerRoot`).
2. **Os ficheiros em disco sem esperar pelo buffer** (`54d8dacc`): tocar várias músicas já descarregadas, e algumas que não estão (pela rede). Nenhuma deve engasgar no arranque.
3. **O "Auto pre-amp"** (`de70753d`): Definições › Sound, em "More". Desligado: o som igual à 7.7.0. Ligado, com o Bass boost: a música toda fica mais baixa (~5 dB), e os graves continuam a sobressair do resto. Ouve-se logo na música que toca. Com o EQ plano não muda nada. Fechar e abrir a app: fica como estava.

## Windows

1. **O "Auto pre-amp"**: Definições › Sound, por baixo do equalizador. O mesmo do iPhone: ouve-se logo, e só neste PC (o iPhone tem o seu).

Testes: typecheck e a suite inteira, numa cópia do commit com CRLF.
