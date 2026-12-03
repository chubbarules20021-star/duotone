# Verificar a 7.8.0 (iPhone e Windows)

**A mínima passa a 7.8.0** (pedido do João a 3/12: toda a gente tem de ver a story). Quem está abaixo vê o aviso de atualização sem o "Not now". Sem SQL novo.

O "Your 2026" (`docs/wrapped-faixas-maquete.html`): a story do ano em faixas de metal (`d6807e36`, `4fa650b2`), as letras pequenas iguais às do "PLAYING FROM" do leitor (`632aa63b`) e o cartão na Home (`552ab478`).

## As duas plataformas

1. **Aparece sozinha uma vez por conta**: na primeira abertura depois de atualizar (em dezembro), com música que chegue (o `MINIMO_DE_ESCUTAS_DO_ANO`). Fechar e reabrir a app não a traz outra vez. A marca de já vista é da conta (`DA_CONTA`): vista no iPhone, o PC em princípio não a mostra (se a fusão das preferências chegar antes de a story se decidir, como no resumo do mês); outra conta no mesmo aparelho vê-a (a partir da abertura seguinte à troca, se a troca for com a app aberta).
2. **O cartão na Home**: depois de a story aparecer, fica um cartão "Your 2026" por cima da Daily mix, até ao fim de janeiro (em fevereiro sai sozinho). Tocar nele abre a story; o play diz que está a tratar até ela abrir.
3. **Sem música que chegue**: nem story nem cartão.
4. **A story**: as páginas (minutos, idade musical, géneros, música e artistas do ano, descobertas, personalidade, meses), "Share"/"Save image" e "Save playlist" (cria "Your 2026 · Top songs").
5. **As letras pequenas** (rodapé, títulos do cartão final, minutos dos artistas, meses, "Tap to start", a imagem partilhada): no iPhone a letra do sistema (SF Pro), no PC a Public Sans, iguais ao "PLAYING FROM" do leitor.
6. **Year in review** (perfil): "Watch your 2026" continua a abrir a story.
7. **Francês** (Definições › Language): o cartão diz "Votre année en musique" / "Votre 2026".

## iPhone

- O cartão tem a forma da Daily mix em destaque (o quadrado à esquerda, o play de metal), com as faixas roxas da story só nas bordas, sem tapar o título.

## Windows

- O cartão vai a toda a largura por cima do "Continue" e da Daily mix, em metal (o PC não usa roxo), com o botão "Watch your 2026" e o brilho dos outros cartões.

Testes: typecheck e a suite inteira no commit da 7.8.0, também numa cópia com CRLF (pelo `git archive`); no browser, os dois cartões montados à parte (a Home pede login).
