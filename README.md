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
