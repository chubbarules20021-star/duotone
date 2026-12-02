# Verificar a 7.7.3 (iPhone e Windows)

**A mínima fica 7.4.0.** Sem SQL novo.

- **iPhone**: a 7.7.2 do iPhone NÃO saiu: a build partiu no teste nativo do CI (`test-velocidade-nativa.mjs` compila o `DuotoneEq.swift` à parte, sem o `Puro/` do limiter e com o `preparar` antigo). Corrigido em `84d67f28` e provado numa build de verificação no `main` antes desta tag. A tag `ios-v7.7.2` ficou sem release. Esta leva ao iPhone o limiter da 7.7.2.
- **Windows**: a 7.7.2 saiu (o limiter). Esta acrescenta as animações sem as definições do Windows (`0bc22f6a`).

## iPhone (o que era da 7.7.2)

1. **Os reforços sem distorção**: com AirPods e com uma coluna Bluetooth, uma música com graves fortes, o volume alto. Graves a +3, +6, +12: limpos, sem a aspereza da 7.7.1.
2. **Com o EQ plano**: igual à 7.7.1.
3. **Mexer no EQ a meio da música, e o AutoMix/crossfade com EQ**: sem estalos nem cortes.

## Windows

1. **As animações com o Windows sem elas**: Definições do Windows › Acessibilidade › Efeitos visuais › "Efeitos de animação" desligado. Abrir a app (fechar e voltar a abrir, os argumentos do WebView2 só contam ao arrancar): as passagens entre páginas, o disco de metal, a capa, o coração e as listas animam como com os efeitos ligados, e a roda do rato desliza suave.
2. **O vidro da janela** continua a depender dos "Efeitos de transparência" do Windows (é o Windows que o desenha).
3. **O som** (o limiter da 7.7.2): os reforços continuam limpos.

Testes: typecheck e a suite inteira no commit da 7.7.3, numa cópia com CRLF (pelo `git archive`); a build de verificação do iPhone no `main` passou antes da tag.
