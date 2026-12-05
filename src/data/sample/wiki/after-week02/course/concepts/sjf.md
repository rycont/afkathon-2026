---
type: Concept
title: SJF (Shortest Job First)
description: 다음 CPU 버스트가 가장 짧은 프로세스부터 실행하는 스케줄링.
tags: [운영체제, 2주차, 시험 강조]
weeks: [2]
sources:
  - id: w2-slide5
    resource: /sample/week02/slide-05.svg
    title: 2주차 슬라이드 5 · FCFS와 SJF
  - id: w2-t51
    resource: /sample/week02/lecture.mp3#t=51
    title: 2주차 강의 00:51
  - id: w2-t53
    resource: /sample/week02/lecture.mp3#t=53
    title: 2주차 강의 00:53
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

다음 CPU 버스트가 가장 짧은 프로세스부터 실행한다.[^w2-slide5]

# Examples

FCFS 예(P1 24ms, P2 3ms, P3 3ms)를 SJF로 실행하면 P2 → P3 → P1 순서가 되어 대기 시간은 0, 3, 6ms, 평균 3ms로 줄어든다.[^w2-t53]

# 시험 대비

- 강의에서 "시험에 꼭 나옵니다"라고 강조했다.[^w2-t51] FCFS 17ms와 SJF 3ms 비교를 계산할 수 있어야 한다.

# 관련 개념

- [FCFS](/course/concepts/fcfs.md)

[^w2-t51]: 2주차 강의 00:51, 슬라이드 5
[^w2-t53]: 2주차 강의 00:53, 슬라이드 5
[^w2-slide5]: 2주차 슬라이드 5
