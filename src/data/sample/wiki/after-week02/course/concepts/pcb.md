---
type: Concept
title: 프로세스 제어 블록(PCB)
description: 운영체제가 프로세스마다 하나씩 유지하는 상태 정보 자료구조.
tags: [운영체제, 1주차, 2주차]
weeks: [1, 2]
sources:
  - id: w1-slide4
    resource: /sample/week01/slide-04.svg
    title: 1주차 슬라이드 4 · 프로세스 제어 블록(PCB)
  - id: w1-t32
    resource: /sample/week01/lecture.mp3#t=32
    title: 1주차 강의 00:32
  - id: w1-t37
    resource: /sample/week01/lecture.mp3#t=37
    title: 1주차 강의 00:37
  - id: w2-slide2
    resource: /sample/week02/slide-02.svg
    title: 2주차 슬라이드 2 · CPU 스케줄러
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 정의

운영체제는 프로세스마다 프로세스 제어 블록(PCB)을 하나씩 둔다.[^w1-t32]

# 저장하는 정보

- 프로세스 ID, 상태, 프로그램 카운터, CPU 레지스터 값[^w1-t37]
- CPU 스케줄링 정보: 우선순위, 스케줄링 큐 포인터
- 메모리 관리 정보, 열린 파일 목록[^w1-slide4]

# 관련 개념

- [문맥 교환](/course/concepts/context-switch.md): PCB에 상태를 저장하고 복원한다
- [프로세스 상태](/course/concepts/process-state.md)

# 다시 등장: 2주차 CPU 스케줄링

- 준비 큐의 각 항목은 프로세스의 PCB를 가리킨다. 스케줄러는 PCB의 스케줄링 정보(우선순위 등)를 보고 다음 프로세스를 고른다.[^w2-slide2] → [CPU 스케줄러](/course/concepts/cpu-scheduler.md)

[^w1-t32]: 1주차 강의 00:32, 슬라이드 4
[^w1-t37]: 1주차 강의 00:37, 슬라이드 4
[^w1-slide4]: 1주차 슬라이드 4
[^w2-slide2]: 2주차 슬라이드 2
