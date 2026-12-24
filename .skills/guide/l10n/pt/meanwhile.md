<!-- source: 40ede62ee9ca -->
# Enquanto isso: a vida fora da tela

O Enquanto isso deixa as pessoas que não estão na cena fazerem coisas enquanto a história continua: Bram vende um cavalo no porto, Ada esconde o livro-caixa, uma frente avança um passo rumo ao seu objetivo. É uma versão de teste, desligada por padrão.

## Como ligar

Abra a ficha **World** do chat e encontre o cartão **Meanwhile**. Ligue "Let people off screen act". O interruptor vale para todos os chats. Ele precisa do **Dashboard** ligado, porque o Meanwhile lê as cenas dele, e precisa de alguém para agir: um cartão de personagem que não está na cena, ou uma pessoa no livro do World DM.

## Quando ele roda

Uma passagem roda depois de uma resposta quando chegaram pelo menos duas respostas novas e ou uma nova cena começou ou o relógio da história andou seis horas. Uma passagem é uma chamada de modelo. Ela usa o próprio modelo, se você definir um (a linha **Meanwhile model** no cartão); senão, o do World DM, o do sensor do Dashboard, o da Library, o do chat, o do app. O cartão diz qual. "Run a pass now" roda uma na hora.

Uma passagem pede até três eventos pequenos. Ela lê a cena que acabou de se encerrar, os fios abertos do Dashboard, as frentes e, para cada pessoa, onde o World DM a deixou por último, o que ela quer, seus vínculos mais próximos e onde um evento anterior a levou, para que um evento a leve adiante em vez de repetir o momento em que ficou. O app verifica cada um: as pessoas devem ser conhecidas do chat, nunca o seu personagem e nunca alguém que está na cena, e os efeitos devem vir de uma lista curta. Um evento que falha numa verificação é descartado por inteiro, e o log diz por quê. Um evento que repete o que um evento anterior sobre a mesma pessoa já disse também é descartado ("repeats an earlier event"). Se um modelo não responder nada, ou parar no meio da resposta, a passagem tenta mais uma vez com mais espaço; uma passagem que falha espera dez minutos.

## O que o cartão mostra

- **What this card shows**: Nothing (só que algo aconteceu), Hints (quem e onde) ou Everything. O padrão é Hints, para a história não ser estragada para você.
- **Off screen so far**: os eventos, conforme essa configuração permite.
- **Log**: cada passagem: por que rodou (cena fechada, tempo passou, à mão), quantos eventos o modelo ofereceu e quantos foram mantidos, por que o resto foi descartado, e o erro quando falhou.

## O que os eventos fazem com a história

Cada evento mantido vira uma memória das pessoas a quem aconteceu e de quem o viu, e de mais ninguém: nunca o seu personagem. Ele chega a uma resposta pelas regras usuais do registro da história ([[litopys]]): quando uma dessas pessoas fala, ou uma delas está na cena numa resposta do narrador ou de um grupo. Quem sabe pode então trazer o assunto à tona, insinuá-lo ou agir com base nele; os outros não podem. Um evento secreto também é marcado como "kept secret", então uma resposta de grupo é informada de quem o guarda. Os eventos não são copiados para os Facts da Library: eles são lidos do arquivo do Meanwhile a cada resposta, então não custam nada para manter e vão embora com o swipe. O painel "What fired" do prompt os lista como qualquer fato.

Se você desligar o Meanwhile, os eventos param de chegar às respostas na hora.

## O que os eventos mudam

Um evento pode ter efeitos, e com **Events change the world** ligado (está ligado enquanto o Meanwhile está ligado) eles contam. O relógio de uma front anda uma casa. Duas pessoas se aproximam, esfriam ou brigam, e as relações entre personagens do Dashboard acompanham; um lado que você definiu à mão continua seu. Alguém que se mudou fica no lugar novo na próxima passada, até que a história o mostre de novo. Uma pessoa tocada por um evento mantém o estado em que ele a deixou: quando você vai até ela, ou a nomeia na sua mensagem, a resposta sabe como ela está e o que causou aquilo (para um evento secreto, apenas que ela guarda algo para si). O World DM lê o que aconteceu fora de cena na sua próxima vez: ele atualiza os registros das pessoas que tocou e pode deixar a notícia chegar à cena por uma ligação, uma mensagem ou conversa. Nunca lhe contam um evento secreto.

O World DM e o Dashboard contam cada evento uma vez, na leitura que já fazem de todo modo, então não há chamada extra de modelo. Sob Everything o cartão lista os efeitos abaixo de cada evento e diz "counted at the next reading" enquanto um espera. Eventos anteriores a você ligar isto não são contados.

## Planos próprios fora de cena

Com **Own plans** ligado nas configurações do Dashboard ([[dashboard]]), uma passada pode mover o plano de alguém que está ausente. O app escolhe uma pessoa com um plano próprio em aberto e rola de 1 a 100: até 50 o próximo passo dá certo, até 75 encontra problema, acima disso nada resulta desta vez. O modelo escreve o passo como um dos eventos e diz o que a pessoa pretende fazer em seguida; o plano no Dashboard toma isso como seu novo próximo passo, e o relógio de um plano de longo prazo anda quando o passo deu certo. Um plano sobre o seu personagem nunca se move desse jeito. O registro mostra de quem era o plano, a rolagem e o resultado. O interruptor **People follow their own plans** desliga isso.

## Encontros fora de cena

Quando os eventos deixaram duas pessoas ausentes no mesmo lugar, o app escolhe um desses pares por passada e rola de 1 a 100: até 60 elas se encontram. O modelo escreve o encontro como um dos eventos, e notícias podem passar entre elas a partir de então. O registro mostra quem, onde, a rolagem e se elas se encontraram. O interruptor **People meet off screen** desliga isso.

## Acordos

"Virei amanhã às oito" é mantido. Com **People keep agreements** ligado (fica ligado enquanto o Meanwhile está ligado), o sensor do Dashboard anota quem combinou com quem, sobre o quê, onde e quando. Precisa de um dia ou uma hora que os dois lados aceitaram; "algum dia" e um desejo não são acordos. Quando o relógio da história chega lá, a resposta é informada do que acontece. O app rolou isso quando o acordo foi feito: até 70 a pessoa o cumpre no horário, até 85 ela se atrasa de 15 a 57 minutos, até 94 chega a notícia de que foi cancelado, acima disso ela esquece. Se a história pula muito além do horário, a resposta é informada de como foi. Não há chamada extra de modelo, e funciona com o World DM desligado. No modo rápido do sensor (**Fast: inside the story reply**) os acordos não são registrados.

A lista fica no Dashboard, em **Quests**, na caixa **Agreements**. **Call off** remove um, com Undo; **Show past** lista os anteriores com como cada um foi e sua rolagem. A rolagem de um que ainda espera não é mostrada, para não estragar a história. Um deslize na resposta onde eles combinaram desfaz o acordo.

## No diário do Dashboard

No Dashboard amplo, o **Journal** de um personagem tem uma seção **Off screen (Meanwhile)** com os eventos que aconteceram com aquele personagem, do mais novo para o mais antigo, conforme a configuração do cartão deixa mostrar: só onde e quando em Hints, o texto em Everything, e nada em Nothing. Ele só lê o arquivo do Meanwhile; não escreve nada no Dashboard, então vai embora com um swipe e não precisa de configuração extra. No celular o Journal não é mostrado.

## Rumores

Enquanto o Meanwhile está ligado, as pessoas também repassam o que ouviram. Um rumor começa a partir de um evento fora da tela ou de um fato que algumas pessoas guardam (um segredo no registro da história), contado por alguém que o conhece e não está na cena. Ele pode ser verdadeiro, deturpado (um detalhe alterado) ou falso. A cada repasse, uma pessoa que carrega um rumor pode contá-lo a alguém com quem tem vínculo (estiveram juntos em um evento, ou conhecem o mesmo fato), e no caminho ele pode mudar. Um rumor que ninguém repassa por um tempo se desvanece. A opção **Rumours spread** sob a opção Meanwhile desliga isso; ela fica ligada enquanto o Meanwhile está ligado.

Não custa nenhuma chamada extra: o app rola os dados para cada passo (os números estão no log) e a mesma chamada de modelo do repasse escreve as palavras. Se o modelo omitir as palavras que uma rolagem pediu, esse passo é deixado de fora e o log diz isso.

A lista **Rumours** do cartão segue a mesma configuração dos eventos: Hints mostra sobre quem é um rumor e quantos o ouviram; Everything mostra as palavras, se é verdadeiro, deturpado ou falso, quem contou a quem e o que cada um ouviu. Um rumor chega a uma resposta como boato para as pessoas que o carregam ("ouvido como um rumor, não sei se é verdade"); a resposta de um narrador também é contada quando ele é deturpado ou falso. Alguém que ouviu um rumor verdadeiro sobre um segredo agora suspeita dele (veja [[litopys]] "Suspicions and secrets").

## Letters with news

Com **Letters from cards** ligado (Characters > More), um personagem que está ausente e participou de um evento local ou público, ou carrega um rumor, pode lhe escrever uma carta curta sobre isso, com a própria voz (um rumor como fofoca). Aplicam-se os limites habituais das cartas. Um evento secreto nunca é escrito. Depois que a carta é escrita, seu personagem conta como sabendo disso naquele chat. Abrir a carta mostra-a inteira; seu **Reply in the chat** abre o chat com a carta citada na caixa de mensagem.

## News in Social

O app Social pode deixar um personagem criado a partir de um dos seus cartões de Roleplay contar ao seu fórum algo que aconteceu com ele fora da tela, ou um rumor que ouviu: Social, a aba **Life** do perfil, **Hears news from Roleplay**. O Roleplay mantém uma lista curta de notícias locais e públicas para ele (nunca um segredo); o Social a lê quando você permite que ele leia o Roleplay.

## Swipes e exclusões

Um evento, um novo boato e cada passo de um boato pertencem à resposta depois da qual aconteceram. Se você regenerar essa resposta, a nova versão é escrita sem o evento; se você fizer swipe ou excluir essa resposta, os eventos daquela passagem vão junto, da história também, e a próxima passagem lê a história de novo a partir da última resposta que ainda está lá.

Relacionado: [[world-dm]], [[dashboard]], [[litopys]]. Veja [[litopys]] "Who knows" para saber como os segredos são mostrados.
