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

따로 브랜치를 만들지 않고 `main` 브랜치에서 바로 작업한다.

```sh
git switch main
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
