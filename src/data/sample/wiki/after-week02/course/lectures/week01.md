---
type: Lecture
title: 1주차 · 프로세스와 스레드
description: 프로세스, 프로세스 상태, PCB, 문맥 교환, 스레드를 다룬 1주차 강의 요약.
tags: [운영체제, 1주차]
week: 1
resource: /sample/week01/lecture.mp3
sources:
  - id: w1-audio
    resource: /sample/week01/lecture.mp3
    title: 1주차 강의 음성 (01:23)
  - id: w1-transcript
    resource: /sample/week01/transcript.md
    title: 1주차 강의 대본
generated: { by: ai_study_partner/gemini, at: 2026-09-01T11:00:00+09:00 }
---

# 요약

| 시각 | 슬라이드 | 내용 |
|---|---|---|
| 00:06 | 2 | [프로세스](/course/concepts/process.md)는 메모리에 올라와 실행 중인 프로그램이다 |
| 00:19 | 3 | [프로세스 상태](/course/concepts/process-state.md): 생성 · 준비 · 실행 · 대기 · 종료 |
| 00:32 | 4 | [PCB](/course/concepts/pcb.md)에 ID · 상태 · 프로그램 카운터 · 레지스터를 저장한다 |
| 00:44 | 5 | **강조**: [문맥 교환](/course/concepts/context-switch.md)은 순수한 오버헤드 |
| 01:00 | 6 | [스레드](/course/concepts/thread.md)는 스택 · 레지스터만 따로, 코드 · 데이터 · 힙은 공유 |
| 01:12 | 7 | [멀티스레딩](/course/concepts/multithreading.md), 다음 주 예고: CPU 스케줄링 |

# 시험 대비

- 강의에서 직접 강조한 부분: 문맥 교환은 순수한 오버헤드다 (00:44–00:59)

출처: [강의 음성](/sample/week01/lecture.mp3)[^w1-audio], [대본](/sample/week01/transcript.md)[^w1-transcript]

[^w1-audio]: 1주차 강의 음성
[^w1-transcript]: 1주차 강의 대본
