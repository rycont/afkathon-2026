import type { APIRoute } from 'astro';
import { asc, eq } from 'drizzle-orm';
import { concepts, courses, db } from '../../../../db';
import { isOkfDocumentPath, overlayOkfFiles, serializeOkf } from '../../../../lib/okf';
import { demoCourse, sampleOkfFiles } from '../../../../lib/okf-finish';

export const prerender = false;

const sampleWeek = (url: URL) => url.searchParams.get('week') === '2' ? 2 : 1;

export const GET: APIRoute = async ({ params, url }) => {
	const course = params.course ?? '';
	const id = /^\d+$/.test(course) ? Number(course) : null;
	const headers = { 'cache-control': 'no-store' };
	let hasSample = course === demoCourse;

	try {
		const [row] = await db.select().from(courses)
			.where(id === null ? eq(courses.slug, course) : eq(courses.id, id))
			.limit(1);
		if (row) {
			hasSample ||= row.title === '운영체제' || row.slug === demoCourse;
			const documents = await db.select().from(concepts)
				.where(eq(concepts.courseId, row.id)).orderBy(asc(concepts.path));
			const files = documents.filter(({ path }) => isOkfDocumentPath(path)).map(serializeOkf);
			if (!hasSample) return Response.json({ files }, { headers });
			if (files.length) {
				return Response.json({ files: overlayOkfFiles(sampleOkfFiles(sampleWeek(url)), files) }, { headers });
			}
		}
	} catch (error) {
		console.warn('[okf] Unable to read course wiki', error);
		if (!hasSample) return Response.json({ files: [] }, { status: 503, headers });
	}

	if (hasSample) {
		return Response.json({ files: sampleOkfFiles(sampleWeek(url)) }, { headers });
	}
	return Response.json({ files: [] }, { status: 404, headers });
};
