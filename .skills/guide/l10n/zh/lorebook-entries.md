<!-- source: d4d3ff4bfd39 -->
# Lorebook 条目设置

这里按编辑器中的顺序列出 lorebook 条目及其所在书的每一项设置，并附上默认值。当一个条目触发得太频繁、太少或位置不对时使用本页；[[lorebooks]] 解释整体机制。

在书的 **Entries** 标签页中打开一个条目（“Add entry”新建一个）；改动会先留在草稿里，直到你按底部的 **Save changes** 才生效（见 [[lorebooks]]）；列表中的琥珀色圆点表示该条目有改动。在列表中，图标表示条目的触发方式：闪电（始终开启）、消息（被提及时）、大脑（按含义）、红色标记（没有关键词的关键词条目，永远不会触发；**Needs attention** 筛选片只显示这些）。标题下方的行列出它的关键词。**Select several** 可以一次修改多个条目。

## 条目顶部

- **Title**（不会发送）和一个开关。
- “More”：“Copy to book”、“Duplicate”、“Delete entry”。
- **Content**：要发送的文本，以及它的 token 数。简短、具体、只讲一个主题。
- **When it appears**：“Always on”（每条回复；这类条目要少而短）、“When mentioned”（默认：当关键词出现在聊天中时）或“By meaning”（当最近的聊天意思相近时；参见 [[memory]]）。
- **Keys**：输入一个词，然后按 Enter 或逗号；乌克兰语或俄语的词写一个原形就够了。**regex keys** 让每个关键词都成为正则表达式（写成 `/pattern/` 的关键词本来就是正则）。没有关键词的“When mentioned”条目永远不会触发。
- **Folder**：只用于整理列表，从不改变条目何时触发（[[memory]]）。

## 放在哪里

- **Position**（默认“After character”）：“Before character”、“After character”、“Before examples”、“After examples”、“Top of author's note”、“Bottom of author's note”、“In chat at depth”。没有作者注时，两个作者注位置会放在深度 4。当预设没有为角色设定留出位置时，这些条目会加到系统块的末尾。
- **Role** 和 **Depth**，仅用于“In chat at depth”：system（默认）、user 或 assistant；深度默认 4，从末尾按消息数计算（0 = 最新消息之后）。
- **Order**（100）：越高，在其位置中越靠后，并优先获得预算。
- **Ignore budget**（关）：总会插入；它仍然占用空间。

## Only when…

- **Secondary keys** 和 **Logic**：“and any of”（必须有其中一个，默认）、“and all of”、“but none of”、“but not all of”（只有全部都出现时才失败）。主关键词必须先命中。通过“By meaning”进入的条目仍需要它的次要关键词。
- **Add condition**：最多再加四个块，总共五个，每个块有自己的规则。每一个都必须满足。例如：关键词 *castle*，“but none of” *ruins*。
- **Chance**（100）：在本应触发时实际触发的概率；每条回复掷一次。
- **Only these speakers**：只有当选中的角色说出这条回复时才触发；**Exclude them instead** 表示“对他们永不触发”。
- **Only speakers with these tags**：同样的规则，按卡片标签。
- **Only for these kinds of reply**：normal、continue、impersonate、swipe、regenerate、quiet（后台请求）。一个都不勾选表示全部。一条回复的新版本同时算作 swipe 和 regenerate。

## Only in this scene

**Place**、**Who is there**、**Time of day** 和 **Weather**，以 Dashboard 最近一次读取的结果为准（[[memory]]）。

## Secret

**Not everyone knows this**、**Who knows from the start**、**What the others see**、**They learn it when they hear** 和 **Or they learn it when this happens**，或 **Start from a hidden trait**（[[memory]]）。

## 持续多久

按聊天中的消息数计算。

- **Stays on once it has fired**（关）：在这个聊天中它的关键词命中一次之后，该条目在之后的整个聊天中都会持续触发。它需要关键词。删去那条消息或把它滑走（swipe）会让它结束。它跳过概率和冷却，但不跳过延迟。
- **Sticky**（0）：触发后在这么多条消息内保持开启，不再重新掷概率。
- **Cooldown**（0）：触发后，条目要等这么多条消息才能再次触发；如果设了 Sticky，则从 sticky 时间结束时开始等待。你的消息和回复算两条消息，所以 Cooldown 3 会跳过下一条回复。对同一条回复进行 swipe 或 regenerate 不算再次触发。例如：Sticky 3、Cooldown 5 会让一个场景的天气保持三条消息，然后休息五条。
- **Delay**（0）：在聊天达到这么多条消息之前不会触发。

## 组和链

- **Group name**：同一个组每轮只有一个条目触发。用逗号可以把一个条目放进多个组。
- **Weight**（100）：胜出者按这个权重随机抽取。
- **Group scoring**（“Book default”、“On”、“Off”）：关键词命中最多的成员留在抽签中。
- **Prioritize in group**：胜过抽签；若有多个，取 Order 最低的。仍处于 sticky 或持续开启的成员胜过所有。
- **Not triggered by other entries**：递归不能触发它。
- **Does not trigger others**：它的文本不会被扫描以查找更多关键词。
- **Waits for recursion level**（0 = 关）：只从递归的那一轮开始触发。

## 关键词如何匹配

前三项为“Book default”、“On”或“Off”。

- **Case sensitive**：关键词必须完全按写法出现：没有词形、另一种字母表或整词检查。正则关键词会忽略这一项：它们从不区分大小写。
- **Whole words**：关键词匹配一个完整的词，而不是更长词的一部分。
- **Word forms**：乌克兰语和俄语的关键词匹配所有形式；四个字母及以上、首字母大写的名字也能在另一种字母表中匹配。
- **Scan depth**（0 = 书的设置）：这个条目读取多少条最近的消息。
- **Also scan**：描述、性格、场景（发言卡片的）和人设。
- **Automation id**：为 SillyTavern 的书保留；Roleplay 不运行它。

## 书的 Rules 标签页

### 读取什么

- **Scan depth**（4）：搜索多少条最新的消息。
- **Include names**（开）：扫描读取“Name: text”，因此名字可以作为关键词。
- **Whole words**（开）、**Word forms**（开）、**Case sensitive**（关）：其条目的默认值。
- “If too few entries fire”：**Min activations**（0 = 关）会更深地读取聊天，直到这么多条目触发；**Min activations max depth**（0 = 整个聊天）限制读多远。

### 能放多少

- **Context %**（25）：空间起始为模型上下文的四分之一，减去其回复长度。数字调高会变大；调低并不会变小。
- **Budget cap**（0 = 无）：按字符计的硬性上限（约四个字符一个 token）。
- **Overflow alert**：保留着，但还不会显示警告；What fired 会列出被预算砍掉的内容。

### 顺序和链

- **Insertion strategy**：“Character first”（默认：聊天中卡片的书先占空间、排在前面）、“Global first”或“Evenly”（只看 Order）。
- **Group scoring**（关）：其条目的默认值。
- **Recursive scan**（开）：在已触发条目的文本中查找更多关键词。
- **Max recursion**（2）：扫描的总轮数，包括第一轮，所以 2 让条目可以触发条目一次；0 表示 3。

### 包裹文本

- **Format template**（空白：条目按原样放入）：包裹这本书的每一个条目；`{{original}}` 标出条目文本的位置。“Use default”会设为 `[Relevant lore: {{original}}]`。

“By meaning”的限制（多少条、多近）在这里没有控件；参见 [[memory]]。
