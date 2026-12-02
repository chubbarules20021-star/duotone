# Verificar a 7.5.0 (iPhone e Windows)

Os cinco pontos de 30/11. **A mínima fica 7.4.0**: não há SQL. O iPhone traz Swift novo (o relógio que conta os fotogramas, `DuotoneMedidorDeFotogramas.swift`); sem ele a app continua igual, só sem essa contagem.

## iPhone

1. **O leitor a abrir no toque** (`1134b4e2`), com uma música já a tocar (o caso dos vídeos):
   - tocar numa música de uma lista: o leitor começa a subir logo, já com o nome e a capa dela, sem a pausa de meio segundo nem o salto;
   - a capa começa nítida o suficiente e fica mais nítida quando a subida acaba (a grande entra aí, de propósito);
   - tocar noutra música logo a seguir, e fechar a meio da subida: nada fica preso nem escuro;
   - a primeira música depois de abrir a app abre como na 7.4.4.
2. **O relatório de reprodução** (Definições › relatório): a secção "player opening" tem uma linha por abertura, com "springs" (deve dar poucos ms), "UI first frame", e os fotogramas perdidos. Se alguma disser SLOW, manda o relatório. As lentas também chegam ao Supabase (`app_events`, `abertura_lenta`).
3. **Vários artistas** (`626766f0`): numa música do "DaBoii, OHGEESY, Fenix Flexin", tocar no nome do artista no leitor abre um menu com os três; cada um leva à página dele, e a música aparece na página de cada um.
4. **Repetidas no Lil Uzi Vert**: "Do What I Want" e "Erase Your Social" aparecem uma vez cada. "The Way Life Goes" e o Remix continuam os dois.

## Windows

1. **Modo limpo em janela** (`c2eb2a89`): F11, mexer o rato, "Window" no canto (ou a tecla F). Fica numa janela com uma barra em cima: arrastar move a janela, o duplo clique maximiza, os três botões funcionam. Encolher a janela: abaixo de uma certa largura a letra sai e a capa fica ao centro. Sair (Esc) e voltar a carregar em F11: abre em janela. "Full screen" volta ao ecrã inteiro.
2. **A capa ao redimensionar** (`420270cf`): no Now Playing, com a capa 3D e com a normal, arrastar o canto da janela. A capa não pisca a preto.
3. **Vários artistas**: numa playlist com o Crestside, a coluna do artista mostra "DaBoii, OHGEESY, Fenix Flexin" com cada nome a sublinhar sozinho; cada um abre a página dele (já não a página dos três com uma música). O mesmo no Now Playing.
4. **Repetidas**: o mesmo do iPhone, na página do Lil Uzi Vert.

Testes: typecheck e a suite inteira, numa cópia exata do commit com LF e noutra com CRLF (a do Windows), feitas pelo `git archive` (o clone prende neste PC).
