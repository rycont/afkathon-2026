# DESIGN.md

UI 기준 문서. 값은 `src/styles/global.css`와 `src/components/**`의 현재 코드에서 옮겼다. 코드가 바뀌면 이 문서도 같이 고친다. 심사 봇 제약(AGENTS.md > Judge-bot constraints)이 이 문서보다 우선한다.

## 기반

- Tailwind CSS 4 + Basecoat(`@import "basecoat-css"`). 손으로 만든 스타일 대신 Basecoat 클래스를 쓴다: `.btn`, `.card`, `.field`, `.badge`, `.textarea`.
- 변형은 클래스가 아니라 `data-variant`로 준다: `outline`, `secondary`, `ghost`. 크기는 `data-size="sm"`. `badge-secondary` 같은 클래스 이름은 쓰지 않는다.

## 토큰 (`src/styles/global.css`)

| 토큰 | 값 | 용도 |
| --- | --- | --- |
| `--font-sans` | `"Pretendard Variable", Pretendard, ui-sans-serif, system-ui, …, "Noto Sans KR", sans-serif` | 전체 본문 |
| `--brand` | `oklch(0.546 0.245 262.881)` (#2563eb, 흰 배경 5.17:1) | 강조, 기본 버튼 |
| `--brand-foreground` | `oklch(1 0 0)` | brand 위 글자 |
| `--brand-soft` | `oklch(0.97 0.014 254.604)` (#eff6ff) | 강조 배경 |
| `--primary` / `--primary-foreground` | `var(--brand)` / `var(--brand-foreground)` | Basecoat 기본 버튼 |
| `--ring` | `var(--brand)` | 포커스 링. 링크·버튼은 `:focus-visible`에서 2px 실선 + 2px offset |
| `--muted-foreground` | `oklch(0.52 0 0)` (#696969, 흰 배경 5.51:1, `bg-muted` 5.05:1) | 보조 글자 |
| `--feedback-missed` / `-soft` | `oklch(0.473 0.137 46.201)` (#b45309) / `oklch(0.987 0.022 95.277)` (#fffbeb) | 놓친 핵심 |
| `--feedback-misconception` / `-soft` | `oklch(0.505 0.213 27.518)` (#b91c1c) / `oklch(0.971 0.013 17.38)` (#fef2f2) | 오개념 |
| `--feedback-connection` / `-soft` | `oklch(0.491 0.27 292.581)` (#6d28d9) / `oklch(0.969 0.016 293.756)` (#f5f3ff) | 연결 |

Tailwind에서는 `@theme inline`을 거쳐 `bg-brand`, `text-feedback-missed`, `bg-feedback-connection-soft`처럼 쓴다. 글자 토큰은 흰 배경과 자기 soft 배경에서 모두 4.5:1 이상을 유지한다.

## 컴포넌트 규칙

- **피드백 카드** (`NoteFeedback.astro`): `.card` 안에 종류 `.badge`(아이콘 + 놓친 핵심/오개념/연결)와 `aria-label="근거"` 목록을 둔다. 색은 위 feedback 토큰만 쓴다.
- **근거 링크**: 슬라이드는 `#slide-N`, 전사는 `#chunk-N`으로 같은 페이지 안을 가리킨다. 라벨은 `슬라이드 N`, `MM:SS` 또는 `N주차 슬라이드 M · MM:SS`(연결 카드). 모양은 `.evidence-chip`(높이 32px 이상)이고, 화면 낭독기용으로 `<span class="sr-only">근거: </span>`를 라벨 앞에 둔다. 인용문은 칩 아래 줄에 둔다.
- **연결 카드** (`WeekConnections.astro`, `FinishClass.astro`의 미리보기): `.card` 목록에 `N주차 · 개념` → 이전 주차 위키 링크, 메시지, 근거 링크 순서로 둔다. 섹션 머리에는 `누적` badge(`data-variant="outline"`)를 붙인다.
- **상태 줄**: `role="status"` + `text-sm text-muted-foreground`, 오류는 `role="alert"` + `text-destructive`. 완료 문구 `수업 정리가 완료되었습니다.`는 바꾸지 않는다.
- **대기 상태**: 결과 자리에 같은 크기의 스켈레톤(`bg-muted animate-pulse motion-reduce:animate-none`)을 둔다. 다시 누르면 같은 작업을 반복하는 버튼은 성공 뒤 라벨을 바꾸고 `data-variant="secondary"`로 낮춘다(예: `다시 정리하기`).

## 말투와 문구

- 제품 이름은 `옆자리`다. 첫 화면과 문서 제목에서 처음 소개할 때는 `강의를 같이 듣는 AI 스터디 파트너`를 함께 쓰고, 안쪽 페이지 제목은 `… · 옆자리`로 끝낸다.
- 화면 문구는 한국어 존댓말로 쓰고, 안내와 오류는 해요체를 쓴다. 예: `피드백을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.`
- 핵심 라벨은 고정한다: `예시 데이터로 체험하기`, `피드백 받기`, `수업 종료 · 위키 업데이트`, placeholder `수업을 들으며 필기를 적어 보세요`.
- lorem, test, TODO 같은 자리 표시 문구와 더미 데이터는 쓰지 않는다.
