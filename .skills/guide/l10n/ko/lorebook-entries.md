<!-- source: d4d3ff4bfd39 -->
# 로어북 항목 설정

로어북 항목과 그 책의 모든 설정을 편집기에 나오는 순서대로, 기본값과 함께 정리했습니다. 항목이 너무 자주, 너무 드물게, 또는 엉뚱한 곳에서 발동할 때 쓰세요. 전체 그림은 [[lorebooks]]에서 설명합니다.

책의 **Entries** 탭에서 항목을 엽니다("Add entry"로 새로 만듭니다). 변경 사항은 아래쪽의 **Save changes**를 누를 때까지 초안에 남아 있습니다([[lorebooks]] 참고). 목록에서 호박색 점은 변경된 항목을 나타냅니다. 목록에서 아이콘은 항목이 발동하는 방식을 나타냅니다: 번개(항상 켜짐), 메시지(언급될 때), 뇌(의미로), 빨간 표시(키 없는 키 항목, 절대 발동하지 않음; **Needs attention** 칩은 이것만 표시). 제목 아래 줄은 키를 나열합니다. **Select several**로 여러 항목을 한 번에 바꿀 수 있습니다.

## 항목의 윗부분

- **Title**(보내지 않음)과 켜기/끄기 스위치.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: 보내는 텍스트와 그 토큰 수. 짧고, 구체적으로, 한 가지 주제로.
- **When it appears**: "Always on"(모든 답변; 적고 짧게 유지하세요), "When mentioned"(기본값: 키가 채팅에 있을 때) 또는 "By meaning"(최근 채팅의 의미가 가까울 때; [[memory]]를 보세요).
- **Keys**: 단어를 입력하고 Enter나 쉼표를 누릅니다. 우크라이나어나 러시아어 단어는 기본형 하나면 충분합니다. **regex keys**는 모든 키를 정규식으로 만듭니다(`/pattern/`으로 쓴 키는 어차피 정규식입니다). 키가 없는 "When mentioned" 항목은 절대 발동하지 않습니다.
- **Folder**: 목록만 정리할 뿐, 항목이 언제 발동하는지는 바꾸지 않습니다([[memory]]).

## 어디에 들어가나

- **Position**(기본값 "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". 작가 노트가 없으면 노트의 두 위치는 깊이 4에 들어갑니다. 프리셋에 캐릭터 로어를 위한 자리가 없으면, 그런 항목은 시스템 블록 끝에 붙습니다.
- **Role**과 **Depth**, "In chat at depth"일 때만: system(기본값), user 또는 assistant. 깊이는 기본값 4이며, 끝에서부터 메시지 수로 셉니다(0 = 가장 최신 메시지 뒤).
- **Order**(100): 높을수록 그 자리 안에서 뒤에 오고, 예산을 먼저 차지합니다.
- **Ignore budget**(꺼짐): 항상 삽입됩니다. 그래도 자리는 차지합니다.

## Only when…

- **Secondary keys**와 **Logic**: "and any of"(하나가 있어야 함, 기본값), "and all of", "but none of", "but not all of"(모두가 있을 때만 실패). 먼저 주 키가 일치해야 합니다. "By meaning"으로 들어온 항목도 보조 키는 여전히 필요합니다.
- **Add condition**: 블록을 네 개까지 더, 모두 다섯 개까지 추가하며, 각자 자신의 규칙을 가집니다. 모두가 충족되어야 합니다. 예: 키 *castle*, "but none of" *ruins*.
- **Chance**(100): 발동해야 할 때 실제로 발동할 확률. 답변마다 한 번 굴립니다.
- **Only these speakers**: 고른 캐릭터가 답변을 말할 때만 발동합니다. **Exclude them instead**는 "그들에게는 절대 발동하지 않음"을 뜻합니다.
- **Only speakers with these tags**: 같은 것을 카드 태그로.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet(백그라운드 요청). 아무것도 체크하지 않으면 전부입니다. 답변의 새 버전은 swipe와 regenerate 둘 다로 셉니다.

## Only in this scene

**Place**, **Who is there**, **Time of day**, **Weather**. Dashboard가 마지막으로 읽은 대로입니다([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear**, **Or they learn it when this happens**, 또는 **Start from a hidden trait**([[memory]]).

## 얼마나 머무나

채팅의 메시지 수로 셉니다.

- **Stays on once it has fired**(꺼짐): 이 채팅에서 키가 한 번 일치하면, 항목은 그 뒤로 계속 발동합니다. 키가 필요합니다. 그 메시지를 잘라 내거나 스와이프로 없애면 끝납니다. 확률과 쿨다운은 건너뛰지만 지연은 건너뛰지 않습니다.
- **Sticky**(0): 발동한 뒤, 새로 확률을 굴리지 않고 이만큼의 메시지 동안 켜진 채로 있습니다.
- **Cooldown**(0): 발동한 뒤, 항목은 다시 발동하기 전에 이만큼의 메시지를 기다립니다. Sticky가 있으면 sticky 시간이 끝날 때부터 기다립니다. 내 메시지와 답변이 메시지 두 개이므로 Cooldown 3은 다음 답변을 건너뜁니다. 같은 답변의 swipe나 regenerate는 다시 발동한 것으로 세지 않습니다. 예: Sticky 3, Cooldown 5는 장면의 날씨를 세 메시지 동안 유지하고, 그다음 다섯 메시지 동안 쉽니다.
- **Delay**(0): 채팅의 메시지가 이만큼 될 때까지 발동하지 않습니다.

## 그룹과 연쇄

- **Group name**: 한 그룹에서는 한 라운드에 항목 하나만 발동합니다. 쉼표로 구분하면 항목을 여러 그룹에 넣을 수 있습니다.
- **Weight**(100): 승자는 이 값으로 가중치를 두어 무작위로 뽑습니다.
- **Group scoring**("Book default", "On", "Off"): 키가 가장 많이 일치한 멤버들이 추첨에 남습니다.
- **Prioritize in group**: 추첨보다 우선합니다. 여럿이면 Order가 가장 낮은 항목입니다. 아직 sticky이거나 켜진 채로 있는 멤버는 모두를 이깁니다.
- **Not triggered by other entries**: 재귀로는 발동하지 않습니다.
- **Does not trigger others**: 그 텍스트에서 다른 키를 찾지 않습니다.
- **Waits for recursion level**(0 = 꺼짐): 재귀의 그 라운드부터만 발동합니다.

## 키가 일치하는 방식

처음 세 가지는 "Book default", "On" 또는 "Off"입니다.

- **Case sensitive**: 키가 쓴 그대로 나타나야 합니다. 단어 형태, 다른 알파벳, 단어 전체 검사가 없습니다. 정규식 키는 이 설정을 무시하며 대소문자를 구분하지 않습니다.
- **Whole words**: 키는 단어 전체와 일치하며, 더 긴 단어의 일부와는 일치하지 않습니다.
- **Word forms**: 우크라이나어와 러시아어 키는 모든 형태와 일치합니다. 네 글자 이상의 대문자로 시작하는 이름은 다른 알파벳에서도 일치합니다.
- **Scan depth**(0 = 책의 설정): 이 항목이 읽는 최근 메시지의 수.
- **Also scan**: 설명, 성격, 시나리오(말하는 카드의 것)와 페르소나.
- **Automation id**: SillyTavern 책을 위해 보관됩니다. Roleplay는 이를 실행하지 않습니다.

## 책의 Rules 탭

### 무엇을 읽나

- **Scan depth**(4): 검색하는 최신 메시지의 수.
- **Include names**(켜짐): 스캔이 "Name: text"를 읽으므로 이름이 키가 될 수 있습니다.
- **Whole words**(켜짐), **Word forms**(켜짐), **Case sensitive**(꺼짐): 책의 항목들의 기본값.
- "If too few entries fire": **Min activations**(0 = 꺼짐)는 이만큼 발동할 때까지 채팅을 더 깊이 읽습니다. **Min activations max depth**(0 = 채팅 전체)는 어디까지 읽을지 제한합니다.

### 얼마나 들어가나

- **Context %**(25): 자리는 모델 컨텍스트의 4분의 1에서 답변 길이를 뺀 크기로 시작합니다. 숫자를 높이면 커지지만, 낮춘다고 작아지지는 않습니다.
- **Budget cap**(0 = 없음): 문자 수로 된 엄격한 상한(토큰 하나에 약 네 글자).
- **Overflow alert**: 보관되어 있지만 아직 경고를 보여 주지 않습니다. 예산 때문에 잘린 것은 What fired에 나옵니다.

### 순서와 연쇄

- **Insertion strategy**: "Character first"(기본값: 채팅 카드들의 책이 먼저 자리를 차지하고 먼저 옵니다), "Global first" 또는 "Evenly"(Order만 따집니다).
- **Group scoring**(꺼짐): 책의 항목들의 기본값.
- **Recursive scan**(켜짐): 발동한 항목의 텍스트에서 더 많은 키를 찾습니다.
- **Max recursion**(2): 첫 라운드를 포함한 스캔 라운드의 총수. 2면 항목이 항목을 한 번 불러올 수 있습니다. 0은 3을 뜻합니다.

### 감싸는 텍스트

- **Format template**(비어 있음: 항목이 그대로 들어감): 책의 모든 항목을 감쌉니다. `{{original}}`이 항목의 텍스트 자리를 표시합니다. "Use default"는 `[Relevant lore: {{original}}]`을 설정합니다.

"By meaning"의 한도(몇 개까지, 얼마나 가까이)는 여기서 조절할 수 없습니다. [[memory]]를 보세요.
