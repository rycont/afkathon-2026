---
type: Concept
title: 라운드 로빈(Round Robin)
description: 타임 퀀텀만큼씩 돌아가며 실행하는 선점 스케줄링.
tags: [운영체제, 2주차]
weeks: [2]
sources:
  - id: w2-slide6
    resource: /sample/week02/slide-06.svg
    title: 2주차 슬라이드 6 · 라운드 로빈
  - id: w2-t60
    resource: /sample/week02/lecture.mp3#t=60
    title: 2주차 강의 01:00
  - id: w2-t64
    resource: /sample/week02/lecture.mp3#t=64
    title: 2주차 강의 01:04
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

정해진 타임 퀀텀만큼씩 돌아가며 실행한다. 퀀텀이 끝나면 선점되어 준비 큐의 맨 뒤로 간다.[^w2-t60]

# 퀀텀 크기

- 너무 크면 FCFS와 같아진다.[^w2-slide6]
- 너무 작으면 문맥 교환 오버헤드가 커진다.[^w2-t64]

# 1주차와의 연결

- 퀀텀마다 [문맥 교환](/course/concepts/context-switch.md)이 일어나므로, 퀀텀이 작을수록 순수한 오버헤드가 늘어난다.

[^w2-t60]: 2주차 강의 01:00, 슬라이드 6
[^w2-t64]: 2주차 강의 01:04, 슬라이드 6
[^w2-slide6]: 2주차 슬라이드 6
