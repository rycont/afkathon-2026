# AFKATHON 2026

- [행사 페이지](https://gdg.community.dev/events/details/google-gdg-campus-korea-presents-2026-devfest-afk-away-from-keyboard/)
- [심사 기준](https://web-three-steel-62.vercel.app/rubric)

## 개발 환경 설정

### 1. 저장소 만들기

SHA-256 형식을 쓰는 빈 Git 저장소를 만든다.

```sh
mkdir afkathon-2026 && cd afkathon-2026
git init --object-format=sha256
```

### 2. 코드 가져오기

원격 저장소를 연결하고 코드를 받아온다.

```sh
git remote add origin https://github.com/rycont/afkathon-2026.git
git fetch origin
```

### 3. `main`에서 작업하기

따로 브랜치를 만들지 않고 `main` 브랜치에서 바로 작업한다. 여러 명이 같은 `main`에 push하므로, 작업 중에도 10분마다, 그리고 새 작업을 시작할 때 최신 변경을 받아온다. `--autostash`는 커밋하지 않은 변경을 잠시 치워 두었다가 다시 적용한다.

```sh
git switch main
git pull --rebase --autostash origin main
```

### 4. push하기

작업을 커밋한 뒤 최신 변경을 받아오고, 원래 저장소의 `main`에 바로 push한다. 포크나 PR은 필요 없다.

```sh
git pull --rebase origin main
git push -u origin main
```

## 에이전트 도구 3종 초기화

에이전트가 최신 Astro 문서, 이 프로젝트의 Drizzle 설정, Basecoat 마크업 규칙을 함께 쓰도록 세 도구를 준비한다.

| 도구 | 종류 | 설정 위치 |
|---|---|---|
| Astro Docs | MCP (HTTP, `https://mcp.docs.astro.build/mcp`) | `.mcp.json`, `.vibe/config.toml`, `.cursor/mcp.json` |
| Drizzle Kit | MCP (stdio, `npx --no-install drizzle-kit mcp`) | 위와 같음 |
| Basecoat | 스킬 | `.agents/skills/basecoat/`, `.claude/skills/basecoat/` |

### 1. 의존성 설치

Drizzle MCP는 프로젝트에 설치된 `drizzle-kit`(1.0.0-rc.6 이상)을 쓴다. 먼저 의존성을 설치하고 실행되는지 확인한다.

```sh
npm install
npx --no-install drizzle-kit --version   # drizzle-kit: v1.0.0-rc.6
```

### 2. MCP 서버 등록 (클라이언트별)

- **Claude Code**: 저장소의 `.mcp.json`을 자동으로 읽는다. 저장소에서 `claude`를 실행하고 `astro-docs`, `drizzle` 승인 창에서 허용한다. `claude mcp list`로 두 서버가 보이는지 확인한다.
- **Mistral Vibe**: 저장소의 `.vibe/config.toml`을 읽는다. 저장소에서 `vibe`를 실행하고, 폴더 신뢰를 묻으면 허용한다.
- **Cursor**: 저장소의 `.cursor/mcp.json`을 읽는다. Settings → MCP에서 두 서버를 켠다.
- **Codex**: 프로젝트 설정 파일이 없으므로 한 번 등록한다.

  ```sh
  codex mcp add astro-docs --url https://mcp.docs.astro.build/mcp
  codex mcp add drizzle -- npx --no-install drizzle-kit mcp
  ```

  또는 `~/.codex/config.toml`에 직접 적는다.

  ```toml
  [mcp_servers.astro-docs]
  url = "https://mcp.docs.astro.build/mcp"

  [mcp_servers.drizzle]
  command = "npx"
  args = ["--no-install", "drizzle-kit", "mcp"]
  ```

Windows에서 클라이언트가 `npx`를 찾지 못하면 `command`를 `cmd`로, `args` 앞에 `"/c", "npx"`를 붙인다.

### 3. 스킬

- **Basecoat**: 저장소에 커밋되어 있다. Claude Code는 `.claude/skills/basecoat/`, Codex·Cursor·Vibe 등은 `.agents/skills/basecoat/`를 읽는다. 원본은 [hunvreus/basecoat](https://github.com/hunvreus/basecoat/blob/main/skills/basecoat/SKILL.md)(MIT)이고, 심사 봇 규칙을 덧붙였다.
- **Drizzle**: `drizzle-kit`에 들어 있는 스킬을 설치한다. `.agents/skills/drizzle/`에 설치되고 Claude Code용 링크도 만들어진다.

  ```sh
  npx --no-install drizzle-kit skills
  ```

## 배포

배포 대상은 **Cloudflare Workers + Static Assets**(`wrangler deploy`)이다. Astro 7의 `@astrojs/cloudflare` 어댑터는 v13부터 Cloudflare Pages 배포를 지원하지 않고, 이 앱은 요청마다 D1을 읽고 쓰므로 정적 Pages로 내릴 수도 없다.

### CI가 하는 일 (`.github/workflows/ci.yml`)

| 시점 | 잡 | 내용 |
|---|---|---|
| PR, `main` push, 수동 실행 | `E2E and build` | `npm ci` → `npx playwright install --with-deps chromium` → `npm run db:migrate:local` → `npm run build` → `npm run test:e2e` → 아티팩트 업로드 |
| `main` push, 위 잡 통과 후 | `Deploy to Cloudflare Workers` | `wrangler d1 migrations apply DB --remote` → `worker-build` 아티팩트 복원 → `wrangler deploy` |

- `worker-build` 아티팩트(`dist/` + `.wrangler/deploy/`)는 E2E가 통과한 뒤에만 올라간다. 배포 잡은 다시 빌드하지 않고 이 아티팩트를 그대로 배포한다.
- `playwright-report`, `screenshots` 아티팩트는 E2E가 실패해도 올라간다.
- 아래 시크릿 두 개가 없으면 배포 잡은 경고(`Deploy skipped`)만 남기고 성공으로 끝난다. 검증 잡 결과에는 영향이 없다.
- 배포된 주소는 배포 잡의 Summary와 `Deploy` 단계 로그에 나온다.

### 1회 준비 절차 (사람이 한 번만)

1. D1 데이터베이스를 만든다. 출력된 `database_id`를 `wrangler.jsonc`의 `d1_databases` 항목(`binding`이 `DB`인 것)에 넣고 커밋한다.

   ```sh
   npx wrangler login
   npx wrangler d1 create afkathon-2026
   ```

2. Cloudflare 대시보드 → My Profile → API Tokens에서 토큰을 만든다. `Edit Cloudflare Workers` 템플릿에 **Account → D1 → Edit** 권한을 더한다.
3. 저장소 시크릿 두 개를 등록한다(Settings → Secrets and variables → Actions). 계정 ID는 `npx wrangler whoami`로 확인한다.

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN -R rycont/afkathon-2026
   gh secret set CLOUDFLARE_ACCOUNT_ID -R rycont/afkathon-2026
   ```

4. Worker에 Gemini API 키를 시크릿으로 넣는다. 모델 이름은 `wrangler.jsonc`의 `vars.GEMINI_MODEL`이다. 키가 없어도 앱은 캐시된 예시 응답으로 동작한다.

   ```sh
   npx wrangler secret put GEMINI_API_KEY
   ```

5. `main`에 push하거나 Actions → CI → Re-run으로 배포 잡을 다시 돌린다.

### 수동 배포

```sh
npm run build
npm run db:migrate:remote
npx wrangler deploy
```

## 예시 강의 데이터

심사 봇 핵심 흐름은 Gemini 없이 아래 예시 데이터와 미리 저장한 응답만으로 끝까지 동작한다.

| 위치 | 내용 |
|---|---|
| `public/sample/week01/`, `week02/` | 슬라이드 7장(`slide-NN.svg`), 강의 음성(`lecture.mp3`, 1:23 / 1:16), 대본(`transcript.md`) |
| `src/data/sample/weekNN.lecture.json` | 원본: 슬라이드 내용과 문장 단위 대본 (운영체제 1주차 프로세스와 스레드, 2주차 CPU 스케줄링) |
| `src/data/sample/weekNN.timings.json` | 문장별 시작·끝 시각 (음성에서 측정) |
| `src/data/sample/weekNN.preprocess.json` | 캐시: 슬라이드별 핵심 개념 + 예습 질문 |
| `src/data/sample/weekNN.chunks.json` | 캐시: 30초 청크(2초 겹침) 전사와 슬라이드 정렬 |
| `src/data/sample/weekNN.feedback.json` | 캐시: 예시 필기와 피드백 (놓친 핵심 · 오개념 · 연결, 근거 포함) |
| `src/data/sample/weekNN.wiki-update.json`, `wiki/after-weekNN/` | 캐시: 수업 종료 후 위키 변경 내역과 OKF v0.2 번들 |
| `src/data/sample/weekNN.quiz.json` | 캐시: 복습 퀴즈 3문항 |
| `src/data/sample/week02.connections.json` | 캐시: 2주차 → 1주차 개념 연결 |

D1에 넣기: `npm run db:migrate:local && npm run db:seed:local` (원격은 `db:seed:remote`). 코스 `운영체제`(slug `os`)의 1·2주차 강의, 슬라이드 7장씩, 전사 청크 3개씩, 1주차 위키(`wiki/after-week01`의 개념 7개)를 넣는다. 다시 실행하면 이 코스의 행(사용자가 추가한 필기·피드백·퀴즈 포함)을 지우고 새로 넣는다. 행 id는 실행마다 바뀌므로 코드에서는 slug와 주차로 강의를 찾는다.

모든 근거는 `{ week?, slide, t: "mm:ss", quote }` 형식이다. `npm run sample:build`는 슬라이드 · 대본 · 청크를 다시 만들고, 모든 근거의 슬라이드 번호 · 타임스탬프 · 인용문이 실제 대본과 맞는지, OKF 번들이 규격에 맞는지(필수 `type`, 링크, 2주차가 1주차 내용을 지우지 않았는지) 검사한다.

음성 생성: Windows 한국어 TTS(Microsoft Heami)로 문장마다 합성해 이어 붙였다. `powershell -ExecutionPolicy Bypass -File scripts/sample/tts-lecture.ps1 -Week 1` → `node scripts/sample/encode-mp3.mjs %TEMP%\afk-week01.wav public/sample/week01/lecture.mp3` → `npm run sample:build`

## 로컬 실행

Astro 7(SSR) + Cloudflare Workers(`@astrojs/cloudflare`) + D1(Drizzle ORM) 구성이다. Node 22 이상이 필요하다.

```sh
npm ci
cp .dev.vars.example .dev.vars   # GEMINI_API_KEY 입력 (없으면 캐시 응답 사용)
npm run db:migrate:local   # 로컬 D1(.wrangler/state/v3/d1)에 drizzle/d1/*.sql 적용
npm run dev                # http://localhost:4321
```

| 스크립트 | 내용 |
|---|---|
| `npm run dev` | 개발 서버 (workerd 런타임, 포트 4321) |
| `npm run build` | `wrangler types` → `astro check` → `astro build` (`dist/`, `.wrangler/deploy/`) |
| `npm run preview` | 빌드 결과를 workerd로 실행 (포트 4321) |
| `npm run check` | `astro check` (타입 검사) |
| `npm run test:unit` | `node --test tests/unit/` (Gemini 클라이언트 등 단위 테스트) |
| `npm run cf:types` | `wrangler.jsonc`에서 `worker-configuration.d.ts` 재생성 (`env.DB` 타입) |
| `npm run db:generate` | `src/db/schema.ts` 변경 → `drizzle/<ts>_<name>/migration.sql` 생성 후 `drizzle/d1/*.sql`로 평탄화 |
| `npm run db:migrate:local` | `wrangler d1 migrations apply DB --local` |
| `npm run db:migrate:remote` | `wrangler d1 migrations apply DB --remote` |

- D1은 `import { db, ideas } from './src/db'` 형태로 쓴다. 바인딩 이름은 `DB`, 마이그레이션 디렉터리는 `drizzle/d1`이다.
- `wrangler.jsonc`를 바꾸면 `npm run cf:types`를 다시 실행한다.
- Gemini는 서버에서만 `import { gemini } from './src/lib/gemini-env'`로 호출한다. `fallback`(캐시 응답)이 필수이고, 키가 없거나 8초 안에 응답이 없거나 JSON이 깨지면 그 값을 돌려준다. 예시 데이터 경로는 `preferCache: true`로 Gemini를 건너뛴다.
- AI 에이전트 환경에서는 Astro가 `astro dev`/`astro preview`를 백그라운드로 띄운다. 끌 때는 `npx astro dev stop` / `npx astro preview stop`을 쓴다. Playwright처럼 서버가 포그라운드에 있어야 하는 도구는 `ASTRO_PREVIEW_BACKGROUND=1 npm run test:e2e`처럼 실행한다. CI와 일반 터미널은 해당 없다.
