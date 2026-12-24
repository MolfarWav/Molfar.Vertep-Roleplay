<!-- source: d4d3ff4bfd39 -->
# Configurações de uma entrada de lorebook

Todas as configurações de uma entrada de lorebook e do seu livro, na ordem do editor, com o valor padrão. Use esta página quando uma entrada dispara demais, de menos ou no lugar errado; [[lorebooks]] explica o conjunto.

Abra uma entrada na aba **Entries** de um livro ("Add entry" cria uma); as mudanças ficam em um rascunho até você pressionar **Save changes** na parte de baixo (veja [[lorebooks]]); um ponto âmbar na lista marca uma entrada alterada. Na lista, o ícone indica o que faz uma entrada disparar: um raio (sempre ativa), uma mensagem (quando mencionada), um cérebro (por significado), uma marca vermelha (uma entrada com chave sem chaves, que nunca dispara; o chip **Needs attention** mostra apenas estas). A linha sob o título nomeia suas chaves. **Select several** muda muitas entradas de uma vez.

## O topo da entrada

- **Title** (não é enviado) e um interruptor de ligar e desligar.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: o texto que é enviado, com a contagem de tokens. Curto, concreto, um só assunto.
- **When it appears**: "Always on" (toda resposta; mantenha essas entradas poucas e curtas), "When mentioned" (o padrão: quando uma chave está no chat) ou "By meaning" (quando o chat recente está próximo em sentido; veja [[memory]]).
- **Keys**: digite uma palavra e depois Enter ou uma vírgula; uma forma base de uma palavra ucraniana ou russa basta. **regex keys** faz de toda chave uma expressão regular (uma chave escrita como `/pattern/` já é uma de qualquer jeito). Uma entrada "When mentioned" sem chaves nunca dispara.
- **Folder**: só arruma a lista, nunca muda quando a entrada dispara ([[memory]]).

## Para onde vai

- **Position** (padrão "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Sem nota do autor, as duas posições da nota entram na profundidade 4. Quando o preset não tem lugar para o lore do personagem, essas entradas se juntam ao fim do bloco de sistema.
- **Role** e **Depth**, só para "In chat at depth": system (padrão), user ou assistant; profundidade 4 por padrão, contada em mensagens a partir do fim (0 = depois da mais recente).
- **Order** (100): maior vai mais tarde no seu lugar e ganha o orçamento.
- **Ignore budget** (desligado): sempre inserida; ainda assim ocupa espaço.

## Só quando…

- **Secondary keys** com uma **Logic**: "and any of" (uma tem de estar lá, o padrão), "and all of", "but none of", "but not all of" (falha só quando todas estão lá). As chaves principais precisam acertar primeiro. Uma entrada que entrou "By meaning" ainda precisa das suas chaves secundárias.
- **Add condition**: até mais quatro blocos, cinco ao todo, cada um com a sua regra. Todos precisam valer. Exemplo: chaves *castelo*, "but none of" *ruínas*.
- **Chance** (100): a chance de ela disparar quando dispararia; sorteada uma vez por resposta.
- **Only these speakers**: dispara só quando um personagem escolhido fala a resposta; **Exclude them instead** quer dizer "nunca para eles".
- **Only speakers with these tags**: o mesmo, pelas tags do card.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (pedidos em segundo plano). Nenhuma marcada quer dizer todas. Uma nova versão de uma resposta conta como swipe e também como regenerate.

## Só nesta cena

**Place**, **Who is there**, **Time of day** e **Weather**, como o Dashboard os leu por último ([[memory]]).

## Segredo

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** e **Or they learn it when this happens**, ou **Start from a hidden trait** ([[memory]]).

## Quanto tempo fica

Contado em mensagens do chat.

- **Stays on once it has fired** (desligado): depois que as chaves acertaram uma vez neste chat, a entrada continua disparando pelo resto dele. Precisa de chaves. Cortar essa mensagem ou trocá-la com swipe encerra isso. Pula a chance e o cooldown, não o delay.
- **Sticky** (0): fica ligada por esse número de mensagens depois de disparar, sem novo sorteio da chance.
- **Cooldown** (0): depois de disparar, a entrada espera esse número de mensagens antes de poder disparar de novo; com Sticky, a espera começa quando o tempo de Sticky acaba. A sua mensagem e a resposta são duas mensagens, então Cooldown 3 pula a próxima resposta. Um swipe ou um regenerate da mesma resposta não conta como novo disparo. Exemplo: Sticky 3, Cooldown 5 mantém o clima de uma cena por três mensagens e depois descansa por cinco.
- **Delay** (0): não dispara até o chat ter esse número de mensagens.

## Grupos e cadeias

- **Group name**: de um grupo, só uma entrada dispara por rodada. Vírgulas colocam uma entrada em vários grupos.
- **Weight** (100): o vencedor é sorteado ao acaso, com este peso.
- **Group scoring** ("Book default", "On", "Off"): os membros cujas chaves mais acertam ficam no sorteio.
- **Prioritize in group**: vence o sorteio; entre várias, a de Order mais baixo. Um membro ainda em sticky ou que fica ligado vence todos.
- **Not triggered by other entries**: a recursão não pode dispará-la.
- **Does not trigger others**: o texto dela não é varrido em busca de mais chaves.
- **Waits for recursion level** (0 = desligado): dispara só a partir dessa rodada de recursão.

## Como as chaves casam

As três primeiras: "Book default", "On" ou "Off".

- **Case sensitive**: a chave precisa aparecer exatamente como escrita: sem formas da palavra, sem outro alfabeto, sem verificação de palavra inteira. As chaves regex ignoram isso: nunca diferenciam maiúsculas.
- **Whole words**: uma chave casa com uma palavra inteira, não com parte de uma mais longa.
- **Word forms**: chaves em ucraniano e russo casam com todas as formas; um nome com maiúscula de quatro letras ou mais também casa no outro alfabeto.
- **Scan depth** (0 = a do livro): quantas mensagens recentes esta entrada lê.
- **Also scan**: descrição, personalidade, cenário (do card que fala) e persona.
- **Automation id**: mantido para livros do SillyTavern; o Roleplay não o executa.

## A aba Rules do livro

### O que ele lê

- **Scan depth** (4): em quantas das mensagens mais recentes se busca.
- **Include names** (ligado): a varredura lê "Nome: texto", então um nome pode ser uma chave.
- **Whole words** (ligado), **Word forms** (ligado), **Case sensitive** (desligado): padrões para as suas entradas.
- "If too few entries fire": **Min activations** (0 = desligado) lê mais fundo no chat até que esse número dispare; **Min activations max depth** (0 = o chat inteiro) limita até onde.

### Quanto cabe

- **Context %** (25): o espaço começa num quarto do contexto do modelo, menos o tamanho da resposta. Um número maior o aumenta; um menor não o diminui.
- **Budget cap** (0 = nenhum): um limite rígido, em caracteres (cerca de quatro por token).
- **Overflow alert**: mantido, mas ainda não mostra aviso; What fired lista o que o orçamento cortou.

### Ordem e cadeias

- **Insertion strategy**: "Character first" (padrão: os livros dos cards do chat reivindicam espaço primeiro e vêm primeiro), "Global first" ou "Evenly" (só Order conta).
- **Group scoring** (desligado): o padrão para as suas entradas.
- **Recursive scan** (ligado): o texto das entradas disparadas é varrido em busca de mais chaves.
- **Max recursion** (2): rodadas de varredura ao todo, a primeira incluída, então 2 deixa entradas dispararem entradas uma vez; 0 quer dizer 3.

### Texto de moldura

- **Format template** (vazio: as entradas entram como estão): envolve cada entrada do livro; `{{original}}` marca o texto da entrada. "Use default" define `[Relevant lore: {{original}}]`.

Os limites de "By meaning" (quantas, quão próximas) não têm controle aqui; veja [[memory]].
