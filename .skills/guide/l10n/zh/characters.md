<!-- source: ecb59ea309db -->
# 角色、人设与群组

你游玩的一切都存在于四个板块中：角色、群组、人设和市场。本页说明各自的用途；帮助文章*你的角色*、*卡片编辑器标签页*和*角色群组*有详细说明。

## 游玩或创建

在桌面端，**Play** 会打开你的角色和人设图库、群组列表、已保存的聊天和市场。使用 **Create → New character** 开始创建角色：**From an idea**、**From my notes** 和 **From a picture** 用模型构建一个，**Write it myself** 打开一张空白卡片，**Import a card** 从其他应用导入 PNG 或 JSON 卡片。角色页面和 Home 上的 **New character** 按钮会打开相同的选择。**Create → New persona** 让你自己撰写、参加简短访谈或导入文件；它会在你所在的位置打开，人设图库中的 **New persona** 按钮会打开同一个弹窗。

## 用模型创建的角色

**New character** 显示五种开始方式。三种会请模型来做，并说明花费：**From an idea**（一句话）、**From my notes**（你粘贴、拖入或从 .txt 或 .md 文件打开的文本；你写的内容会保留，只填补空缺）和 **From a picture**（Vision 模型说出它看到的内容，你修改文字，角色就根据这些文字创建；图片会成为头像）。没有 Vision 模型时，你自己描述图片。另外两种，**Write it myself** 和 **Import a card**，什么都不问。

然后是三个步骤，显示在窗口顶部：**Idea**、**Concepts**、**Card**。按一个步骤可以回到那里。来回切换不花任何费用；会请模型的按钮会说明需要调用几次。

1. **Idea。** 写下想法、笔记或描述图片的文字。在 **Keep exactly** 下固定必须保留的事实，比如名字或年龄。**A wish** 给出一个方向（更黑暗、更有趣）。在 **Models** 下，你可以给想法和写作分别指定模型；留空表示使用 Models 中 Character 写作所用的模型。按 **Show concepts**。
2. **Concepts。** 三个不同的方案，并排显示（手机上一次一个）。每个都显示角色在对抗什么，以及第一个场景。**Another** 在该位置生成一个新的，旁边的箭头可以把前一个带回来。**Three new** 对三个全部重新生成。点按一个特征，让它在之后的每个版本中保留。回答快速问题，选择一个答案或用自己的话，来引导卡片。在下方选择 **Size**：**Quick** 只写卡片，**Full** 增加示例对话，**Deep** 还会增加一个 lorebook 和第二个开场。**Closeness and sex** 默认关闭，且绝不会提供给 18 岁以下的角色。然后按 **Write**。
3. **Card。** 卡片的各个部分列在左侧（手机上上下排列；按一个部分即可打开）。此时还没有保存任何内容，每个部分都可以手动修改。

各部分：

- **Who she is**（他、他们）：名字、标签和 Profile。
- **Summary**：聊天时读取的文字，代替 Profile 中的列表。
- **You and the character**：你对它们来说是谁、它们多了解你、它们如何遇见你，以及什么让它们更亲近或更疏远。Soul 从这里开始；它的自动评分会保留你的选择，并填补其余部分。
- **People around them**：每个人都包含他们对角色来说是谁、角色对他们来说是谁，以及他们之间现在的真实情况。它们会进入 Profile 的 Relationships，两个方向都会进入 Relations 标签页。
- **First message**，连同场景，以及 **Example dialogue**。
- **Lorebook**、**Portrait** 和 **Second opening** 是可选的：加号标记尚未存在的部分。

**Redo only this part** 重新写一个部分，如果你输入了愿望就带上它，消耗一次调用。**The version before** 带回之前的内容。**Keep as is** 锁定一个部分：新的调用会逐字保留它，即使你重写整张卡片也一样。如果你返回、做了修改并按 **Write again**，之前的卡片会保留：按 **The card before** 在两者之间切换。

卡片旁边的 **Checked for you** 不需要模型。当你在 **Keep exactly** 中保留的内容在卡片或 Summary 中缺失时，当年龄在两个地方不一致时（**Show both places** 会把它们并排显示），当示例对话比卡片旧时，以及当你已经有一张同名卡片时，它会告诉你。

**Save and start chat** 立即打开聊天，**Save and open editor** 打开卡片。在你按下其中之一之前，不会作为角色保存任何内容。如果你更早关闭窗口，未完成的角色会保存在此浏览器中，正在写作的模型会继续。**New character** 随后会把它显示在最上面，带有 **Continue** 和 **Discard**。只保留一个未完成的角色；新的会取代它，但会先问一下。

## 整理编辑器

在角色名旁边的 **Actions** 中打开并选择 **Arrange the blocks**。拖动桌面标签页，或选中一个并用箭头移动。**Pin tab** 会将其保持在未固定标签页之前。**Tabs on side** 会将标签页放在编辑器旁边。每个标签页都由可移动和调整大小的区块组成：Core 下是立绘、名字和标签、描述和问候语；Profile 下是表单的每个部分；Soul、Memory、Relations、Sprites 及其他下是各自的组成部分。每个部分保留自己的布局。**Accordion** 为区块提供可折叠的标题。**Default** 会恢复标签页和区块布局，而不改变角色。**Done** 结束排列。

## 卡片

卡片就是一个角色：描述、性格、场景和第一条消息。写入 `group: Guild of Ravens` 或 `faction: Guild of Ravens` 的标签也会把卡片中的角色加入该群组，因此告诉群组的记忆事实他们也会知道（[[litopys]]）。角色板块以网格或列表显示你的卡片，带有搜索、文件夹和收藏（星标）。**Filter** 包含标签（可在其中搜索）、创建者、排序和 **Manage tags**；你选中的项会显示在按钮旁边，每项都带一个 × 可将其移除。每张卡片上带消息的圆角按钮会与该角色开始新聊天。每个名字下方显示卡片的昵称（如果不同）和创建者；搜索可以按名称、昵称、创建者、标签或描述查找卡片，Filter 中的 Creator 会保留某位作者的卡片。打开卡片即可编辑：顶部是它的名称、以 token 计的大小（点击可打开 token 报告）、它的聊天、**Actions** 和大号的 **Chat** 按钮。**Actions** 包含 Translate、Versions、Token report、Duplicate、Export、Copy the id、Arrange the blocks 和 Delete。"N chats" 会打开它所在的聊天列表（自己的和群组的），点击即可打开每个聊天，"All in Chats" 会在 Chats 中显示它们。Chats 是一个书架，每个角色或群组各有一个封面：点击封面查看它的聊天，或按图片上的圆形按钮继续你最近写过内容的最新聊天。你还没写过任何内容的聊天会保留在该窗口的 **Not started (N)** 下，并带有一个全部删除的按钮。**New chat** 会打开一个带搜索和标签的角色选择器。那里的 **Filter** 包含排序、Character 和 Persona 菜单以及 New chat folder。编辑会保留在草稿中，直到点击 "Save changes"；带着未保存的编辑离开时会先询问。

内置代理 Molfar 可以在不读取整个文件的情况下，只修改卡片、其习惯或某个 lorebook 中的一处：一个字段、新增或删除的 lorebook 条目、一本新书、与某本书的链接、再加一个角色或灵魂、一张图库图片或一个立绘。它会在聊天中向你展示确切的改动，只有在你按下 Apply、并且期间没有任何变化时才会写入；它也可以撤销改动，同样需要你同意。已填写的字段或你已接受的习惯，只有在你要求时才会被替换；Molfar 添加的习惯会在 Memory 标签中等待你同意。如果某本书是共享的，Molfar 会说明这次改动会影响哪些卡片、群组、人设和聊天。

编辑器有六个标签页：

- **Core**：卡片文本、场景和问候语（**Scenario** 区块位于 **First message** 上方，见下文“场景”），以及作为其第二部分的示例对话。当卡片有创建者备注时，它们会先显示，使用作者的 Markdown 和 CSS（保留在该面板内）以及作者姓名渲染；如果它们会剧透故事，可以折叠起来，卡片会在这台设备上记住这一点。带有多种语言备注的卡片会显示一行语言选项。在名称下方，**Nickname**（卡片 v3）是聊天中对角色的称呼，也是 {{char}} 读取的内容，因此名称本身可以描述卡片的构思。Roleplay 设置 > 聊天行为，在 **More** 下，"Nickname only in {{char}}" 会在聊天中保留卡片名称，并仅对 {{char}} 使用昵称。
- **Profile**：将同一段描述拆分为结构化字段（身份、外貌、目标）。每次保存都会把它们写回卡片文本。旁白卡片可以在这里描述整个角色阵容。见下方的“Profile 标签页”。
- **Soul**：角色如何回应你，以及习惯。见 [[soul]]。
- **Memory**：角色记得的已结束聊天。见 [[memory]]。
- **Lorebook**：链接到此卡片的书。
- **Look & voice**：精灵图（见 [[sprites]]）、画廊、带叙述者卡片声音的颜色、朗读声音。
- **Advanced**：性格、此卡片的提示词、创建者和版本，以及正则。**Depth prompt** 是一段简短的常驻说明，在与此卡片的每次聊天中都会插入聊天记录中，位于从末尾数 **@ depth** 条消息处；导入的卡片可能自带一条。在群聊中，发送的是当前发言角色的说明；当所有卡片都在提示词中时，则发送所有人的说明。群聊可以有自己的说明：**Author's note** 窗口的 **Fine settings**。Prompt board 可以为单个聊天关闭这些说明（[[canvas]]）。

一张卡片可以同时扮演多个角色（旁白或游戏主持人）。在 Colors 下，"Voices" 为每个说话者赋予自己的颜色。如果你没有列出任何声音，聊天会替你完成：一张包含多个角色的卡片（每个角色对应一个命名的段落）会自动为每个角色的台词着色，各用不同颜色，并随聊天保存。在其他任何聊天中，打开聊天菜单 "Voice colors" 并打开开关；"Spread colors" 会为你尚未挑选的每个人分配不同颜色。这需要 Relationship 仪表盘，它提供角色列表。当声音被上色时，台词会取说话者的颜色：开头的名字（"Rhea:"）、说话动词旁边的名字（"— 不，— Esh 说"），或指向同一回复中先前提到的、该性别唯一角色的她或他（"— 好吧，— 她说"）。不在列表中的说话者（仅在故事中出现的路人）会获得自己的颜色，每次都相同，并与已用颜色保持距离。完全没有任何名字的人（"— 坐下，— 戴眼镜的女人看着 Natsumi 说"）保留主题的颜色：叙述后面出现的名字不会把它的颜色借给此人。不提及任何人的台词保留上一位说话者的颜色；在有人被提及之前，保持主题的颜色。如果故事用与卡片不同的名字称呼角色（卡片是"Aphrodite"，故事里说"Ada"），聊天可能会列出两个人并分别着色。将二者合并的两种方法：在 Relationship 仪表盘中打开角色菜单并选择"Same person as..."，或在卡片中添加一行"Also called: Ada"，使该名字从第一条回复起就被识别。句中引号里的短词（"称之为«背叛»然后离开"）被视为术语而非说话，不会着色。要查看某句台词为何获得该颜色，打开聊天菜单，"Voice colors"，并打开"Show who speaks and why"：每个引号后的小标记会注明说话者和规则。

## 场景

场景说明故事从何时何地开始。它位于 Core 中，在 **First message** 上方。如果你自己调整过编辑器布局，你的顺序会保持不变。

**Where it goes** 选择文本在提示词中的发送位置。**Where the preset puts it** 是通常的选择。**Before the system prompt** 将其放在最开头，**After the system prompt** 紧接在聊天的第一条消息上方，**Inside the chat history** 将其放在消息之间，配合 **Messages from the end** 和 **Sent as**（System、You 或 Character）。群聊始终遵循预设。

**Fill it** 为你撰写一个场景，若已有场景则显示 **Write another**。说明它应该关于什么，或留空。它会与第一条消息保持一致，并使用 Profile 标签页中“Models”里的文本模型。你会得到一个可以编辑的提议，然后选择 **Use it**（或 **Replace the scenario**）、**Add as a variant** 或 **Dismiss**。在你选择之前卡片不会改变。

## 示例对话

几行示例台词比描述更能教会模型一个角色的语气。它们位于 Core 中，在 **Example dialogue** 下方（桌面端有独立标签页），每个场景另起一行 `<START>`。**Fill it** 会为你撰写它们：它读取整张卡片并提出四个短场景，一个平静时刻、一个承受压力、一个措手不及，以及一段与别人的交谈，若卡片提到了某个人，就用那个人。取消勾选你不需要的场景，编辑文本，或按 **Another** 获取某个场景的不同版本；其他场景保持你留下的样子。在你选择之前不会有任何改动：空字段采用 **Use these**；当字段已有文本时，**Add below** 保留该文本，**Replace** 用场景替换它，通知中的 **Undo** 会撤销该选择。按钮上的数字是该字段将容纳多少 token，而它们都会随每次回复一起发送，所以几个短场景比很多场景更好。如果某个场景引入了卡片没有提到的人，会有一行说明。如果你离开卡片，提议会等你回来。它使用 Profile 标签页中“Models”里的文本模型。

## Profile 标签页

该标签页是一个表单，用于写入卡片的 Description 和 Personality，也就是聊天所读取的内容。打开时有一行文字说明这一点，其下方是 "Free write" 开关：开启 Free write 后，你自己撰写 Description 和 Personality，字段不再改动它们（它们会被保留，但聊天看不到）。接受 "Structure it" 会重新关闭 Free write。

除 Identity 和 Notes 外，每个部分都有一个 "In chats" 开关。关闭的部分保留其字段但不写入任何文本，因此聊天看不到它，每个聊天携带的 token 也更少；"Fill empty" 也会跳过它。Trauma、Circles 和 Cognition 初始为关闭，直到你开启或填写它们；Closeness 和 Sexuality 这两个 Intimacy 的组成部分，在你开启之前也保持关闭。

**Summary** 位于 Personality 部分的底部。它上面的列表（Strengths、Flaws、Traits 等）容易填写和浏览，但模型倾向于把简短标签当作指令，从而丢失角色的疑虑。Summary 是用平实散文描述的同一个角色，并取代这些列表："Chats get" 会发送 "Lists" 或 "Summary"，绝不会同时发送，并显示各自的大小。"Write Summary" 会根据列表和卡片的原始文本撰写它，Versions 会保留第一次 "Structure it" 之前的原始文本；你可以编辑提议，然后按 "Use this" 或 "Discard"。你也可以手动编写。当聊天使用 Summary 时，列表会保留为你的笔记：在你更改其中一项后，会有一行提示重写文本或确认它仍然适用。"Also covers Cognition" 和 "Also covers Behaviors" 会把那些部分纳入散文，之后它们就不会单独发送；Speech 始终会发送。当一个故事改变了角色（“How they changed”，Memory 标签页）时，那个故事会得到带有已更改句子的 Summary，而这里的文本保持你编写时的原样；它下面有一行说明在多少个故事中读起来不同，“Open Memory”会带你到那里。叙述者卡片的每个角色都有自己的 Summary；人设没有。一个良好的顺序是 "Structure it"，然后 "Fill empty"，再 "Write Summary"。

**Cognition** 紧接在 Personality 之后：角色从亲身经历中知道什么（他们处理过的具体情境，以及对他们来说仍然陌生的事物）、他们如何看待自己、他们的盲点（这种看法与他们的行为在哪里出现分歧；除非卡片提供了依据，否则留空）以及他们如何思考（他们会注意到什么以及如何判断）。它会写入 Personality，紧跟在特质列表之后。卡片的每个角色都有它，叙述者卡片中添加的角色也有；人设没有。开启它并按下它的 "Fill empty" 可获得一份建议供你审阅，或者让 "Structure it" 采用卡片已经写出的内容。

**Intimacy** 面向成年角色，分为两部分，各自有独立的 "In chats" 开关和 "Fill empty"。**Closeness** 描述角色如何经历触碰、温柔与信任：Touch（拥抱、个人空间）、Affection（他们如何表达爱意、一个吻对他们意味着什么）、Letting someone in（节奏、什么能赢得信任、什么让他们退缩）、Treasures in closeness 和 After closeness。**Sexuality** 是关于性的部分，字段与之前相同。你可以只用前者而不用后者，写一段没有任何露骨内容的恋爱故事。底部是 **Intimacy Summary**：两部分合成一段平实的文本，说明什么取决于谁以及为什么。它的工作方式与 Personality 的 Summary 相同："Chats get" 只发送 "Fields" 或 "Summary"，绝不会同时发送，"Write Summary" 根据你填写的字段提议一段文本，"Covers Closeness" 和 "Covers Sexuality" 选择哪些内容纳入其中；未被覆盖的部分会单独发送。如果你关闭了文本所覆盖的某个部分，在你重写文本之前，聊天会收到另一部分的字段。故事对它的改变方式与第一个 Summary 相同。人设只有 Sexuality。

一些旧字段已停用：Scent、Quirks、Habits、Body language、Motivations 和 Under stress。已填写其中一项的卡片会保留它，仍然在文本中，并有一行说明它现在属于哪里（Motivations 在 Goals 中，Under stress 在 Soul 的 coping 中，其他在 Speech、Socially、Background 或 Notes 中）；空字段会被隐藏，且没有按钮会再次填写它。Litopys 从你的聊天中学到的 Habits 是另一回事，会保留（[[litopys]]）。

"Models" 面板下方有三个按钮，每个按钮下方写着它使用的模型：

- "Structure it" 将卡片文本整理到字段中。它会分段读取一张长卡片。
- "Fill empty" 仅为空字段提议值。肖像只会随 Appearance 字段一起发送到图片模型；其他所有内容都发送到文本模型，不带图片。同时请求两者是两次调用和一个待审阅的提议。对于超过模型窗口的卡片，它会读取与所填字段相关的部分（用于特质、恐惧和目标的 Personality 文本，用于外貌和背景的 Description），提议中会说明它读取了卡片的多少内容。
- "Read from picture" 根据肖像或你附加的图片重写 Appearance 字段。除非你取消勾选，"Rewrite fields that are already filled" 默认勾选，窗口会记住你的选择。

"Models" 保存此卡片的两项选择，随 "Save changes" 一起保存：文本模型（Structure it、Fill empty、Soul 评分）和 "Reading the portrait"。"Don't send the portrait" 使 Fill empty 仅使用文本；Read from picture 仍然有效。每张卡片的全局选择在 **Game setup → Models** 中的 "Character writing"。

**保存。** 卡片编辑器和人设页面会把你的修改保留在草稿中。只要有内容未保存，底部就会显示一条栏：有多少处更改、**Show changes**、**Discard** 和大的 **Save changes**。"Show changes" 会列出每个更改过的字段及其原值和现值；**Put back** 只还原该字段。更改过的字段还会带有琥珀色边框和 "changed" 字样，其标签页上会有一个琥珀色圆点（Soul 标签页上的紫色圆点则是另一回事：灵魂尚未评分，或有提议在等待）。丢弃后，该栏会提供 **Bring them back**，直到你下次编辑。带着未保存的更改离开时，会询问是保存、丢弃还是继续编辑；Export 和 Duplicate 也会询问，因为它们使用的是已保存的版本。卡片的 lorebook 以及人设的 lorebook、画廊和记忆会立即保存，不经过该栏。

**角色的初始服装。** 在 Profile 标签页的个人资料字段下方，会显示角色在新聊天开始时所穿服装的形象。快捷方法：用一行写出服装（"black coat, white shirt, boots"），然后按 **Dress**；每件物品会自动归位，按 **Undo** 可以撤销。或者按某个部位（例如 Footwear），输入物品名称后按 **Done**；按 **Take off** 可以移除。形状和颜色由文字决定，你也可以在字段下方选择其他形状。没有指定颜色的物品会显示为灰色。这些文字支持英语、乌克兰语和俄语；如果用其他语言，请按相应部位并自行选择形状。头发、妆容、印记和内衣是下方的小按钮。**Take all off** 会清空所有内容。如果描述中有 "Attire:" 行，形象会以该行为准，描述本身不会改变。保存卡片即可保留服装。

**关系。** **Relations** 标签页位于 Profile 和 Soul 旁边（在手机上它位于 **Profile** 列表中），显示与 Dashboard 相同的图和列表，但针对的是这张卡：当**新对话**开始时，它的角色彼此之间是什么立场。其中的人物来自 Profile（卡自身的角色、叙事者卡的每个添加角色，以及 Relationships 行中的每个名字）和卡的 lorebook：若卡自身的文本用到了某个关于人物的条目（它说明年龄或描述人物，且不在地点文件夹中）的标题，该条目会自行出现在图上，其他任何条目都可以从列表中添加；你也可以直接输入名字。打开一对关系可查看双方，并**编辑**其中一方：亲密度（Stranger 到 Confidant）、感觉（Cold、Cool、Neutral、Warm、Close）以及纽带（sibling、rival、boss 等）；每一项都是可选的，双向纽带也会写到另一方上。仅由 Profile 声明的关系对（其 Relationships 行）会标记为 **From the Profile**；在标签页中保存一方会将其保留在卡上，而 Profile 保持原样。冷淡的感觉会让一对关系停留在 Acquaintance 以下，而从 Acquaintance 起的亲密度需要足够温暖的感觉，这与 Dashboard 遵循的规则相同。它是静态的：对话的 Dashboard 只会在双方都在其上、且这对关系还没有边时复制一次（[[dashboard]]），之后便自行跟随故事发展；此处的更改只会影响新对话。角色对你的感受属于 Soul 标签页。以相同字词写成的两种形式（“Yu Ji-eun”和“Ji-eun Yu”）属于同一个节点，玩家永远不是节点。**Remove** 会将任何人从图上移除，也包括 Profile 或 lorebook 提到的人物：他们的关系对会被移除，新对话也不会再与他们建立关系对；**Bring back** 会让他们重新出现在图上。**Suggest from text** 会让卡自身任务所用的模型（Models）阅读这张卡及其 lorebook 中提到其人物的条目，并提出关系对，也包括尚未出现在图上的 lorebook 人物（此类提议会显示 **Adds to the graph**）；每条提议都会显示它所依据的文本原文。勾选要保留的提议并按 **Keep**，然后保存更改。你在标签页中设定的方向不会再被提议；会替换 Profile 行的方向初始时不会勾选。已禁用和秘密的 lorebook 条目不会被发送。过长的卡会分段读取。群组卡和 personas 没有这个标签页；Profile 的 Relationships 部分会链接到它。

## 人设

人设就是你：名字、代词、描述、头像。只要提示词中提到用户，模型就会看到它。"Use this persona" 使其成为你的默认人设，并将当前打开的聊天切换为它。人设页面上的修改会在你按下底部的 **Save changes** 时保存，和卡片一样。右上角的 **Actions** 包含 Duplicate、Export、Usage 和 Delete。人设可以携带自己的 lorebook，也可以锁定到选定的角色，这样与他们开始的新聊天会以它开场。人设的 Lorebooks 标签页列出它携带的书（打开一本、取消链接、从可搜索的列表中添加更多，或新建一本）。人设可以拥有自己的书（在空标签页上点击 "New book" 创建，"Replace" 替换它）：它随人设文件一起保存，因此 Export 和 Backup 会携带它，在另一台设备上导入该文件时会将其恢复并保持链接。仅链接的书留在该设备的库中；书缺失的链接会显示为 "Not in your library" 行，你可以将其移除。Personas 屏幕上的 Import 可以从其他应用导入一个人设（一个名字和一段描述）、多个人设的备份，或一个 `{ name: description }` 列表；引用了你尚未导入的书的人设仍会被导入，并注明缺少哪些书。

## 群组

一个群组可将多个角色置于同一聊天中。"New group"打开一个选择器（搜索、收藏、标签、发言顺序）；"Next"创建群组并打开其编辑器，在此处"Start chat"开始首次聊天。编辑器包含Overview、Members、Scene、Turns、Direction、Lore和Chats选项卡。Direction选项卡和群组聊天中的输入栏在[[direction]]中有详细说明。Turns选项卡决定谁将回复：Narrator（一次回复代表所有人发言）或Each in turn。新群组默认以Narrator模式开始。

**Members answer each other.** 在 Each in turn 且 "Who answers" 设置为 Natural 时，当你发送空消息或场景自行继续时，被另一个成员点名（“Bob，你去哪儿了？”）的成员会更常被选中。你自己点名的成员总是会回答，即使是在他们自己的回复之后。设置 **Members answer each other**（Turns 标签页，或某个聊天中消息框上方的 Turns 按钮）会更进一步：该成员会立即回答，无需等待你。选择 **One reply** 或连续 **Up to two**；每次都是一次额外的模型调用，默认关闭。以转向你结尾的回复不会触发回答，对已静音成员或 Direction 表示不在场景中的人也不会。为什么某个成员获得了回合，会写在消息菜单的 **Generation data** 中："Why this member"。

Turns 标签页还有 **How they talk**：**Interruptions**（成员会插话、互相抢话，或在符合其性格时忽略问题）、**Own goals**（当计划违背他们的本性时，成员会反对、讨价还价或拒绝，即使这会与你产生紧张关系）和 **Draw in quiet members**（沉默了一段时间的人会获得更多回答机会，旁白场景也会被要求把他们带入）。前两项为 Off、Can 或 Should：Can 在符合场景时允许，Should 则期望如此，如果每条回复都变成争吵，就回到 Can。新群组以 Can 和 Draw in 开启；旧群组在你开启之前保持全部关闭。聊天自身的 Turns 按钮可以仅为一个聊天更改它们，而群组的 New chat 步骤在 **Style of replies** 下的 **How they talk** 中也有同样的三项（在你更改其中一项之前显示为关闭，并显示 "group default"），因此聊天可以以自己的设置开始。在 Members 标签页中，打开成员的 "In this group" 部分，给他们一个仅此群组使用的 **voice**：最多两种说话习惯（说话断断续续、从不提问）和最多五句示例台词。几句话比形容词更能教会节奏，不同角色对同一消息应有不同回应。

群组不是卡片：删除群组会删除其聊天，但绝不会删除其成员。没有自己颜色的成员会自动获得不同颜色。

## 获取卡片

- "Import card" 接受 PNG 或 JSON 文件，一个或多个，以及指向 Chub、RisuRealm、CharaVault、Botbooru 或直接文件的链接。
- **From JanitorAI**（Characters 的 ⋯ 菜单中的 Import；粘贴到 "Import from a link" 或 Marketplace 里的 JanitorAI 链接会打开同一个窗口）让该网站把角色发送给 Vertep，就像 Vertep 是你的 AI 模型一样。它适用于页面上写着 "Proxy allowed" 的角色；其他角色不会到达。按 **Get the address**，把三个值粘贴到 JanitorAI 上聊天的 API Settings 中，然后发送任意一条短消息。角色会出现在窗口中：检查文本，输入你在 JanitorAI 上使用的名字，让它重新变成 {{user}}，添加图片（在角色页面上复制并在窗口中按 Ctrl+V，或拖入文件；该网站不会发送图片），然后导入。之后在 Profile 标签页上 **Structure it** 会把文本整理进各个字段。它需要管理员账号。该地址只在窗口打开期间有效，最多 30 分钟。在运行 Vertep 的电脑上的浏览器中，角色会直接到达它那里。从其他设备，或者如果 JanitorAI 显示 "Failed to fetch"，窗口可以改用互联网地址（**Get an internet address**）：这需要 Vertep 电脑上装有免费程序 `cloudflared`（窗口会显示如何安装），角色的文本随后会经过 Cloudflare。lorebook 不会完整传来：JanitorAI 只发送聊天中的词语唤醒的条目，而且不带它们的关键词。在消息中提到角色世界里的人名或地名；窗口打开时，在同一聊天中再发一条消息会带来更多。它们会成为卡片自己的 lorebook。Vertep 会为每个条目命名，并根据其内容给出关键词；在窗口中检查它们。有关键词的条目只有在聊天提到某个词时才会唤醒，没有关键词的条目则始终启用。导入后，在消息中 **Tidy the lorebook with Molfar** 会请 Molfar 整理这本书；他会先展示一个计划。在导入前可以合并、拆分（用一行 `---`）或删除条目。
- 市场会同时搜索多个来源；打开结果可在导入前阅读完整卡片。每个来源有自己的排序（Trending 是其中之一）和成人内容过滤器，你设置的过滤器会显示为带 × 的标签，有些需要手动下载。
- 从链接导入的卡片会在 **Source**（Advanced 标签页，位于 Creator 和 Version 旁边）中保留该链接，每行一个条目；你也可以添加自己的。
- **Actions**、**Export** 写出一个内含卡片的 PNG、带有其图片的 CHARX，或纯 JSON。
- Home 上（以及 Lorebooks 中）的 "With Molfar" 会请 Molfar 与你一起起草卡片或 lorebook。见 [[vertep:molfar]]。

## 来自卡片的信

一张你很久没玩的卡片可以用自己的口吻给你写一封短信。信会以绿色 Letter 的形式到达收件箱（Home 的 "Waiting on you"、侧栏中的收件箱按钮）。打开它会在一个阅读器中显示整封信：谁写的、什么时候、为什么。已读的信会离开计数，但仍留在收件箱中，显示为灰色并标记为 Read，直到你将其关闭。在阅读器中，**Reply in the chat** 会打开旧聊天（或 **Reply in a new chat** 会与该卡片开始一个新聊天），并在消息框中引用该信，供你在信下回复；在你发送之前不会发出任何内容，而这封信也就完成了。来自没有 Soul 的卡片的信还会有 **Open the Soul tab**。**Dismiss** 会删除这封信，**Stop letters** 会停止该卡片写信。信绝不会自行写入聊天，也绝不会虚构事件。

它**在你开启之前是关闭的**。关闭期间，一张绿色卡片 "Let your characters write to you" 会显示在 Home 的 "Waiting on you" 和收件箱中：**Turn on** 立即开启，**Not now** 永久隐藏该卡片。各项数值（闲置天数、每天信件数、同一卡片两封信之间的天数、写作模型）和你停止的卡片在 Characters、More、Letters from cards 中。应用打开时每隔几小时检查一次信件：闲置 14 天的聊天、14 天未玩的卡片，以及没有 Soul 的已玩卡片（一次）。如果写作模型连续三次检查失败（或未设置），收件箱会显示红色的 "Letters" 失败及原因，Open 会带你到 Letters 设置；收到一封信、更换模型或关闭信件都会清除它。

## 为没有头像的卡片绘制肖像

没有自己图片的卡片（什么都没有，或默认头像）可以被绘制。**单张卡片：**在卡片编辑器中，肖像下方的 "Draw" 会打开一个对话框：选择图像模型，文本模型（"Character writing" 模型）会写出卡片描述，你可以编辑，然后图像模型将其绘制出来。图片会立即进入卡片的 Gallery，"Use as portrait" 使其成为头像。**多张卡片：**Characters、More、"Draw missing portraits (N)" 会询问使用哪个模型，然后通过进度卡片依次绘制；Cancel 会在卡片之间停止，失败的卡片会连同原因列出。

"Draw with" 列出 Settings > Images 中的图像模型：本地 ComfyUI 或 Forge，以及 API 模型。首选是应用自带的图像模型（Extensions > Image generation）；此处选择仅对肖像记忆，且角色的 "Generate image"（Personas，角色的肖像）提供相同的 "Draw with" 并共享该选择。标签训练的模型会得到一行标签，API 模型会得到一段文字。只有名字的卡片没有可描述的内容，对话框会说明这一点。图像生成必须开启（Extensions）；对话框会提示并为你打开 Extensions 的 Image Generation 标签页。

## 卡片不保存的内容

Dashboard 状态、章节和事实属于每个聊天，而不是卡片。卡片的 Memory 标签页（保留的习惯、“How they changed”）也不属于卡片，永远不会出现在导出中。相比之下，Soul 保存在卡片中。

接下来：[[first-story]] 了解第一个聊天，或 [[soul]] 了解反应配置。
