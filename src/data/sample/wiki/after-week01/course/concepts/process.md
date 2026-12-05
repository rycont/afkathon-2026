---
type: Concept
title: 프로세스
description: 메모리에 올라와 실행 중인 프로그램.
tags: [운영체제, 1주차]
weeks: [1]
sources:
  - id: w1-slide2
    resource: /sample/week01/slide-02.svg
    title: 1주차 슬라이드 2 · 프로그램과 프로세스
  - id: w1-t06
    resource: /sample/week01/lecture.mp3#t=6
    title: 1주차 강의 00:06
generated: { by: ai_study_partner/gemini, at: 2026-09-01T11:00:00+09:00 }
---

# 정의

프로그램은 디스크에 저장된 실행 파일(수동적 개체)이고, 프로세스는 메모리에 올라와 실행 중인 프로그램(능동적 개체)이다.[^w1-t06]

# 메모리 구조

| 영역 | 내용 |
|---|---|
| 코드 | 실행할 기계어 명령 |
| 데이터 | 전역 변수, 정적 변수 |
| 힙 | 실행 중 동적으로 할당한 메모리 |
| 스택 | 함수 호출 정보, 지역 변수 |

같은 프로그램도 여러 프로세스로 실행될 수 있다.[^w1-slide2]

# 관련 개념

- [프로세스 상태](/course/concepts/process-state.md): 프로세스가 오가는 상태
- [PCB](/course/concepts/pcb.md): 운영체제가 프로세스를 관리하는 자료구조

[^w1-t06]: 1주차 강의 00:06, 슬라이드 2
[^w1-slide2]: 1주차 슬라이드 2
