---
type: Concept
title: CPU 스케줄러
description: 준비 큐의 프로세스 중 하나를 골라 CPU를 할당한다.
tags: [운영체제, 2주차]
weeks: [2]
sources:
  - id: w2-slide2
    resource: /sample/week02/slide-02.svg
    title: 2주차 슬라이드 2 · CPU 스케줄러
  - id: w2-t08
    resource: /sample/week02/lecture.mp3#t=8
    title: 2주차 강의 00:08
  - id: w2-t12
    resource: /sample/week02/lecture.mp3#t=12
    title: 2주차 강의 00:12
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

CPU 스케줄러는 준비 큐에 있는 프로세스 중 하나를 골라 CPU를 할당한다.[^w2-t12]

# 핵심

- 프로세스는 CPU 버스트와 입출력 버스트를 번갈아 수행한다.[^w2-t08]
- 준비 큐의 각 항목은 프로세스의 PCB를 가리킨다.[^w2-slide2]

# 1주차와의 연결

- 고르는 대상은 [프로세스 상태](/course/concepts/process-state.md)의 준비(ready) 상태 프로세스다.
- 큐 항목이 가리키는 것은 [PCB](/course/concepts/pcb.md)다.

[^w2-t08]: 2주차 강의 00:08, 슬라이드 2
[^w2-t12]: 2주차 강의 00:12, 슬라이드 2
[^w2-slide2]: 2주차 슬라이드 2
