# AFKATHON 2026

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

### 3. 작업 브랜치 만들기

`main` 브랜치로 이동한 뒤, 각자 작업할 브랜치를 새로 만든다. `main`에 직접 커밋하지 않는다.

```sh
git switch main
git switch -c <브랜치 이름>
```

### 4. PR 올리기

작업을 커밋한 뒤 브랜치를 push하고, GitHub에서 `main`으로 PR을 연다.

```sh
git push -u origin <브랜치 이름>
```
