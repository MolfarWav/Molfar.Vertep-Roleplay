<!-- source: 97efc1a7d132 -->
# 你的第一个故事

这是从一个空的Roleplay到运行中故事的最短路径，也是一份关于哪些内容会自动运行、以免你感到意外的清单。你首先需要一个模型连接：参见[[vertep:models]]。

## 步骤

1. **选择角色。** 在你第一次聊天之前，Home 会显示一个准备好的角色 Dzvinka，并带有一个 **Start chat** 按钮。如果还没有连接模型，请先按顶部的 **Connect a model**；一旦有模型了，这个提示就会自动消失。要扮演其他角色，可以使用以下三种方式之一：**Import card**（PNG 或 JSON 文件）、**Find one in the Marketplace** 或 **Create your own**。你导入或创建的角色会取代 Dzvinka 出现在 Home 上。第一次聊天后，Home 会显示该聊天和你的库，而 **Add to Home** 这一行会有其他区块；那些有内容可显示的区块会自动出现。参见[[characters]]。
2. **保存它。** 卡片编辑器会将编辑内容保存在草稿中，直到你按下底部的“Save changes”大按钮。
3. **选择一个人格**（你所扮演的人），在Personas部分中操作，或保留默认设置。“Use this persona”会将其设为你的默认人格。
4. **开始一个聊天。** 在卡片上按“New chat”。当你的角色仍是"You"时，该步骤会先询问"What is your name in the story?"（可以留空）。按**Start**：聊天会以卡片的第一条消息打开。预设和代理在**Style of replies**下。
5. **检查模型。** 聊天顶部的胶囊菜单有一个Model标签页；在那里选择模型只会更改此聊天。
6. **书写。** 在每条回复下方，你可以翻阅其他版本（滑动）；最后一个版本上的右箭头会请求一个新版本。若要按方向重做回复，请使用“+”菜单中的“Regenerate with a hint”。若要让回复朝你正在写的消息的方向发展，请在消息中用双方括号写入指示，例如 `I walk in. [[Aria is hiding a secret.]]`：模型会将其理解为舞台指示，而不是你说的话（“+”菜单中的“Stage direction”会为你输入方括号）。消息上的“More”按钮提供编辑、分叉、提示预览等功能。

## 自动运行的内容

聊天产生回复后，后台助手会运行，每个助手都有自己的模型调用：

- Dashboard在每次回复后读取场景（[[dashboard]]）。
- Litopys在场景结束时撰写章节（[[litopys]]）。
- World DM在其最低活动级别（Chronicler）下，将人物和地点记录到此聊天的设定集中（[[world-dm]]）。
- 没有soul的卡片会自动获得一个提议的soul（[[soul]]）。

这些任务的失败会列在Inbox中。

## 如果模型较小、较慢或按调用付费

最节省成本的方法，按顺序排列：

1. 在Dashboard的“Settings”中，将模式设置为“Manual”（之后仅在你按Refresh时更新），或选择一个小模型作为“Sensor model”。
2. 在Library的“Litopys settings”中，降低“Memory size”或关闭“Chapters and facts”。
3. 在World面板中，选择“Off”级别（当场景提到新地点时，它仍会进行少量调用）或选择一个便宜的“DM model (all chats)”。
4. 在Dashboard设置中，关闭“Rate characters automatically”。
5. 在Canvas上，Prompt面板显示下一次请求的每个部分及其token数，并允许你为一个聊天关闭某些部分。

故事变长后需要另外的措施：参见[[long-chats]]。

上下文窗口较小的免费模型最适合使用Manual dashboard和Compact memory。

## 下一步

[[memory]]解释记忆的种类；[[settings]]说明各项设置的位置。
