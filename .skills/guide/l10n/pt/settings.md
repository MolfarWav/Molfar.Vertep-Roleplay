<!-- source: f0f86b1ccd44 -->
# Onde ficam as configurações do Roleplay

O Roleplay não tem uma única página de configurações para tudo. As configurações ficam perto do que mudam, e duas delas estão nas Configurações principais do Molfar Vertep. Esta página é um localizador.

## Duas Configurações, para não misturar

- **As Configurações principais** do Molfar Vertep (a engrenagem da página inteira): modelos e conexões, backups de todo o perfil, atualizações. Escolha e teste modelos lá; veja [[vertep:settings]] e [[vertep:models]]. Modelos marcados lá aparecem como trocas rápidas em um chat.
- **Configurações do Roleplay**: o botão "Roleplay settings" no cabeçalho da Home (no telefone, no menu). As Configurações principais também listam este app: em "Configurações dos apps", no topo, toque no app (lá o nome dele é "Vertep") e ele abre nesta página. Tem onze seções: Appearance, Chat Behavior, Streaming, Themes, Prose Colors, Custom CSS, Card tasks, Helper models, Import, Data e Guide. Uma caixa de busca no topo as filtra.

O que as seções fazem, em resumo: Appearance é idioma, fontes, largura do chat e avatares; Chat Behavior tem interruptores como enviar com Enter, confirmar exclusões e "Spell check in the message box" e "Autocorrect in the message box" (ambos desativados por padrão: o corretor ortográfico sublinha palavras escritas errado e oferece correções, o que com nomes inventados significa muito vermelho; a autocorreção deixa o teclado mudar palavras, o que em um telefone pode brigar com asteriscos, aspas e macros; valem para a caixa de mensagem e para o editor expandido); Streaming escolhe mostrar as respostas conforme são escritas ou quando terminadas; Card tasks escolhe o modelo usado pelos auxiliares de cartão ("Structure it", "Fill empty") quando um cartão não tem um próprio; Helper models é uma lista somente leitura de todo auxiliar em segundo plano (o sensor do Dashboard, a avaliação de Soul, "Structure it" e "Fill empty", o World DM depois das respostas, a construção do World, Meanwhile, Direction, a Library, Letters from cards e os agentes) com o modelo que roda agora e de onde ele vem: a própria configuração, o sensor do Dashboard, o World DM, a Library, o modelo do chat ou o padrão do app. Um auxiliar cujo campo próprio está vazio pega emprestado o próximo, então um campo pode decidir em que rodam vários auxiliares: o modelo do sensor do Dashboard também roda a avaliação de Soul, "Structure it", "Fill empty" e os agentes quando os deles estão vazios, e o World DM e o Meanwhile quando o World não tem modelo para eles. Cada linha diz onde mudar o modelo dela. A mesma linha, "Model in force: X (from)", fica sob o modelo do sensor do Dashboard e o modelo do Card tasks; Import traz predefinições, personagens, lorebooks, chats e um zip de backup (uma predefinição do SillyTavern chega com suas listas de escolha como Choices, as explicações do autor como notas e seus blocos de "não mexer" travados, e suas variáveis funcionam como lá, incluindo um valor que contém outras macros; uma predefinição exportada do Roleplay volta com todas as suas Choices). "Zip de backup" também aceita uma pasta de dados do SillyTavern compactada, ou o zip do "Download Backup" do SillyTavern: personagens, lorebooks, predefinições, personas, grupos e chats entram (um grupo mantém seus membros pelos nomes de arquivo das suas cartas, quais estão desativados, como o grupo responde e seus próprios chats; um membro cuja carta não está no zip aparece nas notas da importação), e a pasta de sprites de um personagem (`characters/<Name>/joy.png` e semelhantes) vira as imagens de expressão desse personagem. Uma biblioteca grande é enviada em várias partes, uma após a outra, e as imagens que não são cartões (fundos, miniaturas) ficam de fora, assim como backups de chats, índices vetoriais, extensões instaladas (os scripts de regex salvos delas permanecem), arquivos de usuário e chaves. Um único chat com mais de cerca de 3 MB é listado como não importado: importe só esse separadamente com "Chats"; Data exporta e restaura os próprios dados do Roleplay como um zip (o perfil inteiro é salvo pelo Backup das Configurações principais) e tem "Delete files of deleted chats": os chats apagados antes da versão 4.214.0 deixaram seus registros do Dashboard, do mundo e dos agentes; este botão diz quantos são e os apaga de vez depois que você confirma; Guide mostra ou oculta os pequenos tours e "What's new".

## Configurações que vivem em outro lugar no Roleplay

- **Dashboard**: seu botão "Settings", com abas Sensor, Event vocabulary, "What the model sees" e "Tune with Molfar". Veja [[dashboard]].
- **Litopys**: a engrenagem "Litopys settings" na Library. Veja [[litopys]].
- **World DM**: a folha World no cabeçalho do chat e a seção World; "World settings" guarda o modelo de DM. Veja [[world-dm]].
- **Agents**: os quadros Agents e "Agent sets" do Canvas e a aba Agents do chat. Veja [[agents]].
- **Prompt e amostragem**: a seção **Presets** (seções que você pode alternar, variáveis, amostradores e uma espiada na solicitação final) e o quadro Prompt do Canvas para um chat. O painel Preset de um chat mostra, sob o nome da predefinição, uma linha "Works with": os recursos deste chat para os quais a predefinição tem regras (Dashboard, Litopys, World DM, dice...), e quais deles estão desligados neste chat.
- **O próprio de um cartão**: suas abas do editor, incluindo cores, regex e opções avançadas. Veja [[characters]].
- **Lorebooks**: cada livro tem suas próprias regras (profundidade de varredura, limite de tamanho, interruptor Global). Veja [[memory]].
- **A Inbox** tem interruptores por tipo para o que conta como à tua espera: o bloco Notices das definições do Litopys (factos, blocos do retrato, hábitos, missões, falhas); o das almas está no separador Soul. Cada tipo tem a sua própria cor nos avisos do chat (ver [[litopys]]).

## Tools

A seção **Tools** é uma fileira de abas, agrupadas como Panels (painéis de plugin como Tool Calling), Text & voice e System.

- **Regex**: scripts de localizar e substituir que funcionam apenas nos lugares que você ativa. Um script sem flags na caixa Flags substitui apenas a primeira ocorrência (adicione `g` para todas as ocorrências; uma importação do SillyTavern mantém o que o padrão dizia). Um script que demora demasiado, ou cujo resultado cresceria além de cerca de três milhões de caracteres em uma mensagem (um padrão que corresponde a uma string vazia em todo o lado, com um wrapper como substituição), é ignorado e o texto é mostrado como estava.
- **Translation**: provedor, dois idiomas e um modo de tradução automática; também traduz o chat aberto.
- **Image Generation**: o modelo do chat descreve a cena e um modelo de imagem a desenha. Desligado por padrão. Com o modo interativo ligado, você confere cada prompt antes.
- **TTS**: lê as respostas em voz alta. Desligado por padrão.
- **Data Bank**: documentos de texto usados para recuperação ([[memory]]).
- **Backgrounds**: as imagens atrás dos seus chats.
- **MCP**: servidores de ferramentas compartilhados pelo motor. Cada um começa desligado neste aplicativo; ative o que você precisa.
- **Plugins**: mostra quais plugins executam por trás do aplicativo e o que cada um pode fazer. Instalar, ativar e desativar acontecem com o botão Plugins no Molfar Vertep, não aqui.
- **Tool Calling** (em Panels): permite que o modelo use ferramentas enquanto escreve. Dice Roller e Picture são embutidos e ficam desligados até você ativá-los.

Também: **Shortcuts** guarda respostas rápidas, que podem executar sozinhas em eventos; Themes mudam a paleta de imediato, Prose Colors recolorem fala e narração, e Custom CSS é aplicado por último. Um chat também pode ter seu próprio CSS: no chat, **More** > **Chat CSS**. Ele aparece enquanto você digita, vale só para esse chat e tem prioridade sobre o Custom CSS global e o CSS do personagem.

Voltar ao [[index]].
