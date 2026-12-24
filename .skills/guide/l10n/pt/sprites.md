<!-- source: 11dc6a183199 -->
# Sprites e janelas de sprites

Sprites são pequenas imagens de um personagem, uma por emoção, que aparecem sobre o chat e mudam conforme a história avança. Esta página é para quem quer ver vários personagens ao mesmo tempo, em um grupo ou com um cartão de narrador, ou montar um visual de visual novel.

## O que é uma janela de sprite

Uma janela de sprite flutua sobre o chat e mostra **um personagem**. Ela escolhe a imagem a partir das últimas falas desse próprio personagem (ver "Como a emoção é escolhida"; nenhum modelo é chamado), e a imagem fica até o personagem falar de novo. Um cartão de narrador que escreve seus personagens como falas ("Aria: ...") dá a cada um as suas próprias falas; um que escreve em prosa ("Aria ri de alegria") dá a cada um as frases que os nomeiam, e quando essas não mostram emoção, a mensagem inteira decide. Arraste uma janela para onde quiser, arraste o canto inferior dela para redimensionar (clique duas vezes no canto para voltar ao tamanho padrão) e toque em **×** para dobrá-la em uma pequena ficha redonda; toque na ficha para trazê-la de volta.

Os sprites são adicionados a um cartão no editor, aba **Look & voice**, **Sprites**. Roleplay settings > Chat behaviour tem um interruptor, "Character sprites", que desliga todas as janelas, e duas escolhas de qual imagem vai aonde.

## Qual imagem vai aonde

Um personagem pode ter até três conjuntos de imagens: **Portrait** (cabeça e ombros), **Waist up** e **Full body**. Cada lugar no chat mostra seu próprio conjunto:

- **Beside the text** (o avatar à esquerda de uma resposta, e as pequenas imagens redondas acima da caixa de mensagem num telefone): Portrait, a menos que você escolha outro.
- **In the windows**: Waist up, a menos que você escolha outro.

Escolha para cada chat em Roleplay settings > Chat behaviour: "Sprite beside the text" e "Sprite in the windows". Escolha para um chat na engrenagem de uma janela de sprite, em "Which picture goes where, in this chat"; "As in Settings" volta. Um personagem que não tem o conjunto escolhido mostra o mais próximo que tiver. Se a engrenagem disser que os sprites ainda não dizem sua vista, abra os Sprites do cartão e defina a vista das imagens.

## Como a emoção é escolhida

O app lê a própria parte do personagem na resposta em busca de sentimentos e gestos, em inglês, ucraniano e russo ("ela sorriu de lado", "ele bocejou", "as bochechas dela coraram"). O fim de uma resposta pesa mais que o começo, o que é narrado pesa mais que o que é dito em voz alta, e "não bravo" não conta como bravo.

Quando o Dashboard está ligado, o humor que ele leu para aquele personagem também conta. Ele decide quando o próprio texto não mostra sentimento; um sentimento forte no texto vem primeiro. Isso não adiciona chamada de modelo.

Um conjunto pequeno é suficiente. Com doze rostos (calmo, sorriso, tímido, triste, bravo, surpreso, riso, sonolento, sorriso de lado, amor, assustado, nojo), todo sentimento que o app conhece mostra o rosto mais próximo. Uma resposta sem sentimento mostra a expressão padrão do cartão, depois o rosto calmo ou neutro, depois um alegre, depois a primeira imagem. Nomes de arquivo podem estar em ucraniano ou russo também.

## Adicionando uma pasta inteira

Nos Sprites do cartão, **Add a folder** (ou solte uma pasta no painel) pega todas as imagens dentro. Os nomes dos arquivos dizem a emoção, e os nomes das pastas também são lidos: `portrait`, `avatars`, `bust`, `waist-up` ou `full` dizem a vista, e outra pasta é um figurino. Uma janela mostra como cada arquivo foi entendido antes que qualquer coisa seja armazenada.

## Uma janela ou várias

Um chat novo tem uma janela que segue **quem fala**, como sempre. Toque na engrenagem de uma janela para abrir **Sprite windows**:

- **Add window** (até 8). Uma janela nova mostra "Next in the scene".
- **Shows**, por janela: "Whoever speaks", "Next in the scene" ou um personagem específico (um membro do grupo ou uma voz de um cartão de narrador).
- **Transparent background**, por janela: sem moldura e sem fundo, só a imagem. Os cliques atravessam a janela até o texto do chat, então uma janela assim é movida pela pequena alça no canto superior esquerdo.
- **Visible part**: um controle deslizante de 35% a 100% (100% por padrão). Menos de 100% mostra só a parte de cima de cada imagem, então as pernas ficam cortadas (da cintura para cima, ou um busto a 40%); a altura da janela passa a ser a parte que aparece, e a imagem é desenhada maior para isso. Junto com a faixa sob o texto, isso dá o visual de visual novel e deixa quase toda a altura para o chat.
- **Windows are**: "In front of the text" (padrão), "Behind the text" (o texto do chat é desenhado sobre as imagens, que ficam por baixo; cada mensagem recebe um fundo na cor da página para continuar legível, e o controle **Text backing** define a intensidade dele de 0% a 100%, 55% por padrão; os botões de uma janela ficam esmaecidos e a janela é movida pela alça) ou "In a strip under the text" (o chat reserva sob o texto uma faixa para as janelas, então nenhum texto fica sob uma imagem; as janelas ficam então embaixo e só se movem para os lados, e a faixa tem a altura da janela mais alta). Um celular oferece na frente e atrás; a faixa é para tablets e computadores.
- **Arrange**: "Row at the bottom" (o visual de visual novel) ou "Grid". Elas só posicionam as janelas; a partir daí você as arrasta.
- **Hide empty windows**.
- **Back to one window**.

O layout é salvo **por chat, neste navegador**. Ele não vai para outro dispositivo.

## Quem está "na cena"

As janelas "Next in the scene" mostram as pessoas da cena que não são quem fala, e um personagem **mantém a sua janela** enquanto fica: ninguém pula para outra janela quando outra pessoa fala. Quando um personagem sai da cena, a janela dele fica em branco ("Nobody here") ou some se "Hide empty windows" estiver ligado, e o próximo a chegar ocupa uma janela livre.

A cena é a lista "Present" do Dashboard quando o Dashboard leu a história (veja [[dashboard]]). Sem ele, a cena é formada por quem falou nas últimas seis mensagens.

## Roupas

Um personagem com mais de uma roupa ganha na janela um pequeno seletor de roupa. A escolha é guardada para o chat e é separada para cada membro de um grupo.

## No celular

Um celular mostra **uma janela**, e tudo fica acima da caixa de mensagem, onde quer que ela cresça:

- **A imagem deixa os toques passarem.** Um deslize sobre ela rola o chat. A janela é movida pela alça no canto superior esquerdo, e a engrenagem (configurações), o **×** (dobrar) e o canto (redimensionar) ficam sempre visíveis. A janela fica inteiramente na tela e acima da caixa de mensagem; se não couber, ela fica mais baixa.
- **A fileira acima da caixa de mensagem** tem **Auto** e todos na cena como pequenas imagens redondas. O personagem na janela tem um anel. Toque em outro para mostrá-lo ali: um alfinete na imagem dele significa que a janela fica nele. Toque no que está com o alfinete, ou em **Auto**, e a janela volta a seguir quem fala.
- **Enquanto você digita**, a janela e a fileira saem do caminho, e voltam quando a caixa de mensagem está vazia ou você sai dela.
- Uma janela dobrada é uma pequena ficha redonda: toque nela e a janela abre onde a ficha está, trazida de volta para a tela.
- **Uma imagem grande sobre a qual você ainda consegue ler.** No menu da engrenagem, defina **Windows are** como "Behind the text": o texto do chat é desenhado sobre a imagem com um fundo sob cada mensagem (o controle **Text backing**), então você pode arrastar o canto da janela para deixá-la tão alta quanto o chat e continuar lendo. A faixa sob o texto não é oferecida em um celular.

Janelas transparentes, organização e janelas extras são para tablets e computadores.

## O que ele não faz

Ele não desenha nada e não lê a história com um modelo: um personagem sem sprites não tem janela, e um personagem que nunca falou mostra sua imagem padrão. Um membro do grupo sem sprites é ignorado.
