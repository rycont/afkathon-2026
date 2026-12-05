---
type: Concept
title: 선점 스케줄링과 디스패처
description: 실행 중인 프로세스를 준비 상태로 되돌리는 선점, 문맥 교환을 수행하는 디스패처.
tags: [운영체제, 2주차]
weeks: [2]
sources:
  - id: w2-slide3
    resource: /sample/week02/slide-03.svg
    title: 2주차 슬라이드 3 · 선점 스케줄링과 디스패처
  - id: w2-t19
    resource: /sample/week02/lecture.mp3#t=19
    title: 2주차 강의 00:19
  - id: w2-t29
    resource: /sample/week02/lecture.mp3#t=29
    title: 2주차 강의 00:29
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

- 비선점: 프로세스가 CPU를 스스로 놓을 때까지 기다린다.
- 선점: 타이머 인터럽트로 실행 중인 프로세스를 준비 상태로 되돌린다.[^w2-t19]
- 디스패처: 문맥 교환을 수행해 선택된 프로세스에 CPU를 넘긴다.[^w2-t29]
- 디스패치 지연 = 문맥 교환에 드는 시간[^w2-slide3]

# 1주차와의 연결

- 디스패처가 하는 일은 [문맥 교환](/course/concepts/context-switch.md)이다. 문맥 교환은 순수한 오버헤드이므로 디스패치 지연은 짧을수록 좋다.

[^w2-t19]: 2주차 강의 00:19, 슬라이드 3
[^w2-t29]: 2주차 강의 00:29, 슬라이드 3
[^w2-slide3]: 2주차 슬라이드 3
