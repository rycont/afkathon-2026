---
type: Concept
title: 스레드(Thread)
description: CPU 이용의 기본 단위. 같은 프로세스의 스레드는 코드 · 데이터 · 힙을 공유한다.
tags: [운영체제, 1주차]
weeks: [1]
sources:
  - id: w1-slide6
    resource: /sample/week01/slide-06.svg
    title: 1주차 슬라이드 6 · 스레드
  - id: w1-t60
    resource: /sample/week01/lecture.mp3#t=60
    title: 1주차 강의 01:00
  - id: w1-t63
    resource: /sample/week01/lecture.mp3#t=63
    title: 1주차 강의 01:03
  - id: w1-t72
    resource: /sample/week01/lecture.mp3#t=72
    title: 1주차 강의 01:12
generated: { by: ai_study_partner/gemini, at: 2026-09-01T11:00:00+09:00 }
---

# 정의

스레드는 CPU 이용의 기본 단위다.[^w1-t60]

# 따로 가지는 것과 공유하는 것

| 스레드마다 따로 | 같은 프로세스의 스레드끼리 공유 |
|---|---|
| 스레드 ID, 프로그램 카운터, 레지스터, 스택 | 코드, 데이터, 힙, 열린 파일 |

출처: 강의 01:03[^w1-t63]

# 자주 하는 오해

- "스레드는 각자 코드와 힙을 따로 가진다"는 틀렸다. 코드와 힙은 공유하고, 따로 가지는 것은 스택과 레지스터다.

# 관련 개념

- [문맥 교환](/course/concepts/context-switch.md): 스레드 전환은 프로세스 문맥 교환보다 가볍다[^w1-t72]
- [멀티스레딩](/course/concepts/multithreading.md)

[^w1-t60]: 1주차 강의 01:00, 슬라이드 6
[^w1-t63]: 1주차 강의 01:03, 슬라이드 6
[^w1-t72]: 1주차 강의 01:12, 슬라이드 7
