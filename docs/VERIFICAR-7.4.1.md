# Verificar a 7.4.1 (só iPhone)

Só o iPhone: desde a 7.4.0 nada mudou para o Windows (o `lib/ocultacao.ts` que o PC usa só ganhou funções novas para o iPhone), e a `win-v7.4.0` continua a ser a última do PC. **A mínima fica 7.4.0**: as notas dizem "Minimum version: 7.4.0" e não há SQL para correr. Traz o resto da análise do iPhone de 28/11 (`docs/ANALISE-IOS-2026-11-28.md`) e Swift novo (A8 e B3), que só o CI compila: se a build falhar, é aí que se olha primeiro.

## iPhone

1. **Abrir o leitor** ao tocar numas quantas músicas de uma lista: a capa voa e as molas arrancam sem o salto do primeiro fotograma (A6).
2. **O Eclipse** (a troca de música com a capa 3D): o disco passa sem engasgos, também com uma lista a carregar por trás; as laterais da caixa escurecem com o disco; o skip já não empurra a capa para trás (A8, `82bae6b3`).
3. **Abrir um artista e uma playlist** pelo quadrado (Home, pesquisa): a página aparece logo, com o cabeçalho e o esqueleto, sem o ecrã preto (E5).
4. **Rolar a página de um artista e a de uma playlist**: a barra de cima fica opaca quando o nome grande passa por baixo dela; no artista, com a cor dele; sem desfocado nem piscar.
5. **A Home**: o topo só com as mensagens; puxar para baixo atualiza as recomendações.
6. **Um menu de toque longo** numa música (o segurar e levantar): o fundo desfoca a crescer e volta, sem piscar nem ficar baço (B4).
7. **Com o Liquid Glass**: trocar de separador (tocar e deslizar entre páginas), sair e voltar à app; a cápsula da barra fica sempre com o vidro limpo, sem o baço (B3).
8. **Customise**: com a capa Floating 3D e o Float ligado, a capa da prévia sobe e desce devagar (e pára com o Float desligado); mexer no tamanho da letra, no "Open on lyrics" ou no "Flowing lyrics" vira a prévia do leitor para a letra, no tamanho escolhido (D).
9. **Com "Background follows the song" ligado**: mudar de música com várias páginas abertas (Home, Songs, uma playlist); a cor passa igual no fundo e na barra de cima de cada uma (C1).
10. **Definições**: carregar em "More" e "Less" num grupo; abre e fecha suave, e o que está por baixo desce com ele (C2).
11. **Um título comprido** no Now Playing: tocar dá a volta ao texto suave, a 120 Hz (A3).
12. **Se der**, o Instruments (Core Animation › Color Offscreen-Rendered e o Time Profiler) para o A1 e o A2 da análise.

Testes: typecheck, e a suite inteira em duas cópias do commit (LF e CRLF, a cópia dos ficheiros por script).
