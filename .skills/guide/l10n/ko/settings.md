<!-- source: 97ea7c4d84d9 -->
# Roleplay 설정이 있는 곳

Roleplay에는 모든 것을 위한 단일 설정 페이지가 없습니다. 설정은 그것이 바꾸는 것 근처에 있으며, 그중 두 가지는 메인 Molfar Vertep 설정에 있습니다. 이 페이지는 찾아가는 길잡이입니다.

## 혼동하지 말아야 할 두 가지 설정

- **기본 설정** Molfar Vertep(전체 페이지의 톱니): 모델과 연결, 전체 프로필 백업, 업데이트. 모델은 거기서 고르고 시험하세요. [[vertep:settings]]와 [[vertep:models]] 참조. 거기서 별표한 모델은 채팅에서 빠른 전환으로 나타납니다.
- **Roleplay settings**: 홈 헤더의 "Roleplay settings" 버튼(휴대폰에서는 메뉴 안). 기본 설정에도 이 앱이 나열됩니다. 맨 위의 "App settings" 아래에서 앱(거기서의 이름은 "Vertep")을 누르면 이 페이지가 열립니다. 구역은 여섯 개입니다: Appearance, Chat behaviour, Streaming, Import, My data, Guide. 맨 위의 검색창은 설정과 작업을 다른 단어로도 찾아 해당 행으로 이동합니다. 슬라이더에는 − 및 + 버튼과 초기화가 있습니다.

구역이 하는 일을 간단히 보면: Appearance는 모양에 관한 모든 것을 한 페이지에 모았고, 모든 변경을 한꺼번에 보여 주는 채팅 예시가 있습니다: **Language and theme**, **Chat text**(글꼴, 크기, 간격, 따옴표), **Layout**(채팅 너비, 인터페이스 크기, 아바타) 그리고 접힌 **More: text colours and CSS**. 각 블록에는 자체 **Defaults** 버튼이 있고, 그 뒤의 안내로 모든 것을 되돌릴 수 있습니다. Chat behaviour에는 How I write, What stands under messages, Pictures and the map, More 그룹의 스위치가 있으며, Enter로 보내기, "Ask before deleting chats", "Character sprites", "Spell check in the message box", "Autocorrect in the message box" 같은 것들이 있습니다(마지막 둘은 기본적으로 꺼져 있습니다. 맞춤법 검사는 철자가 틀린 단어에 밑줄을 긋고 수정안을 제시하는데, 지어낸 이름에는 빨간 줄이 많이 생깁니다. 자동 고침은 키보드가 단어를 바꾸게 하는데, 전화에서는 별표, 따옴표, 매크로와 충돌할 수 있습니다. 둘 다 메시지 입력창과 확장 편집기에 적용됩니다). Streaming은 답장을 쓰는 대로 보일지 다 쓴 뒤에 보일지 고릅니다. Custom CSS는 맨 아래의 **Save changes**로 적용되며, 그 전에 페이지를 떠나도 입력한 내용은 유지됩니다. 채팅과 도우미의 모델은 여기 없습니다: **Game setup → Models**에 있으며, 각 카드가 지금 어떤 모델로 실행되는지와 그 출처를 알려 줍니다("Character writing"이 "Structure it", "Fill empty", Soul rating을 맡습니다). Import는 프리셋, 캐릭터, regex 스크립트, 로어북, 채팅을 들여옵니다(SillyTavern 프리셋은 선택 목록이 Choices로, 작성자의 설명이 메모로, "do not touch" 블록이 잠긴 채로 들어오고, 변수는 그곳에서처럼 작동하며 다른 매크로를 담는 값도 포함됩니다. Roleplay에서 내보낸 프리셋은 모든 Choices와 함께 돌아옵니다). 백업 zip은 **My data**에서 복원합니다(Import에 그곳으로 안내하는 버튼이 있습니다). 그곳의 **Restore**는 먼저 파일에 무엇이 있는지 알려 주고 묻습니다. zip으로 압축한 SillyTavern 데이터 폴더 또는 SillyTavern의 "Download Backup" zip도 받습니다. 캐릭터, 로어북, 프리셋, 페르소나, 그룹, 채팅이 들어오고(그룹은 카드 파일 이름으로 이어진 멤버, 꺼진 멤버, 그룹의 응답 방식, 그룹 자신의 채팅을 유지합니다. 카드가 zip에 없는 멤버는 가져오기 메모에 표시됩니다), 캐릭터의 스프라이트 폴더(`characters/<Name>/joy.png` 등)는 그 캐릭터의 표정 그림이 됩니다. 큰 라이브러리는 여러 부분으로 나뉘어 차례로 전송되며, 카드가 아닌 그림(배경, 썸네일)은 제외되고, 채팅 백업, 벡터 인덱스, 설치된 확장 기능(저장된 regex 스크립트는 남습니다), 사용자 파일, 키도 마찬가지입니다. 약 3 MB를 넘는 채팅 하나는 가져오지 않은 항목으로 표시됩니다. 그 채팅만 "Chats"로 따로 가져오세요. My data는 Roleplay 자체 데이터를 zip으로 저장하고 복원하며(전체 프로필은 기본 설정의 Backup이 저장합니다), 맨 아래에 **Reset look and settings**가 있고, "Delete files of deleted chats"도 있습니다. 4.214.0 버전 이전에 삭제한 채팅은 Dashboard, 세계, 에이전트 기록을 남겼으며, 이 버튼은 그 수를 알려 주고 확인하면 영구히 삭제합니다. Guide는 첫 채팅의 안내 투어와 "What's new"를 보이거나 숨깁니다.

## Roleplay의 다른 곳에 있는 설정

- **Dashboard**: 그 "Settings" 버튼. 탭은 Sensor, Event vocabulary, "What the model sees", "Tune with Molfar". [[dashboard]] 참조.
- **Litopys**: 라이브러리의 톱니 "Litopys settings". [[litopys]] 참조.
- **World DM**: 채팅 헤더의 World 시트와 World 구역. "World settings"에 DM 모델이 있습니다. [[world-dm]] 참조.
- **Agents**: 캔버스의 Agents 보드와 "Agent sets" 보드, 채팅의 Agents 탭. [[agents]] 참조.
- **프롬프트와 샘플링**: **Presets** 구역(전환할 구역, 변수, 샘플러, 최종 요청 미리보기)과 한 채팅용 캔버스 Prompt 보드. 채팅의 Preset 패널은 프리셋 이름 아래에 "Works with" 줄을 보여 줍니다. 이 채팅의 기능 중 프리셋에 규칙이 있는 것(Dashboard, Litopys, World DM, 주사위 등)과, 그중 이 채팅에서 꺼져 있는 것이 나옵니다.
- **카드 자체**: 편집기 탭, 색상, 정규식, 고급 옵션 포함. [[characters]] 참조.
- **Lorebooks**: 각 책은 자체 규칙(스캔 깊이, 크기 상한, 전역 스위치)을 가집니다. [[memory]] 참조.
- **Inbox**에는 무엇을 당신을 기다리는 것으로 셀지 종류별로 정하는 스위치가 있습니다. Litopys 설정의 Notices 블록(사실, 초상 블록, 습관, 퀘스트, 실패)에 있고, 영혼용 스위치는 Dashboard 설정에 있습니다("Tell me about proposed souls"). 채팅 알림에서는 종류마다 고유한 색이 있습니다([[litopys]] 참고).

## 도구

**도구** 구역은 탭 행이며 모델용 도구(도구 호출 같은 플러그인 패널), 텍스트 및 음성, 시스템으로 묶입니다.

- **Regex**: 켠 곳에서만 작동하는 찾아 바꾸기 스크립트. Flags 상자에 플래그가 없는 스크립트는 첫 번째 일치만 바꿉니다(모든 일치에는 `g`를 추가하세요. SillyTavern 가져오기는 패턴이 말한 것을 유지합니다). 너무 오래 걸리거나, 한 메시지에서 결과가 약 300만 자를 넘게 커질 스크립트(빈 문자열과 모든 곳에서 일치하는 패턴에 래퍼를 대체물로 둔 경우)는 건너뛰고 텍스트는 원래대로 표시됩니다.
- **Translation**: 제공자, 두 언어, 자동 번역 모드. 열린 채팅도 번역합니다.
- **Image Generation**: 채팅 모델이 장면을 설명하고 이미지 모델이 그립니다. 기본적으로 꺼져 있습니다. 대화형 모드를 켜면 각 프롬프트를 먼저 확인합니다.
- **TTS**: 답장을 소리 내어 읽습니다. 기본적으로 꺼져 있습니다.
- **Data Bank**: 검색에 쓰는 텍스트 문서([[memory]]).
- **Backgrounds**: 채팅 뒤에 놓이는 그림.
- **MCP**: 엔진이 공유하는 도구 서버. 각각 이 앱에서는 꺼진 상태로 시작합니다. 필요한 것을 켜세요.
- **Plugins**: 앱 뒤에서 어떤 플러그인이 돌고 각각 무엇을 할 수 있는지 보여 줍니다. 설치, 활성화, 비활성화는 여기가 아니라 Molfar Vertep의 플러그인 버튼에서 합니다.
- **Tool Calling**(모델용 도구 안): 모델이 쓰는 동안 도구를 쓸 수 있게 합니다. Dice Roller와 Picture가 내장되어 있으며, 켜기 전까지 꺼져 있습니다.

그 밖에: **Shortcuts**에는 빠른 답장이 있으며, 이벤트에서 스스로 실행될 수 있습니다. Appearance에서 테마는 팔레트를 즉시 바꾸고, 텍스트 색상은 대사와 서술을 다시 칠하며, Custom CSS는 맨 마지막에 적용됩니다. 채팅 하나에 자체 CSS를 둘 수도 있습니다: 채팅에서 **⋮** 메뉴 > **Chat CSS**(휴대폰에서는 **Menu** > **Looks**). 입력하는 대로 보이며, 그 채팅에만 적용되고, 전역 Custom CSS와 캐릭터의 CSS보다 우선합니다.

[[index]]로 돌아가기.
