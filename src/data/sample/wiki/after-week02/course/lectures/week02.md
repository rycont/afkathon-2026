---
type: Lecture
title: 2주차 · CPU 스케줄링
description: CPU 스케줄러, 선점과 디스패처, 스케줄링 기준, FCFS · SJF · 라운드 로빈 · 우선순위 스케줄링을 다룬 2주차 강의 요약.
tags: [운영체제, 2주차]
week: 2
resource: /sample/week02/lecture.mp3
sources:
  - id: w2-audio
    resource: /sample/week02/lecture.mp3
    title: 2주차 강의 음성 (01:16)
  - id: w2-transcript
    resource: /sample/week02/transcript.md
    title: 2주차 강의 대본
generated: { by: ai_study_partner/gemini, at: 2026-09-08T11:00:00+09:00 }
---

# 요약

| 시각 | 슬라이드 | 내용 |
|---|---|---|
| 00:08 | 2 | [CPU 스케줄러](/course/concepts/cpu-scheduler.md)가 준비 큐에서 프로세스를 고른다 |
| 00:19 | 3 | [선점과 디스패처](/course/concepts/preemptive-scheduling.md): 디스패처가 문맥 교환을 수행 |
| 00:33 | 4 | [스케줄링 기준](/course/concepts/scheduling-criteria.md) 다섯 가지 |
| 00:41 | 5 | [FCFS](/course/concepts/fcfs.md) 평균 17ms vs [SJF](/course/concepts/sjf.md) 평균 3ms (**시험 강조**) |
| 01:00 | 6 | [라운드 로빈](/course/concepts/round-robin.md): 퀀텀이 작으면 문맥 교환 오버헤드 |
| 01:08 | 7 | [우선순위 스케줄링](/course/concepts/priority-scheduling.md): 기아와 에이징 |

# 1주차와 이어지는 개념

- [프로세스 상태](/course/concepts/process-state.md): 스케줄러는 준비 상태 프로세스를 고른다
- [PCB](/course/concepts/pcb.md): 준비 큐 항목이 PCB를 가리킨다
- [문맥 교환](/course/concepts/context-switch.md): 디스패처와 라운드 로빈의 오버헤드

# 시험 대비

- 강의에서 직접 강조한 부분: FCFS와 SJF의 평균 대기 시간 비교 (00:45–00:59)

출처: [강의 음성](/sample/week02/lecture.mp3)[^w2-audio], [대본](/sample/week02/transcript.md)[^w2-transcript]

[^w2-audio]: 2주차 강의 음성
[^w2-transcript]: 2주차 강의 대본
