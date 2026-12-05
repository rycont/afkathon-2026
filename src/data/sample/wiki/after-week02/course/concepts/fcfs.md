---
type: Concept
title: FCFS (First-Come, First-Served)
description: 도착한 순서대로 실행하는 스케줄링. 호위 효과가 생긴다.
tags: [운영체제, 2주차, 시험 강조]
weeks: [2]
sources:
  - id: w2-slide5
    resource: /sample/week02/slide-05.svg
    title: 2주차 슬라이드 5 · FCFS와 SJF
  - id: w2-t41
    resource: /sample/week02/lecture.mp3#t=41
    title: 2주차 강의 00:41
  - id: w2-t45
    resource: /sample/week02/lecture.mp3#t=45
    title: 2주차 강의 00:45
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

도착한 순서대로 실행한다. 구현이 간단하다.[^w2-t41]

# Examples

P1 24ms, P2 3ms, P3 3ms가 이 순서로 도착하면 대기 시간은 0, 24, 27ms이고 평균 대기 시간은 17ms다.[^w2-t45]

# 단점

- 호위 효과: 짧은 작업이 긴 작업 뒤에 갇힌다.[^w2-slide5]

# 관련 개념

- [SJF](/course/concepts/sjf.md): 같은 예에서 평균 3ms
- [스케줄링 기준](/course/concepts/scheduling-criteria.md)

[^w2-t41]: 2주차 강의 00:41, 슬라이드 5
[^w2-t45]: 2주차 강의 00:45, 슬라이드 5
[^w2-slide5]: 2주차 슬라이드 5
