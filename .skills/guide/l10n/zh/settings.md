<!-- source: f0f86b1ccd44 -->
# Roleplay设置的位置

Roleplay没有针对所有内容的单一设置页面。设置位于它们所更改内容的附近，其中两个位于Molfar Vertep的主Settings中。本页是一个查找指南。

## 两个Settings，不要混淆

- **主Settings**，即Molfar Vertep的设置（整个页面的齿轮图标）：模型和连接、整个配置文件的备份、更新。在那里选择和测试模型；参见[[vertep:settings]]和[[vertep:models]]。在那里加星标的模型会在聊天中显示为快速切换项。
- **Roleplay settings**：Home顶部的“Roleplay settings”按钮（在手机上则在菜单中）。主Settings也会列出这个应用：在顶部的“应用设置”下，点按该应用（那里的名称是“Vertep”），即可打开本页。它有十一个部分：Appearance、Chat Behavior、Streaming、Themes、Prose Colors、Custom CSS、Card tasks、Helper models、Import、Data和Guide。顶部的搜索框可筛选这些部分。

各部分的简要功能：Appearance是语言、字体、聊天宽度和头像；Chat Behavior包含诸如按Enter发送、确认删除，以及“Spell check in the message box”和“Autocorrect in the message box”等开关（后两个默认关闭：拼写检查会给拼错的词加下划线并给出修正建议，对于虚构的名字就是一大片红线；自动更正会让键盘改动词语，在手机上可能与星号、引号和宏冲突；它们作用于消息框和展开的编辑器）；Streaming选择回复是边写边显示还是完成后显示；Card tasks选择卡片助手（“Structure it”“Fill empty”）在卡片没有自带模型时使用的模型；Helper models是只读列表，列出所有后台助手（Dashboard 传感器、Soul rating、"Structure it" 和 "Fill empty"、回复后的 World DM、World 构建、Meanwhile、Direction、Library、卡片来信、代理），显示每个助手当前使用的模型及其来源：自己的设置、Dashboard 传感器、World DM、Library、聊天模型或应用默认值。自身栏位为空的助手会借用下一个助手的模型，因此一个栏位可能决定多个助手运行的模型。Dashboard 的传感器模型也会在 Soul rating、"Structure it"、"Fill empty" 和代理的栏位为空时运行这些助手；当 World 没有相应模型时，它也会用于 World DM 和 Meanwhile。每一行都写明在哪里更改它的模型。同一行 "Model in force: X (from)" 位于 Dashboard 传感器模型和 Card tasks 模型下方。Import导入预设、角色、设定集、聊天和备份zip（SillyTavern预设导入时，其选择列表成为Choices，作者的说明成为备注，其“请勿改动”部分被锁定，其变量的工作方式与那里相同，包括保存其他宏的值；从Roleplay导出的预设会带着它所有的Choices返回）。“备份zip”也接受压缩成zip的SillyTavern数据文件夹，或SillyTavern“Download Backup”的zip：角色、设定集、预设、人设、群组和聊天都会导入（群组会保留按角色卡文件名对应的成员、哪些成员被关闭、群组的回应方式以及它自己的聊天；角色卡不在zip里的成员会列在导入说明里），角色的立绘文件夹（`characters/<Name>/joy.png`等）会成为该角色的表情图片。大型资料库会分成多个部分依次发送，不是卡片的图片（背景、缩略图）会被略过，聊天备份、向量索引、已安装的扩展（其保存的正则脚本会保留）、用户文件和密钥也会被略过。单个超过约3 MB的聊天会被列为未导入：请单独用“聊天”导入那一个；Data将Roleplay自身的数据导出和恢复为zip（整个配置文件由主Settings的Backup保存），并提供“Delete files of deleted chats”：在4.214.0版本之前删除的聊天留下了它们的Dashboard、世界和代理记录；这个按钮会显示数量，并在你确认后永久删除它们；Guide显示或隐藏简短导览和“What's new”。

## 位于Roleplay其他位置的设置

- **Dashboard**：其“Settings”按钮，包含Sensor、Event vocabulary、“What the model sees”和“Tune with Molfar”标签页。参见[[dashboard]]。
- **Litopys**：Library中的“Litopys settings”齿轮图标。参见[[litopys]]。
- **World DM**：聊天顶部的World面板和World部分；“World settings”保存DM模型。参见[[world-dm]]。
- **Agents**：Canvas的Agents和“Agent sets”面板以及聊天的Agents标签页。参见[[agents]]。
- **提示与采样**：**Presets**部分（可切换的部分、变量、采样器，以及最终请求的预览）和Canvas的Prompt面板（针对单个聊天）。聊天的Preset面板会在预设名称下显示一行“Works with”：此聊天中该预设有规则的功能（Dashboard、Litopys、World DM、骰子等），以及其中哪些在此聊天中是关闭的。
- **卡片自身的设置**：其编辑器标签页，包括颜色、正则表达式和高级选项。参见[[characters]]。
- **设定集**：每本设定集都有自己的规则（扫描深度、容量上限、Global开关）。参见[[memory]]。
- **Inbox** 为“哪些算作在等你”提供按类型的开关：Litopys 设置的 Notices 区块（事实、肖像区块、习惯、任务、失败）；灵魂的开关在 Soul 标签页。聊天通知中每种类型都有自己的颜色（见 [[litopys]]）。

## 工具

**Tools**部分是一行标签页，分为Panels（插件面板，如Tool Calling）、Text & voice和System。

- **Regex**：查找替换脚本，仅在你开启的位置生效。Flags框中没有标志的脚本只替换第一个匹配项（添加`g`以替换每个匹配项；SillyTavern导入会保留模式原本的写法）。耗时过长，或结果在一条消息中会增长到约三百万字符以上的脚本（一个到处匹配空字符串的模式，以其包装作为替换内容）会被跳过，文本按原样显示。
- **Translation**：提供方、两种语言和自动翻译模式；也可翻译当前打开的聊天。
- **Image Generation**：聊天模型描述场景，图像模型绘制。默认关闭。开启交互模式后，你会先检查每个提示。
- **TTS**：朗读回复。默认关闭。
- **Data Bank**：用于检索的文本文档（[[memory]]）。
- **Backgrounds**：聊天背后的图片。
- **MCP**：引擎共享的工具服务器。每个都在此应用中默认关闭；按需开启。
- **Plugins**：显示哪些插件在应用背后运行以及每个插件可以做什么。安装、启用和禁用在Molfar Vertep的Plugins按钮中进行，而不是在这里。
- **Tool Calling**（在Panels中）：让模型在书写时使用工具。Dice Roller和Picture是内置的，在你开启之前保持关闭。

此外：**Shortcuts**保存快速回复，可在事件上自动运行；Themes可立即更改配色方案，Prose Colors重新着色对话和叙述，Custom CSS最后应用。一个聊天也可以有自己的CSS：在聊天中，**More** > **Chat CSS**。它会在你输入时生效，仅作用于该聊天，并优先于全局Custom CSS和角色的CSS。

返回[[index]]。
