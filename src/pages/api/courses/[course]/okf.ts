import type { APIRoute } from 'astro';
import { asc, eq } from 'drizzle-orm';
import { concepts, courses, db } from '../../../../db';
import { isOkfDocumentPath, overlayOkfFiles, serializeOkf } from '../../../../lib/okf';
import { demoCourse, sampleOkfFiles } from '../../../../lib/okf-finish';
import { VISITOR_COOKIE, VISITOR_COURSE_SLUG, isVisitorId } from '../../../../lib/wiki';

export const prerender = false;

const sampleWeek = (url: URL) => url.searchParams.get('week') === '2' ? 2 : 1;

/** #63 The current visitor's own edits of the sample course, with the visitor prefix removed. */
async function visitorFiles(visitor: string | undefined) {
	if (!isVisitorId(visitor)) return [];
	const [row] = await db.select().from(courses).where(eq(courses.slug, VISITOR_COURSE_SLUG)).limit(1);
	if (!row) return [];
	const prefix = `v/${visitor}/`;
	const documents = await db.select().from(concepts).where(eq(concepts.courseId, row.id)).orderBy(asc(concepts.path));
	return documents
		.filter(({ path }) => path.startsWith(prefix))
		.map((d) => ({ ...d, path: d.path.slice(prefix.length) }))
		.filter(({ path }) => isOkfDocumentPath(path))
		.map(serializeOkf);
}

export const GET: APIRoute = async ({ params, url, cookies }) => {
	const course = params.course ?? '';
	if (course === VISITOR_COURSE_SLUG) return new Response(null, { status: 404 });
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
			const own = await visitorFiles(cookies.get(VISITOR_COOKIE)?.value).catch(() => []);
			if (files.length || own.length) {
				const shared = overlayOkfFiles(sampleOkfFiles(sampleWeek(url)), files);
				return Response.json({ files: own.length ? overlayOkfFiles(shared, own) : shared }, { headers });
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
