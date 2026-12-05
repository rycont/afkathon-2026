---
type: Concept
title: 우선순위 스케줄링
description: 우선순위가 높은 프로세스부터 실행. 기아와 에이징.
tags: [운영체제, 2주차]
weeks: [2]
sources:
  - id: w2-slide7
    resource: /sample/week02/slide-07.svg
    title: 2주차 슬라이드 7 · 우선순위 스케줄링과 정리
  - id: w2-t68
    resource: /sample/week02/lecture.mp3#t=68
    title: 2주차 강의 01:08
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

우선순위가 높은 프로세스부터 실행한다.[^w2-slide7]

# 문제와 해결

- 기아(starvation): 낮은 우선순위 프로세스가 계속 밀려 실행되지 못한다.
- 에이징(aging): 오래 기다릴수록 우선순위를 올려 기아를 막는다.[^w2-t68]

# 관련 개념

- 우선순위는 [PCB](/course/concepts/pcb.md)의 CPU 스케줄링 정보에 저장된다.

[^w2-t68]: 2주차 강의 01:08, 슬라이드 7
[^w2-slide7]: 2주차 슬라이드 7
