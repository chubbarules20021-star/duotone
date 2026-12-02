# Verificar a 7.7.2 (iPhone e Windows)

O que entrou desde a 7.7.1: o limiter depois do EQ, refeito nas duas (`7cfbd06d`, `b0cabb53`). O João, com colunas, na 7.7: distorção a qualquer reforço acima de 0 dB. **A mínima fica 7.4.0.** Sem SQL novo.

O que mudou no som (medido no Chromium e portado para JS; ver "O limiter a sério" em `.claude/decisoes/som.md`): o limiter antecipa 5 ms, segura 30 ms e solta em 150 ms, com teto a -1 dBFS. Nunca passa do teto, e a distorção fica abaixo de -90 dB mesmo a +20 dB. Com o EQ plano não toca no som.

## Windows

1. **Os reforços sem distorção**: nas colunas, com uma música com graves fortes e o volume alto. Subir uma banda dos graves (+3, depois +6, depois +12): o som fica mais grave, sem estalar nem "rachar". Na 7.7.1 rachava logo a +1.
2. **Com o EQ plano**: o som igual à 7.7.1, com o mesmo volume (o limiter só atua com uma banda fora do zero).
3. **Mexer no EQ a meio da música**: pôr e tirar um reforço enquanto toca. Não salta som nem estala.
4. Se algo soar pior do que na 7.7.1 (abafado, a "respirar" nos graves): o limiter novo é um AudioWorklet; se não carregar, o motor fica com o compressor de antes. O `aplicarEqualizador` devolve `limitador: 'antecipado'` ou `'compressor'`.

## iPhone

1. **Os reforços sem distorção**: o mesmo teste, com AirPods e com uma coluna Bluetooth. Graves a +6 e a +12: limpos, sem a aspereza da 7.7.1.
2. **Com o EQ plano**: igual à 7.7.1.
3. **Mexer no EQ a meio, e o AutoMix/crossfade com EQ**: sem estalos nem cortes.
4. O Swift do limiter compilou e deu os mesmos números que o JS no CI (`swift-puro`, job `limitador`). O resto do tap (`DuotoneEq.swift`) só a build do iPhone compila: se a build falhar, é aí.

Testes: typecheck e a suite inteira no commit da 7.7.2, numa cópia LF e numa com CRLF (pelo `git archive`, sem o trabalho por commitar da outra sessão).
