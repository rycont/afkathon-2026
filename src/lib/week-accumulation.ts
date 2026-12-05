import { loadWeekConnections, safeWeekConnections, type ConnectionConcept } from './connections';
import { sampleConnections, sampleMaterial } from './connections-sample';
import { gemini } from './gemini-env';
import { SAMPLE_COURSE_SLUG, loadWiki, sampleEntries, type WikiEntry } from './wiki';

export type WeekAccumulationView = Awaited<ReturnType<typeof weekAccumulation>>;

const toConcepts = (entries: WikiEntry[]): ConnectionConcept[] =>
	entries.map((entry) => ({
		path: entry.path,
		slug: entry.slug,
		title: entry.title,
		weeks: entry.weeks,
		description: entry.frontmatter.description,
		body: entry.body,
	}));

/**
 * Connections from this week's lecture to earlier wiki concepts, or null for week 1.
 * Loaded once per page: the title banner and the WeekConnections section share it, so the
 * live path never asks Gemini twice.
 */
export async function weekAccumulation(week: number, sample: boolean) {
	if (week <= 1) return null;
	const build = (concepts: ConnectionConcept[]) =>
		loadWeekConnections({
			courseId: SAMPLE_COURSE_SLUG,
			week,
			sample,
			concepts,
			material: sampleMaterial(week),
			cached: sampleConnections(week),
			generate: gemini,
		});
	// #38: a D1 error must not 500 the page. The sample path falls back to the bundled wiki and the
	// cached connections; other paths just hide the section.
	return safeWeekConnections(
		async () => {
			const wiki = await loadWiki(SAMPLE_COURSE_SLUG);
			return wiki ? build(toConcepts(wiki.entries)) : null;
		},
		sample ? () => build(toConcepts(sampleEntries())) : null,
	);
}
