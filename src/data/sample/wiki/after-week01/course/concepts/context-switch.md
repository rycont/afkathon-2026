---
type: Concept
title: 문맥 교환(Context Switch)
description: 현재 프로세스 상태를 PCB에 저장하고 다음 프로세스 상태를 복원하는 과정.
tags: [운영체제, 1주차, 시험 강조]
weeks: [1]
sources:
  - id: w1-slide5
    resource: /sample/week01/slide-05.svg
    title: 1주차 슬라이드 5 · 문맥 교환
  - id: w1-t44
    resource: /sample/week01/lecture.mp3#t=44
    title: 1주차 강의 00:44
  - id: w1-t46
    resource: /sample/week01/lecture.mp3#t=46
    title: 1주차 강의 00:46
  - id: w1-t54
    resource: /sample/week01/lecture.mp3#t=54
    title: 1주차 강의 00:54
generated: { by: ai_study_partner/gemini, at: 2026-09-01T11:00:00+09:00 }
---

# 정의

현재 프로세스의 상태를 PCB에 저장하고, 다음 프로세스의 상태를 PCB에서 복원하는 과정.[^w1-t46]

# 핵심 (강의에서 "여기가 중요합니다"라고 강조)[^w1-t44]

- 교환하는 동안 CPU는 유용한 일을 하지 못한다 → **순수한 오버헤드**[^w1-t54]
- 교환 빈도와 비용이 시스템 성능을 좌우한다[^w1-slide5]

# 관련 개념

- [PCB](/course/concepts/pcb.md): 저장 · 복원하는 대상
- [스레드](/course/concepts/thread.md): 스레드 전환은 프로세스 문맥 교환보다 가볍다

[^w1-t44]: 1주차 강의 00:44, 슬라이드 5
[^w1-t46]: 1주차 강의 00:46, 슬라이드 5
[^w1-t54]: 1주차 강의 00:54, 슬라이드 5
[^w1-slide5]: 1주차 슬라이드 5
