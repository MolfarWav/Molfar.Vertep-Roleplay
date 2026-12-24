<!-- source: 97ea7c4d84d9 -->
# Roleplay设置的位置

Roleplay没有针对所有内容的单一设置页面。设置位于它们所更改内容的附近，其中两个位于Molfar Vertep的主Settings中。本页是一个查找指南。

## 两个Settings，不要混淆

- **主Settings**，即Molfar Vertep的设置（整个页面的齿轮图标）：模型和连接、整个配置文件的备份、更新。在那里选择和测试模型；参见[[vertep:settings]]和[[vertep:models]]。在那里加星标的模型会在聊天中显示为快速切换项。
- **Roleplay settings**：Home顶部的“Roleplay settings”按钮（在手机上则在菜单中）。主Settings也会列出这个应用：在顶部的“应用设置”下，点按该应用（那里的名称是“Vertep”），即可打开本页。它包含六个部分：Appearance、Chat behaviour、Streaming、Import、My data和Guide。顶部的搜索框可以查找设置和操作，也支持其他词语，并跳转到对应行。滑块带有 − 和 + 按钮以及重置。

各部分的简要功能：Appearance把外观相关的一切都放在一页，并带有一个聊天示例，能同时展示每项更改：**Language and theme**、**Chat text**（字体、大小、间距、引号）、**Layout**（聊天宽度、界面大小、头像），以及折叠起来的 **More: text colours and CSS**。每个区块都有自己的 **Defaults** 按钮，后面的提示可以把所有内容恢复原样；Chat behaviour在How I write、What stands under messages、Pictures和the map以及More这些分组里设有开关，例如按Enter发送、“Ask before deleting chats”、“Character sprites”，以及“Spell check in the message box”和“Autocorrect in the message box”（后两个默认关闭：拼写检查会给拼错的词加下划线并给出修正建议，对于虚构的名字就是一大片红线；自动更正会让键盘改动词语，在手机上可能与星号、引号和宏冲突；它们作用于消息框和展开的编辑器）；Streaming选择回复是边写边显示还是完成后显示；Custom CSS由底部的 **Save changes** 应用；如果你在应用前离开页面，输入的内容会保留。聊天和助手的模型不在这里：它们在 **Game setup → Models**，每张卡都会显示当前运行的模型及其来源（“Character writing”服务于“Structure it”、“Fill empty”和Soul rating）。Import导入预设、角色、正则脚本、设定集和聊天（SillyTavern预设导入时，其选择列表成为Choices，作者的说明成为备注，其“请勿改动”部分被锁定，其变量的工作方式与那里相同，包括保存其他宏的值；从Roleplay导出的预设会带着它所有的Choices返回）。备份zip在 **My data** 中恢复（Import有一个按钮会带你到那里）。那里的 **Restore** 会先说明文件中有什么并询问。它也接受压缩成zip的SillyTavern数据文件夹，或SillyTavern“Download Backup”的zip：角色、设定集、预设、人设、群组和聊天都会导入（群组会保留按角色卡文件名对应的成员、哪些成员被关闭、群组的回应方式以及它自己的聊天；角色卡不在zip里的成员会列在导入说明里），角色的立绘文件夹（`characters/<Name>/joy.png`等）会成为该角色的表情图片。大型资料库会分成多个部分依次发送，不是卡片的图片（背景、缩略图）会被略过，聊天备份、向量索引、已安装的扩展（其保存的正则脚本会保留）、用户文件和密钥也会被略过。单个超过约3 MB的聊天会被列为未导入：请单独用“Chats”导入那一个；My data将Roleplay自身的数据保存为zip副本并恢复它（整个配置文件由主Settings的Backup保存），底部有 **Reset look and settings**，并提供“Delete files of deleted chats”：在4.214.0版本之前删除的聊天留下了它们的Dashboard、世界和代理记录；这个按钮会显示数量，并在你确认后永久删除它们；Guide显示或隐藏首次聊天的导览和“What's new”。

## 位于Roleplay其他位置的设置

- **Dashboard**：其“Settings”按钮，包含Sensor、Event vocabulary、“What the model sees”和“Tune with Molfar”标签页。参见[[dashboard]]。
- **Litopys**：Library中的“Litopys settings”齿轮图标。参见[[litopys]]。
- **World DM**：聊天顶部的World面板和World部分；“World settings”保存DM模型。参见[[world-dm]]。
- **Agents**：Canvas的Agents和“Agent sets”面板以及聊天的Agents标签页。参见[[agents]]。
- **提示与采样**：**Presets**部分（可切换的部分、变量、采样器，以及最终请求的预览）和Canvas的Prompt面板（针对单个聊天）。聊天的Preset面板会在预设名称下显示一行“Works with”：此聊天中该预设有规则的功能（Dashboard、Litopys、World DM、骰子等），以及其中哪些在此聊天中是关闭的。
- **卡片自身的设置**：其编辑器标签页，包括颜色、正则表达式和高级选项。参见[[characters]]。
- **设定集**：每本设定集都有自己的规则（扫描深度、容量上限、Global开关）。参见[[memory]]。
- **Inbox** 为“哪些算作在等你”提供按类型的开关：Litopys 设置的 Notices 区块（事实、肖像区块、习惯、任务、失败）；Dashboard 设置中有灵魂的开关（“Tell me about proposed souls”）。聊天通知中每种类型都有自己的颜色（见 [[litopys]]）。

## 工具

**Tools**部分是一行标签页，分为Tools for the model（插件面板，如Tool Calling）、Text and voice和System。

- **Regex**：查找替换脚本，仅在你开启的位置生效。Flags框中没有标志的脚本只替换第一个匹配项（添加`g`以替换每个匹配项；SillyTavern导入会保留模式原本的写法）。耗时过长，或结果在一条消息中会增长到约三百万字符以上的脚本（一个到处匹配空字符串的模式，以其包装作为替换内容）会被跳过，文本按原样显示。
- **Translation**：提供方、两种语言和自动翻译模式；也可翻译当前打开的聊天。
- **Image Generation**：聊天模型描述场景，图像模型绘制。默认关闭。开启交互模式后，你会先检查每个提示。
- **TTS**：朗读回复。默认关闭。
- **Data Bank**：用于检索的文本文档（[[memory]]）。
- **Backgrounds**：聊天背后的图片。
- **MCP**：引擎共享的工具服务器。每个都在此应用中默认关闭；按需开启。
- **Plugins**：显示哪些插件在应用背后运行以及每个插件可以做什么。安装、启用和禁用在Molfar Vertep的Plugins按钮中进行，而不是在这里。
- **Tool Calling**（在Tools for the model中）：让模型在书写时使用工具。Dice Roller和Picture是内置的，在你开启之前保持关闭。

此外：**Shortcuts**保存快速回复，可在事件上自动运行；在Appearance中，主题可立即更改配色方案，文本颜色重新着色对话和叙述，Custom CSS最后应用。一个聊天也可以有自己的CSS：在聊天中，**⋮** 菜单 > **Chat CSS**（在手机上：**Menu** > **Looks**）。它会在你输入时生效，仅作用于该聊天，并优先于全局Custom CSS和角色的CSS。

返回[[index]]。
