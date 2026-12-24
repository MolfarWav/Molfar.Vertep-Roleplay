<!-- source: 97efc1a7d132 -->
# Sua primeira história

Este é o caminho mais curto de um Roleplay vazio até uma história em andamento, e uma lista do que acontece sozinho para que nada o surpreenda. Você precisa primeiro de uma conexão com modelo: veja [[vertep:models]].

## Passos

1. **Escolha um personagem.** Até o seu primeiro chat, a Home mostra um personagem pronto, Dzvinka, com um botão **Start chat**. Se ainda não houver um modelo conectado, pressione **Connect a model** no topo primeiro; o pedido desaparece sozinho assim que um modelo estiver disponível. Para interpretar outro personagem, use uma das três formas abaixo: **Import card** (um arquivo PNG ou JSON), **Find one in the Marketplace** ou **Create your own**. Um cartão que você trouxer ou criar toma o lugar de Dzvinka na Home. Após o primeiro chat, a Home mostra esse chat e a sua biblioteca, e a linha **Add to Home** tem os outros blocos; aqueles com algo para mostrar aparecem por conta própria. Veja [[characters]].
2. **Salve-o.** O editor de cartões mantém as edições em um rascunho até você pressionar o grande botão "Save changes" na parte de baixo.
3. **Escolha uma persona** (quem você interpreta) na seção Personas, ou mantenha a padrão. "Use this persona" a torna sua padrão.
4. **Inicie um chat.** Pressione "New chat" no cartão. Enquanto sua persona ainda for "You", o passo primeiro pergunta "What is your name in the story?" (você pode deixar vazio). Pressione **Start**: o chat abre com a primeira mensagem do cartão. Preset e agentes ficam em **Style of replies**.
5. **Confira o modelo.** O selo no cabeçalho do chat tem uma aba Model; escolher um modelo ali muda só este chat.
6. **Escreva.** Sob cada resposta você pode folhear outras versões (swipes); a seta à direita na última versão pede uma nova. Para refazer uma resposta com uma direção, use "Regenerate with a hint" no menu "+". Para direcionar a resposta à mensagem que você está escrevendo, coloque a instrução entre colchetes duplos dentro dela, por exemplo `I walk in. [[Aria is hiding a secret.]]`: o modelo lê isso como uma direção de cena, não como algo que você disse (o menu "+" tem "Stage direction", que digita os colchetes para você). O botão "More" de uma mensagem oferece edit, fork, prompt peek e mais.

## O que executa sozinho

Quando o chat tem respostas, auxiliares em segundo plano trabalham, cada um com as próprias chamadas ao modelo:

- O Dashboard lê a cena depois de cada resposta ([[dashboard]]).
- O Litopys escreve um capítulo quando uma cena se encerra ([[litopys]]).
- O World DM, no nível ativo mais baixo (Chronicler), registra pessoas e lugares num livro deste chat ([[world-dm]]).
- Um cartão sem soul recebe uma soul proposta automaticamente ([[soul]]).

Falhas dessas tarefas aparecem listadas na Inbox.

## Se o modelo é pequeno, lento ou cobrado por chamada

As economias mais baratas, em ordem:

1. Nas "Settings" do Dashboard, defina o modo como "Manual" (ele então só atualiza quando você pressiona Refresh), ou escolha um modelo pequeno como "Sensor model".
2. Nas "Litopys settings" da Library, reduza o "Memory size" ou desligue "Chapters and facts".
3. Na folha World, escolha o nível "Off" (ele ainda faz uma pequena chamada quando a cena nomeia um lugar novo) ou escolha um "DM model (all chats)" barato.
4. Nas configurações do Dashboard, desligue "Rate characters automatically".
5. No Canvas, o quadro Prompt mostra cada parte da próxima solicitação com os seus tokens, e permite desligar partes em um chat.

Uma história que cresceu muito precisa de medidas próprias: veja [[long-chats]].

Modelos gratuitos com janelas de contexto pequenas se dão melhor com um Dashboard Manual e uma memória Compact.

## Próximo

[[memory]] explica os tipos de memória; [[settings]] diz onde tudo fica configurado.
