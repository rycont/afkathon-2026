---
type: Concept
title: 프로세스 상태
description: 프로세스가 생성부터 종료까지 오가는 다섯 가지 상태.
tags: [운영체제, 1주차, 2주차]
weeks: [1, 2]
sources:
  - id: w1-slide3
    resource: /sample/week01/slide-03.svg
    title: 1주차 슬라이드 3 · 프로세스 상태
  - id: w1-t19
    resource: /sample/week01/lecture.mp3#t=19
    title: 1주차 강의 00:19
  - id: w1-t25
    resource: /sample/week01/lecture.mp3#t=25
    title: 1주차 강의 00:25
  - id: w2-t12
    resource: /sample/week02/lecture.mp3#t=12
    title: 2주차 강의 00:12
  - id: w2-t19
    resource: /sample/week02/lecture.mp3#t=19
    title: 2주차 강의 00:19
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

프로세스는 생성(new), 준비(ready), 실행(running), 대기(waiting), 종료(terminated) 상태를 오간다.[^w1-t19]

# 전이

- 실행 중 입출력 요청 → 대기
- 입출력 완료 → 준비 (곧바로 실행으로 가지 않는다)[^w1-t25]
- 타이머 인터럽트 → 실행에서 준비로 (선점)[^w1-slide3]

# 관련 개념

- [프로세스](/course/concepts/process.md)
- [PCB](/course/concepts/pcb.md): 현재 상태가 PCB에 기록된다

# 다시 등장: 2주차 CPU 스케줄링

- CPU 스케줄러는 **준비** 상태 프로세스 중 하나를 골라 실행 상태로 보낸다.[^w2-t12] → [CPU 스케줄러](/course/concepts/cpu-scheduler.md)
- 선점은 타이머 인터럽트로 일어나는 "실행 → 준비" 전이다.[^w2-t19] → [선점 스케줄링과 디스패처](/course/concepts/preemptive-scheduling.md)

[^w1-t19]: 1주차 강의 00:19, 슬라이드 3
[^w1-t25]: 1주차 강의 00:25, 슬라이드 3
[^w1-slide3]: 1주차 슬라이드 3
[^w2-t12]: 2주차 강의 00:12, 슬라이드 2
[^w2-t19]: 2주차 강의 00:19, 슬라이드 3
