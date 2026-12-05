# AGENTS.md

Goal: keep working **to completion without asking questions** while humans are away from the keyboard.

## Workflow

- **Work on `main` only.** No new branches, no PRs, no force push.
- One unit of work = one GitHub Issue. Use the `gh` CLI.
- When you pick an issue, assign yourself and add the `in-progress` label. Never touch an issue already assigned to someone else.
- Loop: `git pull --rebase` → implement → verify → `git pull --rebase` → on conflict, resolve preserving others' changes → re-verify → `git push`
- Small commits that reference the issue number. The finishing commit includes `Closes #N`.
- When an issue is done, do not stop: pick the next open issue.

## Autonomy

- Do not ask humans questions. If something is ambiguous, make a reasonable assumption, note it in one line as an issue comment, and continue.
- If the same problem fails 3 times, reduce scope or work around it, and note it in an issue comment.
- Forbidden: editing outside the repo, mass deletion, `git reset --hard`, rewriting history, committing secrets, refactoring unrelated to the issue.

## Verification (required before every push)

- Lint, type check, and build pass.
- Run the local server and **click through the core flow in a browser yourself**.
- Zero browser console errors; layout works at mobile width (390px).

## Judge-bot constraints (for all UI)

The judging bot can only click links/buttons, type into input/textarea, and scroll down. It must finish 3 steps within 3 minutes.

- Clickable elements must be `<button>` or `<a>`. No `div` with only an onClick.
- Every input/textarea needs a meaningful `placeholder`.
- Forbidden: native `<select>`, canvas UI, contenteditable, `target="_blank"`, login/auth, any core flow that depends on file upload.
- Put a **"예시 데이터로 체험하기"** (Try with sample data) button at the top of the first screen. The core flow starts there and completes using sample data only.
- If an AI response is slow or fails, fall back to a pre-saved response.
- Never show placeholder text such as lorem, test, or TODO in the UI.

## AI & secrets

- API keys only via server-side environment variables. Never expose them to the client; never ask users for a key.
- Model names via environment variables. Credits are limited: avoid unnecessary repeated calls.
