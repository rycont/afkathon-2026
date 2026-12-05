import week01Lecture from '../data/sample/week01.lecture.json';
import week01Preview from '../data/sample/week01.preprocess.json';
import week02Lecture from '../data/sample/week02.lecture.json';
import week02Preview from '../data/sample/week02.preprocess.json';

export const samplePreviews = [
	{ week: 1, path: '/sample/week01/', lecture: week01Lecture, preview: week01Preview.slides },
	{ week: 2, path: '/sample/week02/', lecture: week02Lecture, preview: week02Preview.slides },
];
