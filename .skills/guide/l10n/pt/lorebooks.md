<!-- source: bc29defb4783 -->
# Lorebooks

Um lorebook guarda notas curtas sobre um mundo: lugares, pessoas, regras, coisas. Cada nota é uma **entrada**, e ela entra no pedido ao modelo só quando o chat precisa dela. Leia esta página para construir um mundo ou para ver por que um personagem sabia algo.

Use-o para fatos estáveis que só importam quando surgem; [[memory]] o compara com o card, a Soul, o Litopys e o Data Bank.

## Onde ficam os livros

A seção **Lorebooks** lista todos os livros. O **+** acima da lista cria um livro vazio, um com Molfar, ou importa um arquivo; o funil mantém apenas livros globais, próprios, compartilhados ou não vinculados. Um livro aberto tem as abas **Entries**, **Rules** (suas configurações) e **Used by** (seus cards). Os livros de um card ficam na aba **Lorebook** do editor de cards; num chat, **Backstage** os abre por cima do chat.

**Saving.** Um livro é salvo como uma carta. Enquanto algo não estiver salvo, aparece uma barra na parte inferior com **Save changes**: uma barra para o livro inteiro, suas entradas e suas regras. **Show changes** lista cada entrada alterada, nova e excluída, com o que era e o que é agora, e **Put back** retorna apenas aquela. **Discard** descarta tudo, e **Bring them back** desfaz isso. Abrir outro livro ou sair pergunta antes. Export salva o livro armazenado, então também pergunta sobre alterações não salvas.

## Como um livro chega a um chat

Um chat lê, juntos:

- todo livro com o interruptor **Global** ligado;
- o livro próprio do card e os livros que ele vincula (aba **Lorebook**: "Add a book…", "New book", "Replace…", "Unlink");
- num grupo, os livros do próprio grupo (aba **Lore**) e os livros dos membros, conforme diz **Members' books**: "All members' books" (padrão), "Only the speaker's books" ou "None of the members' books";
- os livros da sua persona (a aba **Lorebooks** dela);
- o livro do mundo do chat, escrito pelo World DM ([[world-dm]]); ele não está na lista Lorebooks.

O quadro Prompt pode desligar um livro para um chat ([[canvas]]). Vários livros dividem um só espaço no prompt, e o maior **Scan depth** entre eles vale para todos. Um card exportado leva consigo o próprio livro, não os vinculados.

## Como uma entrada entra

1. **Varredura.** Antes de cada resposta, o app lê as mensagens mais recentes (**Scan depth**, 4 por padrão; as ocultas são puladas) e a mensagem que você envia. **Include names** acrescenta os nomes de quem fala; a nota do autor entra com o seu interruptor "Include in World Info scan".
2. **Chaves.** Uma entrada **When mentioned** dispara quando uma das suas chaves está nesse texto, como palavra inteira por padrão. Uma chave em ucraniano ou russo casa com todas as formas da sua palavra (palavras de três letras ou menos só como escritas), e um nome com maiúscula também casa no outro alfabeto: *Kael* encontra «Каел». Uma chave de várias palavras precisa delas lado a lado, na ordem.
3. **Condições.** Chaves secundárias, a chance, quem fala, a cena e os temporizadores ainda podem segurá-la ([[lorebook-entries]]).
4. Entradas **Always on** vão em toda resposta; entradas **By meaning** disparam quando o chat está próximo em sentido, com um modelo de embeddings ([[memory]]).
5. **Recursão.** Com **Recursive scan** ligado (padrão), o texto das entradas disparadas também é varrido, então uma entrada pode trazer outra.
6. **Espaço.** As entradas dividem um orçamento, cerca de um quarto do contexto do modelo. **Order** mais alto reivindica espaço primeiro; uma entrada que não cabe fica de fora, enquanto uma mais curta ainda pode caber. **Ignore budget** sempre entra.
7. **Colocação.** Cada entrada vai para a sua **Position**; dentro de um mesmo lugar, Order menor vem primeiro.

## Ver o que disparou

**What fired** (o menu **Story** do cabeçalho da conversa) mostra o que entrou na última resposta, o que foi segurado e por quê ([[memory]]). Num livro, **Test triggers** verifica uma mensagem colada ("Use chat" empresta os temporizadores e o card de um chat); **Active in the open chat**, no menu "More" da lista de livros, verifica o chat aberto. Os dois leem só as chaves e nunca sorteiam a chance.

## Importar, exportar, traduzir

A importação aceita os arquivos do próprio app e arquivos World Info do SillyTavern; entradas sem texto são puladas. A exportação (o ⋮ acima da lista, ou no livro) salva um livro, ou todos num zip, no formato do app com Global desligado. **Translate this lorebook** (o menu "More" do livro) mantém as chaves antigas ao lado das novas.

## O Molfar e os seus livros

**+**, **Create with Molfar** acima da lista de livros constrói um livro com você. O Molfar também pode adicionar, mudar e apagar entradas, criar um livro e vinculá-lo. Ele mostra essa mudança no chat dele e só grava quando você clica em **Apply**; para um livro compartilhado, o cartão diz quantos outros cards, grupos, personas e chats ela alcança. Desfazer também pergunta. O livro do mundo de um chat é editado na aba World. Um trabalho grande, como um mundo inteiro, ele pode escrever direto no arquivo; a resposta dele diz o que mudou. Veja [[characters]], [[vertep:molfar]].
