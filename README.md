# 떠 있는 투두

노트북에 상시 띄워 두는 플로팅 투두 위젯. 한 줄로 등록하고, Claude 세션에서 보낸 작업이
같은 목록으로 들어온다.

- 페이지: https://claude.ai/artifact/Vycv5sM2wbFkrY98gYbWD8
- slug: `eaa7aaca-87f5-4c76-bb8d-956313a0ee33`
- 소스: `index.html` 한 장 (프레임워크 없음)

## 구조

```
index.html  ──published──▶  아티팩트
                               ├─ capability: desktop  → 플로팅 창·전역 단축키·메뉴바·알림
                               ├─ capability: db       → 할 일 저장소 (Claude가 읽고 쓴다)
                               └─ capability: user     → 뷰어 식별
로컬 localStorage  ─ 거울 사본. db 가 없을 때(로그아웃·오프라인)도 혼자 돌아간다.
```

저장은 db 가 진실 소스, localStorage 는 즉시 그리기용 사본. db 없이 만든 항목은
`localOnly` 로 표시되고, 다음에 db 가 붙으면 "올리기" 띠가 떠서 수동으로 올린다.
(자동 병합하지 않는다 — 지운 항목이 되살아나는 사고를 막기 위해.)

## 네 갈래

| lane | 뜻 | 특징 |
| --- | --- | --- |
| `routine` | 매일·정기로 하는 일 | 날짜가 바뀌면 다시 체크 대상. 연속 일수(streak)를 센다 |
| `must` | 해야 하는 일 | 기한·지남 표시 |
| `want` | 하고 싶은 일 | 기한 압박 없음 |
| `goal` | 이뤄야 하는 일 | 단계(steps) 진행도 |

## 한 줄 입력 해석

입력창에 그냥 쓰면 갈래·반복·기한·알림을 뽑아내고, 뽑아낸 말은 제목에서 뺀다.

| 쓰는 말 | 결과 |
| --- | --- |
| `매일` / `평일`(주중·월~금) / `주말` / `매주 월수금` | routine + 반복 |
| `오늘` `내일` `모레` `금요일` `이번주 금요일` `다음주 화요일` | 기한 |
| `12/24` `1월 3일` | 기한 |
| `9시` `오후 3시` `14:30` `9시 30분` | 알림 시각 |
| `!` `!!` `!!!` / `중요` `급함` | 우선순위 |
| `#루틴` `#해야` `#하고싶` `#목표` | 갈래 지정 |
| `하고 싶`·`언젠가`·`버킷` / `목표`·`달성` | 갈래 추정 |

주 기준은 월요일 시작. `다음주 화요일` = 다음 주 월요일 + 1일.

## Claude 에서 보내기

작업하던 Claude 창에 이렇게 말하면 된다.

```
떠 있는 투두 위젯에 할 일을 넣어줘.
아티팩트: https://claude.ai/artifact/Vycv5sM2wbFkrY98gYbWD8
db_write 로 tasks/<새 id> 에 쓰고, 필드 규칙은 그 db 의 meta/schema 문서를 봐.
lane 은 routine / must / want / goal 중에 골라줘.

- 여기에 할 일을 적는다
```

Claude 쪽 도구는 `mcp__claude-artifacts__db_write` (읽기는 `db_list` / `db_get`).
새 문서는 `ifVersion` 없이 `set`, 기존 문서는 먼저 읽어 `version` 을 `ifVersion` 으로 넘긴다.
필드 규칙 전문은 db 의 `meta/schema` 문서에 들어 있다.

### 저장 구조

```
tasks/<id>     할 일 한 건
meta/schema    필드 규칙 (Claude 가 읽는 설명서)
```

`tasks/<id>` 의 주요 필드: `title` `lane` `repeat` `repeatDays` `due` `remindAt`
`pri` `done` `doneAt` `lastDone` `recent` `streak` `steps` `note` `pinned` `order` `source`.
`streak` 은 참고값이고, 실제 연속 일수는 위젯이 `recent` 배열로 다시 계산한다.

## 데스크톱 앱으로 설치

1. Claude 데스크톱 앱에서 위 페이지를 연다.
2. 아티팩트 메뉴 → **앱으로 설치**.
3. 설치된 앱을 열면 뜨는 "플로팅 위젯으로 전환" 띠에서 **허용** 한 번.
   (overlay = 항상 위·테두리 없는 창, shortcuts = 전역 단축키, menu-bar = 메뉴바 아이콘, notifications = 알림)

권한 허용은 **새 버전을 발행할 때마다 다시 물어본다.** 페이지를 고쳐 올렸으면 앱에서 한 번 더 허용해야
플로팅 상태로 돌아온다.

## 단축키

| 키 | 하는 일 |
| --- | --- |
| `⌘K` / `Ctrl+K` | 입력창으로 |
| `⌘1`~`⌘4` | 갈래 바꾸기 |
| `Enter` | 등록 · `Esc` 비우기/닫기 · `⌘Z` 되돌리기 |
| `Alt+Shift+T` | (앱) 어디서든 위젯 띄우고 바로 입력 |
| `Alt+Shift+G` | (앱) 유령 모드 — 클릭이 바탕화면으로 통과 |

## 고칠 때

`index.html` 을 고치고 같은 slug 로 다시 발행한다.

```
mcp__claude-artifacts__publish_files
  slug=eaa7aaca-87f5-4c76-bb8d-956313a0ee33
  base_version=<현재 live 버전>
  files=[{as:"index.html", path:"index.html"}]
```

작은 수정은 `edit_version` 이 더 싸다. capability 선언은 이미 되어 있으니 건드리지 않는다
(`declare_capabilities` 는 넘긴 목록으로 **통째로 덮어쓴다** — 빠뜨리면 기능이 꺼진다).

`ARTIFACT_URL` / `ARTIFACT_SLUG` 상수가 페이지 안에 박혀 있다. 아티팩트를 새로 만들면 두 값을 바꿔야
메뉴바의 "Claude에서 열기"와 안내 문구가 맞는다.
