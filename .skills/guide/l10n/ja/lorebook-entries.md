<!-- source: d4d3ff4bfd39 -->
# Lorebook エントリーの設定

Lorebook のエントリーとその本のすべての設定を、エディターに並ぶ順に、デフォルト値とともに挙げます。エントリーの発動が多すぎる、少なすぎる、場所が違うというときに使ってください。全体の説明は [[lorebooks]] にあります。

本の **Entries** タブでエントリーを開きます（「Add entry」で作れます）。変更は下の **Save changes** を押すまで下書きとして保留されます（[[lorebooks]] を参照）。一覧の琥珀色の点は変更されたエントリーを示します。一覧ではアイコンがエントリーの発火条件を示します：稲妻（常にオン）、メッセージ（言及時）、脳（意味で）、赤い印（キーのないキー付きエントリーで、決して発火しません。**Needs attention**チップはこれだけを表示します）。タイトルの下の行にはキーが表示されます。**Select several** で多くのエントリーを一度に変更できます。

## エントリーの上部

- **Title**（送られません）とオン/オフのスイッチ。
- 「More」：「Copy to book」「Duplicate」「Delete entry」。
- **Content**：送られるテキストと、そのトークン数。短く、具体的に、1つの話題で。
- **When it appears**：「Always on」（すべての返信。数を少なく、短く保ってください）、「When mentioned」（デフォルト：キーがチャットにあるとき）、「By meaning」（最近のチャットの意味が近いとき。[[memory]] をご覧ください）。
- **Keys**：語を入力し、Enter かカンマを押します。ウクライナ語やロシア語の語は、基本形を1つ書けば十分です。**regex keys** はすべてのキーを正規表現にします（`/pattern/` と書いたキーはどのみち正規表現です）。キーのない「When mentioned」エントリーは決して発動しません。
- **Folder**：一覧を整理するだけで、エントリーがいつ発動するかは変えません（[[memory]]）。

## どこに入るか

- **Position**（デフォルトは「After character」）：「Before character」「After character」「Before examples」「After examples」「Top of author's note」「Bottom of author's note」「In chat at depth」。作者のメモがない場合、メモの2つの位置は深さ4に入ります。プリセットにキャラクターのロア用の場所がない場合、それらのエントリーはシステムブロックの末尾に加わります。
- **Role** と **Depth**（「In chat at depth」のときだけ）：system（デフォルト）、user、assistant。深さはデフォルトで4、末尾からメッセージ単位で数えます（0 = 最新のメッセージの後）。
- **Order**（100）：高いほどその場所の中で後ろに入り、予算を先に取ります。
- **Ignore budget**（オフ）：必ず挿入されます。それでも枠は消費します。

## Only when…

- **Secondary keys** と **Logic**：「and any of」（1つがあればよい。デフォルト）、「and all of」、「but none of」、「but not all of」（すべてがそろったときだけ失敗します）。まずメインキーが一致する必要があります。「By meaning」で入ったエントリーも、セカンダリーキーは必要です。
- **Add condition**：さらに4つまでブロックを追加でき、合計5つ。それぞれに独自のルールがあります。すべてが満たされる必要があります。例：キー *castle*、「but none of」 *ruins*。
- **Chance**（100）：発動するはずのときに実際に発動する確率。返信ごとに1回振られます。
- **Only these speakers**：選んだキャラクターが返信を話すときだけ発動します。**Exclude them instead** は「その人たちには決して発動しない」という意味になります。
- **Only speakers with these tags**：同じことをカードのタグで行います。
- **Only for these kinds of reply**：normal、continue、impersonate、swipe、regenerate、quiet（バックグラウンドのリクエスト）。何もチェックしなければすべてです。返信の新しいバージョンは swipe と regenerate の両方として数えられます。

## Only in this scene

**Place**、**Who is there**、**Time of day**、**Weather**。Dashboard が最後に読み取った内容に基づきます（[[memory]]）。

## Secret

**Not everyone knows this**、**Who knows from the start**、**What the others see**、**They learn it when they hear**、**Or they learn it when this happens**、または **Start from a hidden trait**（[[memory]]）。

## どれだけ続くか

チャットのメッセージ数で数えます。

- **Stays on once it has fired**（オフ）：このチャットで一度キーが一致すると、エントリーはその後ずっと発動し続けます。キーが必要です。そのメッセージを削ったりスワイプで消したりすると終わります。確率とクールダウンは飛ばしますが、遅延は飛ばしません。
- **Sticky**（0）：発動した後、新たに確率を振らずに、この数のメッセージの間オンのままです。
- **Cooldown**（0）：発動した後、エントリーはこの数のメッセージの間、再び発動するのを待ちます。Sticky がある場合は、Sticky の時間が終わったときから待ち始めます。あなたのメッセージと返信で2メッセージなので、Cooldown 3 なら次の返信を1回飛ばします。同じ返信の swipe や regenerate は、再び発動したとは数えません。例：Sticky 3、Cooldown 5 なら、場面の天気を3メッセージの間保ち、その後5メッセージ休みます。
- **Delay**（0）：チャットのメッセージがこの数になるまで発動しません。

## グループとチェーン

- **Group name**：1つのグループからは、1ラウンドに1つのエントリーだけが発動します。カンマで区切ると、エントリーを複数のグループに入れられます。
- **Weight**（100）：勝者はこの値で重み付けしてランダムに選ばれます。
- **Group scoring**（「Book default」「On」「Off」）：キーが最も多く一致したメンバーが抽選に残ります。
- **Prioritize in group**：抽選より優先されます。複数ある場合は Order が最も低いものです。まだ sticky またはオンのままのメンバーは、すべてに勝ちます。
- **Not triggered by other entries**：再帰では発動しません。
- **Does not trigger others**：そのテキストはほかのキーを探すためにスキャンされません。
- **Waits for recursion level**（0 = オフ）：再帰のそのラウンド以降にだけ発動します。

## キーの一致のしかた

最初の3つは「Book default」「On」「Off」です。

- **Case sensitive**：キーは書いたとおりに現れる必要があります。語形、もう一方のアルファベット、単語全体のチェックはありません。正規表現のキーはこれを無視し、大文字と小文字を区別しません。
- **Whole words**：キーは単語全体に一致し、より長い語の一部には一致しません。
- **Word forms**：ウクライナ語とロシア語のキーはあらゆる形に一致します。4文字以上の大文字で始まる名前は、もう一方のアルファベットでも一致します。
- **Scan depth**（0 = 本の設定）：このエントリーが読む最近のメッセージの数。
- **Also scan**：説明、性格、シナリオ（話しているカードのもの）とペルソナ。
- **Automation id**：SillyTavern の本のために保持されます。Roleplay はこれを実行しません。

## 本の Rules タブ

### 何を読むか

- **Scan depth**（4）：検索する最新メッセージの数。
- **Include names**（オン）：スキャンは「Name: text」を読むので、名前をキーにできます。
- **Whole words**（オン）、**Word forms**（オン）、**Case sensitive**（オフ）：そのエントリーのデフォルト。
- 「If too few entries fire」：**Min activations**（0 = オフ）は、この数が発動するまでチャットをさらに深く読みます。**Min activations max depth**（0 = チャット全体）は、どこまで読むかを制限します。

### どれだけ収まるか

- **Context %**（25）：枠はモデルのコンテキストの4分の1から、返信の長さを引いたところから始まります。数を大きくすると広くなりますが、小さくしても狭くはなりません。
- **Budget cap**（0 = なし）：文字数による厳しい上限（1トークンは約4文字）。
- **Overflow alert**：保持されていますが、まだ警告は表示しません。予算で外されたものは What fired に表示されます。

### 順序とチェーン

- **Insertion strategy**：「Character first」（デフォルト：チャットのカードの本が先に枠を取り、先に来ます）、「Global first」、「Evenly」（Order だけが効きます）。
- **Group scoring**（オフ）：そのエントリーのデフォルト。
- **Recursive scan**（オン）：発動したエントリーのテキストから、さらにキーを探します。
- **Max recursion**（2）：最初のものを含めた、スキャンのラウンドの総数。2 ならエントリーがエントリーを1回だけ呼び込めます。0 は 3 を意味します。

### 包むテキスト

- **Format template**（空欄：エントリーはそのまま入ります）：本のすべてのエントリーを包みます。`{{original}}` がエントリーのテキストの位置を示します。「Use default」は `[Relevant lore: {{original}}]` を設定します。

「By meaning」の制限（いくつまで、どれだけ近いか）はここでは調整できません。[[memory]] をご覧ください。
