# AGENTS.md

Goal: keep working **to completion without asking questions** while humans are away from the keyboard.

## Product

**옆자리 (Yeopjari, "the seat next to you"):** an AI study partner that listens to the lecture with you and gets smarter as the course goes on. Its core purpose is to cut the effort of reviewing and organizing notes. All AI features use the Gemini API. Read this section before any feature issue.

**Why it beats NotebookLM, ChatGPT, and Clova Note:**
1. It listens live during class, processing audio in 30-second chunks instead of summarizing materials afterward.
2. Knowledge accumulates across the course: a per-course wiki is updated after every lecture, and new lectures are linked to concepts from earlier weeks.

**Target:** the demo persona is one university student taking one major course (Operating Systems), with two weeks of lectures. Expansion story, for the pitch only: K-12 classes and workplace meetings, using the same pipeline with different prompts.

**Features:**
1. **Preprocess materials:** lecture PDF → per-slide key concepts and preview questions.
2. **Listen together:** record audio in 30-second chunks (2-second overlap, ordered by chunk index) → Gemini transcribes each chunk and aligns it to the current slide. Use plain `generateContent`, not the Live API.
3. **Note feedback:** the user writes notes (text, or a photo of handwritten notes) → Gemini returns only three kinds of feedback, each with evidence (slide number + transcript timestamp):
   - Missed key point: emphasized in the lecture but missing from the notes
   - Misconception: the notes contradict the lecture
   - Connection: "This links to concept X from week 1"

   Trigger feedback on note save and every ~90 seconds (3 chunks), never more often.
4. **End of class:** update the course wiki and generate 3 review quiz questions.
5. **Accumulation (the key demo moment):** when week 2 is loaded, the app points out links to week 1 concepts.

**Knowledge storage: Open Knowledge Format (OKF).** OKF is Google's open spec that formalizes the LLM-wiki pattern: a directory of markdown files, one file per concept, where the file path is the concept ID and each file has YAML frontmatter (follow the official spec for required fields). Example paths: `course/concepts/<slug>.md`, `course/lectures/week01.md`. A merge appends to existing concept files (refine the definition, add "reappears in week N", link related concepts) and never deletes existing content. Every wiki entry has an "Edit" button.

**Core flow for the judge bot** (must never break; ≤ 3 minutes):
1. Click **"예시 데이터로 체험하기"** → the week 1 sample lecture opens (PDF + 60–90 s of audio, preloaded on the server), and transcript chunks appear next to the slides.
2. Type a note into the textarea → click **"피드백 받기"** → feedback with evidence appears.
3. Click **"수업 종료 · 위키 업데이트"** → the wiki is updated, 3 quiz questions appear, and week 2 connections are shown.

The sample-data path falls back to cached responses when Gemini is slow or fails. File upload and the microphone are human-only features; the core flow must not depend on them.

**Out of scope:** reinforcement learning, separate memory servers (such as Hindsight), login, and pen/canvas note-taking (stretch only).

**Stretch (only after the core flow works):** an MCP server that exposes the wiki to other agents: `search_concepts`, `get_concept`, `get_lecture_summary`.

**Product-specific scoring notes** (general rules are under Contest):
- Show evidence on every AI output and make it easy to correct.
- Use realistic sample content only; never show dummy text.
- Submission numbers: review-note time before vs. after, and lectures per week × minutes saved per lecture.

## Contest

2026 DevFest AFK (Away From Keyboard), 2026-12-05 12:30–19:00 KST. AI judges score the product at the end of the day. Source of truth: the [rubric](https://web-three-steel-62.vercel.app/rubric), which is a pre-release version; if it differs from this summary, the rubric wins. [Event page](https://gdg.community.dev/events/details/google-gdg-campus-korea-presents-2026-devfest-afk-away-from-keyboard/).

**Topic:** a product that improves productivity in work, study, research, job prep, or life admin, for students, job seekers, and workers, developers or not. Productivity must be the core purpose: a topic gate multiplies the total (≥8 ×1.00, 5–8 ×0.85, 3–5 ×0.60, <3 ×0.35).

**Score** = gate × (0.34·A + 0.33·B + 0.33·C). Three AI judges (founder, engineer, investor) score each item 0–10 three times; the median counts.

- **A. Works as intended** (judged only from the browser bot run):
  - A1 core flow: all 3 submitted steps succeed (40%)
  - A2 deployed and stable: no console errors, mobile screenshot layout intact (20%)
  - A3 every planned feature is visible in the browser (25%)
  - A4 polish: production copy and feedback, no dummy data or broken images (15%)
- **B. Breadth of users** (submission docs, cross-checked with the browser):
  - B1 universal problem (25%)
  - B2 a non-developer gets the core result in a few clicks with no explanation (35%). Adding a to-do item is not a result.
  - B3 no prerequisites: no user API key, external account, or install (25%)
  - B4 reach: target population with a count, who uses it, and when (15%)
- **C. Real productivity impact:**
  - C1 measured before/after, with the method (30%)
  - C2 beats a named substitute, including using a general AI chatbot directly (25%)
  - C3 per-user frequency × per-use time saved, with the math shown (25%)
  - C4 trustworthy output: source citations, a review step, or easy correction, shown working (20%)

**Evidence rules:**
- B and C scores are capped unless backed by numbers or proper nouns. Without them, most items cap at 5 or 6, and "we will/plan to" counts as intent, not evidence.
- Claims that rely on features not seen working in the browser cap at 6. Features that visibly failed cap at 4.
- Interviews or measurements of 3+ people outside the team on the event day count if who, how many, and how are recorded. Document length earns nothing.

What this means for the build: deliver the core result itself (not just data entry) from sample data in 3 steps, ship every feature the plan promises, and make C4 trust features (sources, review, edit) visible in the UI.

## Workflow

- **Work on `main` only.** No new branches, no PRs, no force push.
- One unit of work = one GitHub Issue. Use the `gh` CLI.
- When you pick an issue, assign yourself and add the `in-progress` label. Never touch an issue already assigned to someone else.
- Remove the `in-progress` label when you close the issue (`gh issue edit N --remove-label in-progress`); closing does not remove it. If you give up an issue unfinished, also unassign yourself.
- Issues list prerequisites under `선행`. Pick only an issue whose prerequisites are all closed, lowest number first.
- Loop: `git pull --rebase` → implement → verify → `git pull --rebase` → on conflict, resolve preserving others' changes → re-verify → `git push`
- While working, run `git pull --rebase --autostash` at least every 10 minutes and whenever you start a new issue, so you build on teammates' latest changes and conflicts stay small.
- Small commits that reference the issue number. The finishing commit includes `Closes #N`.
- When an issue is done, do not stop: pick the next open issue.
- New issues use these sections: `목표`, `작업`, `선행` (if any), `클로징 조건` (checkboxes), `근거 (클로징 시 첨부)`. Close only when every checkbox has evidence (commit SHA, command output, CI link, or screenshot) in the closing comment.

## Agent tools

Set up per [README > 에이전트 도구 3종 초기화](README.md#에이전트-도구-3종-초기화).

- **Astro Docs MCP** (`astro-docs`): look up Astro APIs here before writing Astro code; do not rely on memory for Astro 7.
- **Drizzle Kit MCP** (`drizzle`) and the Drizzle skill: use for schema changes, migration generation, and drizzle-kit errors.
- **DESIGN.md**: read [DESIGN.md](DESIGN.md) (tokens, component and copy rules) before changing UI.
- **Basecoat skill**: load before writing any UI markup. Build UI from Basecoat components (`.btn`, `.card`, `.field`, `.badge`, …) instead of hand-rolled styles; the judge-bot constraints below still win.

## Autonomy

- Do not ask humans questions. If something is ambiguous, make a reasonable assumption, note it in one line as an issue comment, and continue.
- If the same problem fails 3 times, reduce scope or work around it, and note it in an issue comment.
- Forbidden: editing outside the repo, mass deletion, `git reset --hard`, rewriting history, committing secrets, refactoring unrelated to the issue.

## Verification (required before every push)

- Lint, type check, and build pass.
- Run the local server and **click through the core flow in a browser yourself**.
- Zero browser console errors; layout works at mobile width (390px).

## Judge-bot constraints (for all UI)

The judging bot opens the deployed URL in a desktop browser and follows the 3 submitted steps as written. It can only click links/buttons, type into input/textarea, and scroll down. It has 3 minutes in total, including a ~60 s retry if the connection fails, and fewer than 10 actions per step. Mobile is judged from one screenshot.

- Clickable elements must be `<button>` or `<a>`. No `div` with only an onClick.
- The bot sees only the first 60 interactive elements, hidden ones included. Put core-flow buttons early in the DOM.
- Every input/textarea needs a meaningful `placeholder`. The bot finds inputs by placeholder only, not by label or aria-label.
- Forbidden: native `<select>`, canvas UI, contenteditable, `target="_blank"`, login/auth, any core flow that depends on file upload.
- Put a **"예시 데이터로 체험하기"** (Try with sample data) button at the top of the first screen. The core flow starts there and completes using sample data only.
- If an AI response is slow or fails, fall back to a pre-saved response.
- Never show placeholder text such as lorem, test, or TODO in the UI.

## AI & secrets

- API keys only via server-side environment variables. Never expose them to the client; never ask users for a key.
- Model names via environment variables. Credits are limited: avoid unnecessary repeated calls.
