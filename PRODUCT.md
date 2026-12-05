# PRODUCT.md — AI Study Partner

## One-liner
An AI study partner that **listens to the lecture with you and gets smarter as the course goes on.** Its core purpose is to cut the effort of reviewing and organizing notes. All AI features use the Gemini API.

## Why it beats NotebookLM / ChatGPT / Clova Note
1. **Listens live during class.** Processes audio in 30-second chunks while the lecture is happening, instead of summarizing materials afterward.
2. **Knowledge accumulates across the course.** A per-course wiki is updated after every lecture, and new lectures are linked to concepts from earlier weeks.

## Target
- Demo persona: one university student, one major course (Operating Systems), two weeks of lectures.
- Expansion story (pitch only): K-12 classes and workplace meetings use the same pipeline with different prompts.

## Features
1. **Preprocess materials:** lecture PDF → per-slide key concepts + preview questions.
2. **Listen together:** record audio in 30-second chunks (2-second overlap, ordered by chunk index) → Gemini transcribes and aligns each chunk to the current slide. This is plain generateContent, not the Live API.
3. **Note feedback:** the user writes notes (text, or a photo of handwritten notes) → Gemini returns only three kinds of feedback, each with evidence (slide number + transcript timestamp):
   - Missed key point: emphasized in the lecture but missing from the notes
   - Misconception: notes contradict the lecture
   - Connection: "This links to concept X from week 1"
   Trigger feedback on note save and every ~90 seconds (3 chunks), never more often.
4. **End of class:** update the course wiki + generate 3 review quiz questions.
5. **Accumulation (key demo moment):** when week 2 is loaded, the app points out links to week 1 concepts.

## Knowledge storage: Open Knowledge Format (OKF)
Google's open spec that formalizes the LLM-wiki pattern: a directory of markdown files, one file per concept, file path = concept ID, YAML frontmatter (follow the official SPEC for required fields).
```
course/concepts/<slug>.md
course/lectures/week01.md
```
Merging appends to existing concept files (refine definition, "reappears in week N", related-concept links). Never delete existing content. Every wiki entry has an "Edit" button.

## Core flow for the judge bot (must never break, ≤ 3 minutes)
1. Click **"예시 데이터로 체험하기"** → week 1 sample lecture (PDF + 60–90s audio, preloaded on the server) opens; transcript chunks appear next to the slides.
2. Type a note into the textarea → click **"피드백 받기"** → feedback with evidence appears.
3. Click **"수업 종료 · 위키 업데이트"** → wiki updated, 3 quiz questions, week-2 connections shown.
Sample-data path uses cached responses as fallback when Gemini is slow or fails. File upload and microphone stay as human-only features; the core flow must not depend on them.

## Out of scope
Reinforcement learning, separate memory servers (e.g. Hindsight), login, pen/canvas note-taking (stretch only).

## Stretch (only after the core flow works)
MCP server exposing the wiki to other agents: `search_concepts`, `get_concept`, `get_lecture_summary`.

## Scoring hints to reflect in the product and submission
- Show evidence on every AI output and make it easy to correct (result reliability).
- Use concrete numbers: review-note time before vs. after, lectures per week × minutes saved per lecture.
- Realistic sample content only; no dummy text visible.
