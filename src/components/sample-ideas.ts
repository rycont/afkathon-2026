export interface SampleIdea {
	title: string;
	notes: string;
}

// Realistic entries used by the "예시 데이터로 체험하기" button.
export const sampleIdeas: SampleIdea[] = [
	{
		title: '운영체제 2주차 복습 노트 정리',
		notes:
			'프로세스 상태 전이도를 직접 다시 그려 보고, 문맥 교환 비용이 스케줄링 방식 선택에 어떤 영향을 주는지 한 문단으로 요약하기.',
	},
	{
		title: '스터디 모임용 예상 문제 5개 만들기',
		notes:
			'FCFS, SJF, 라운드 로빈의 평균 대기 시간을 비교하는 계산 문제 위주로 준비하고, 풀이 과정은 간트 차트로 설명하기.',
	},
	{
		title: '강의 녹음에서 교수님이 강조한 부분 표시하기',
		notes:
			'"시험에 꼭 나온다"고 말씀하신 PCB 구성 요소와 스레드·프로세스 차이를 슬라이드 번호와 함께 적어 두기.',
	},
	{
		title: '중간고사 2주 전 학습 계획 세우기',
		notes:
			'하루 한 단원씩 개념 정리 40분, 문제 풀이 30분으로 나누고 주말에는 틀린 문제만 모아 다시 풀기.',
	},
];

export function pickSampleIdea(savedCount: number): SampleIdea {
	return sampleIdeas[Math.abs(savedCount) % sampleIdeas.length]!;
}
