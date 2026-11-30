<!-- source: 90f05f7c247e -->
# Agentes e a forja de agentes

Um agente é um pequeno auxiliar que você constrói a partir de cartões e fios. Ele lê parte do chat (antes ou depois de uma resposta, como você escolher), pode fazer ao modelo uma ou mais perguntas curtas, mantém suas próprias anotações e mostra algo: uma nota sob a resposta, botões para tocar, um medidor, um mapa ou uma dica para a próxima resposta. Exemplos: três próximos movimentos sugeridos, um medidor de tensão, um mapa dos lugares visitados. Esta página é para quem quer esses extras. A Ajuda tem três artigos sobre o editor: "Agent editor: how an agent works", "Agent editor: the cards" e "Agent editor: three ready agents".

## Do que um agente é feito

Um agente é dado, não código. No editor, ele é um quadro de **cartões** unidos por **fios**:

- um cartão **Input** diz o que o agente pode ler (a última resposta, o histórico do chat, o cartão do personagem, a persona, a nota do autor, fatos do Litopys, entradas do lorebook, a data e a contagem de dias da história). Uma fonte sem nada neste chat (nenhum cartão em um chat de grupo, nenhum fato registrado ainda) normalmente interrompe todo cartão que precisa dela; marque **Chats with nothing here still run** nessa fonte e ela chega como um texto vazio;
- cartões **Ask the model** fazem uma pergunta a um modelo e recebem a resposta como texto livre, sim ou não, ou alguns campos nomeados;
- cartões de lógica (um cartão If pode disparar somente quando sua resposta vira Yes, somente uma vez, ou com uma pausa depois de disparar, e suas regras podem perguntar se um valor mudou desde a última execução; o log de execução diz por que ele respondeu), e cartões que trabalham em código sem modelo: dados, escolher uma linha, recortar ou extrair texto;
- um cartão **Script**: algumas linhas de JavaScript que você escreve, `(input, seed)` na entrada e um objeto simples na saída, com entradas e saídas tipadas. Ele roda em uma caixa de areia do motor (sem relógio, sem internet, sem arquivos, cerca de meio segundo e 16 MB) e precisa de um motor a partir da versão 1.10.1; um motor mais antigo faz o agente falhar com uma mensagem simples;
- cartões para a **memória** do próprio agente (números, texto, sim/não, listas), mantida para cada chat e separada do Dashboard;
- um cartão **Output** que mostra um resultado: "A note under the reply", "Buttons to tap", um valor de estado, ou uma dica colocada no próximo prompt.

**Painéis** (medidores, contadores, tabelas, um quadro de peças) exibem o que o agente guarda; nada em um painel executa, e seus botões apenas colocam texto na caixa de mensagem.

Quando ele executa é definido por uma faixa. O arquivo do agente indica a faixa em que ele começa, e cada chat pode levá-lo para outra faixa (na aba Agents do chat, ou no quadro "Agent sets" do Canvas). As quatro faixas:

- **Before the reply**: a resposta espera pelo agente, e uma dica que ele deixa entra nessa mesma resposta. Mantenha-o em uma ou duas perguntas rápidas, porque a espera é somada a cada resposta. O interruptor Wait da linha do agente desliga a espera; o agente então roda ao lado da resposta.
- **Beside the reply**: roda ao mesmo tempo, não soma espera, e não pode colocar uma dica na resposta ao lado da qual roda (notas, botões e painéis funcionam).
- **After the reply**: a faixa usual para notas, rastreadores e medidores.
- **By hand**: roda somente quando você pressiona o botão de executar da sua linha.

Além da faixa, um agente pode rodar a cada N respostas, ou somente quando palavras escolhidas aparecem. As palavras são procuradas nas duas últimas mensagens, a menos que o agente diga outra coisa: a aba Agent tem "Look back this many messages" (de 1 a 50) assim que houver palavras definidas.

## Agentes prontos

Pressione "New agent" no quadro Agents do **Canvas** (o item **Agents** da barra lateral o abre). "Empty agent" cria um cartão Input e uma nota. "Start from a ready agent" oferece dez prontos para uso: Next moves, Pacing nudge, Story map, Scene recap, Territory board, Tension meter, Character growth (sugere como o personagem mudou, para a aba Memory do cartão; veja a página sobre memória), Repetition guard, Canon guard e Ledger (descritos abaixo). Em "Drafts" ficam os agentes que o Molfar escreveu no seu espaço de trabalho ("Drafts from Molfar").

### Agentes prontos em um chat novo

A etapa antes de começar um chat novo tem uma dobra, "Agents (optional)", com os mesmos agentes prontos. Nada nela fica ligado até você ligar. Abra-a e cada agente mostra uma frase sobre o que faz, uma estimativa do custo por execução ("no model calls" para um que roda em código), e "What it reads, changes and shows" com as mesmas linhas que a página de permissões lista. "Turn on the suggested three" escolhe Repetition guard, Next moves e Scene recap, os mais baratos que mostram algo de imediato. Abaixo da lista, o total para os que você ligou diz "about N calls and T tokens per reply". Pressionar Start instala os agentes que você ligou, permite exatamente as linhas que eles listaram e começa o chat com eles (junto com o conjunto que o chat teria de qualquer forma). Olhar a dobra não instala nem permite nada. Um agente que já está instalado é usado como está, nunca sobrescrito. Um que precisa de um motor mais novo que o seu diz isso e não pode ser ligado. Um chat de grupo não lista Character growth. A etapa abre sozinha uma vez para um jogador que tem um preset, nenhuma opção e nenhum conjunto de agentes, para que os agentes prontos sejam vistos; depois disso, abre somente quando há algo mais a escolher, como antes. Mude ou desligue os agentes mais tarde na aba **Agents** do chat.

### Repetition guard, Canon guard e Ledger

Três agentes prontos para problemas que as histórias longas encontram. Ative cada um por chat, como qualquer agente, e leia as permissões dele antes de permitir.

- **Repetition guard** impede que um modelo reutilize as próprias palavras. Depois de cada resposta, um script (sem chamada ao modelo, então não custa nada em um modelo gratuito) lê as últimas seis respostas do personagem e encontra expressões de três a cinco palavras que duas respostas compartilham, e inícios de frase usados três vezes. Coloca no máximo cinco expressões no próximo prompt: "Do not reuse these phrases from earlier replies: ..." (cerca de 40 a 80 tokens). Funciona com cirílico como com latino. Um chat sem repetições não recebe nenhuma dica. Lê o histórico do chat e executa código.
- **Canon guard** pega uma resposta que contradiz o cartão do personagem ou os fatos registrados pelo Litopys (aparência, nomes, lugares, coisas que alguém possui). A cada três respostas, lê as últimas três respostas, o cartão e até 30 fatos, e consulta o modelo uma vez. Quando encontra uma contradição, deixa uma nota sob a resposta, que termina com um lembrete para atualizar o fato no Litopys se a história realmente mudou, e um botão acima da caixa de mensagem que escreve "(OOC: ...)" com a correção; você decide se a envia. Nunca reescreve uma resposta nem altera um cartão ou um fato, e mostra cada problema uma só vez. Precisa de um chat de um só personagem com fatos do Litopys; sem um dos dois, não faz nada em silêncio.
- **Ledger** guarda os números de que vive um jogo de recursos: dinheiro, estoque, um tesouro com renda por dia, contagens regressivas ("chegada em 4 dias"). O modelo só informa o que mudou; um script faz todas as contas e avança os dias. Uma tabela fica em uma janela flutuante, e à próxima resposta são ditos os números verdadeiros para que ela não invente nenhum. Só números, nunca itens. Corrija um número você mesmo escrevendo (ledger: gold = 500) ou (ledger: remove gold) na sua mensagem; (ledger: timer Castle = 4) e (ledger: gold per day = 50) também funcionam. Consulta o modelo uma vez por resposta, mas só quando a resposta ou a sua mensagem contém um dígito, um número por extenso ou uma palavra de tempo (dia, semana, noite, manhã, em inglês, ucraniano e russo); uma resposta sem nenhum desses não custa nada, e os números continuam entrando no prompt. Até 12 linhas.

## O editor

As edições são salvas como rascunho um instante depois de você parar. Três abas: Card (o cartão selecionado), Agent (nome, quando executa, sua memória, painéis) e Try. Uma verificação mostra "Passes the check", o número de problemas e avisos, e "N model calls per run". Você não pode instalar com problemas pendentes. "Export as a file" salva um arquivo que você pode compartilhar. A janela "Install and manage agents..." do chat tem "Install an agent file" para trazer um.

### Opções do cartão If

Um cartão If responde Yes, No ou Unknown conforme suas regras, e sozinho diz Yes em toda execução enquanto as regras valerem. Sob as regras, **When it answers Yes** muda isso: "Every time" (o padrão), "Only when it turns Yes" (dispara na passagem de não-Yes para Yes, e de novo só depois que a resposta voltar atrás), ou "Only once in this chat". **Pause after it fires (runs)** pula essa quantidade de execuções do agente depois de um Yes, de 0 a 50. Uma execução é um turno do agente, então um agente que roda a cada terceira resposta faz uma pausa de 2 durar seis respostas. Uma regra também pode usar "changed since the last run": Yes quando o valor difere da última execução. No formulário, cada regra escolhe **What the rule reads**: um valor que você liga com um fio, um valor do Dashboard, o chat (número de mensagens, quem falou por último) ou um dado do World DM (Fate, Life ou Pacing: se ele colocou uma nota nesta resposta, e qual foi o resultado). Ler um dado exige a permissão "Read what the World DM’s dice said for the last reply", e isso só funciona para um agente que executa depois da resposta. Só um Yes é retido; No e Unknown ainda saem. O agente lembra isso por chat, e "start over" no agente esquece. A aba Try mostra por que um cartão respondeu (a regra, o valor que leu, o resultado) e, quando segurou um Yes, qual opção o segurou; o log do agente sob uma resposta mantém as mesmas linhas.

## Execução de teste

A aba Try executa um turno fictício sem tocar em nada. Você muda as entradas, e os fios no quadro mostram o que se move; sem modelo, cada cartão "Ask the model" usa uma resposta de exemplo que você pode editar. Em "A real chat", escolha um chat e "Fill from this chat" para carregar o que o agente de fato receberia. "Run with the model" então pergunta ao modelo real com a pergunta real: até N chamadas, tokens reais, e nada é salvo no chat ou no agente.

Um agente com um cartão Script que estoura o tempo três execuções seguidas em um chat fica em paz ali: a aba Agents diz que ele está pausado (cada execução dessas custaria os 2,5 segundos do script). Conserte o script e pressione **Run again**; uma execução que funciona encerra a pausa. As peças do quadro de território são botões: toque em uma e seu lugar vai para a caixa de mensagem (nada é enviado). Um cartão de lista também pode ser definido como "Change an entry, or add it if there is none", para que algo dito duas vezes não encha a lista.

## Instalar, permitir, ativar em um chat

1. Pressione "Install" ("Update" para uma cópia alterada de um agente instalado; use "Edit a copy" para mudar um).
2. Permita-o uma vez: "Review permissions", depois "Allow all" ou linha por linha. Ele executa quando todas as linhas estão ativas. Uma atualização que pede mais espera por uma nova permissão. Um cartão Script pede "Run its own small program"; a lista de permissões mostra o código dele ("Read the code") antes de você permitir, e se uma atualização mudar o código, a permissão é pedida de novo.
3. Adicione-o a um chat. No selo do cabeçalho do chat, abra a aba **Agents**: "In this chat" lista os agentes ativos, "Installed" lista os demais (escolha um para adicioná-lo). Um agente que ainda não é permitido mostra **Allow…** na linha dele: isso abre a caixa de diálogo de permissão imediatamente. Uma linha pode rodar de novo agora, ser removida ou parar a resposta que espera por ela. Um chat novo não tem agentes até você adicionar alguns ou escolher um conjunto.

Um **conjunto** é uma lista nomeada de agentes ("Save this chat's list as a set"; "Make default" o dá a chats novos). O quadro "Agent sets" do Canvas mostra o custo de cada conjunto em tempo e chamadas, e tem o interruptor "Agents' notes in chats" que oculta as notas de todos os agentes. O local do resultado de cada agente pode ser mudado na aba Agents do chat, entre os locais que lhe servem.

Cada cartão "Ask the model" é uma chamada por execução; o editor mostra o número. "Every Nth reply" divide o custo. A aba Agents também mostra o que os agentes de fato fizeram na resposta mais nova: quantos rodaram, quantas chamadas ao modelo, cerca de quantos tokens (quando o provedor informa) e quanto tempo o mais lento levou.

Qual modelo responde às perguntas de um agente: a escolha própria do agente para aquele papel (no cartão dele na planilha Agents), senão o **Model for all agents** (no topo da planilha Agents), senão o modelo do sensor do Dashboard, senão o do chat. A página de configurações *Helper models* mostra qual está em vigor.

**Lote.** Um cartão "Ask the model" tem uma palavra opcional **Batch with other agents**. Agentes que rodam na mesma passada, usam o mesmo modelo e têm a mesma palavra enviam suas perguntas como uma única requisição, o que economiza chamadas em um modelo com limite de taxa. Se a resposta do modelo não puder ser dividida nas partes certas, cada pergunta é feita por conta própria, então o pior caso é uma chamada extra. Deixe vazio (o padrão) para uma pergunta que nunca deve compartilhar. O lote ajuda mais quando os cartões leem o mesmo histórico; com entradas diferentes a economia é pequena, e um modelo de janela pequena pode não aceitar várias tarefas de uma vez.

**Quanto custa, antes de ligar.** A página de permissões e o cartão do agente na folha Agents mostram uma estimativa para uma execução: as chamadas e, aproximadamente, quantos tokens entram e, no máximo, quantos saem. A aba Agents acrescenta uma linha com o total por resposta para os agentes ligados no chat, com "Every Nth reply" já distribuído. Ela é lida dos arquivos dos agentes (o tamanho das perguntas, o que leem, os limites de resposta), não do seu chat, por isso diz "cerca de": os números reais dependem do chat e do modelo. Um agente que não consulta modelo diz isso.

**Onde fica uma dica.** Um cartão Output do tipo dica ("prompt-insert") tem "Position in the prompt": depois do histórico (o padrão, o fim da última mensagem do jogador), no início do prompt do sistema ou no fim dele. Uma dica no prompt do sistema pesa mais para o modelo, então mantenha-a curta. É a mesma permissão de qualquer dica.
