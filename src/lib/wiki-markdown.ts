import { isSafeHref } from './safe-href.ts';

// ---- Markdown (subset used by the OKF files) ----

const esc = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const footnoteDefinition = /^\[\^([\w-]+)\]:\s*(.*)$/;

interface Footnote {
	id: string;
	text: string;
	number: number;
}

function footnoteLabel(note: Footnote): string {
	const slide = note.text.match(/슬라이드\s*(\d+)/)?.[1];
	const time = note.text.match(/\b\d{1,2}:\d{2}\b/)?.[0];
	const summary = [slide ? `슬${slide}` : '', time].filter(Boolean).join(' · ');
	return summary ? `${note.number} · ${summary}` : String(note.number);
}

function inline(text: string, courseId: string, notes: ReadonlyMap<string, Footnote>): string {
	let s = esc(text);
	s = s.replace(/\[\^([\w-]+)\]/g, (marker, id: string) => {
		const note = notes.get(id);
		if (!note) return marker;
		const label = footnoteLabel(note);
		return `<a href="#src-${id}" class="inline-flex rounded border border-border bg-muted px-1.5 text-xs font-medium text-foreground underline-offset-2 hover:underline" aria-label="근거 ${esc(label)}">${esc(label)}</a>`;
	});
	s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href: string) => {
		const okf = href.match(/^\/?course\/(.+)\.md$/);
		const url = okf ? `/courses/${courseId}/wiki/${okf[1]}` : href;
		// Wiki bodies come from user edits and model output: render links only for http(s),
		// site-relative and in-page URLs, so `javascript:` and other schemes cannot run.
		if (!isSafeHref(url)) return label;
		return `<a href="${url}" class="text-primary underline underline-offset-2">${label}</a>`;
	});
	s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
	return s;
}

/** Renders the body; footnote definitions are returned separately as evidence. */
export function renderMarkdown(body: string, courseId: string): {
	html: string;
	notes: Footnote[];
	hasRelatedHeading: boolean;
} {
	const notes = new Map<string, Footnote>();
	const out: string[] = [];
	const lines = body.replace(/\r\n/g, '\n').split('\n');
	for (const line of lines) {
		const definition = line.match(footnoteDefinition);
		if (definition && !notes.has(definition[1])) {
			const [, id, text] = definition;
			notes.set(id, { id, text, number: notes.size + 1 });
		}
	}
	const format = (text: string) => inline(text, courseId, notes);
	let hasRelatedHeading = false;
	let hasSection = false;
	let list = false;
	const closeList = () => {
		if (list) out.push('</ul>');
		list = false;
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (footnoteDefinition.test(line)) continue;
		const heading = line.match(/^(#{1,6})\s+(.*)$/);
		if (heading) {
			closeList();
			const title = heading[2].replace(/\s+#+\s*$/, '').trim();
			if (title === '관련 개념') hasRelatedHeading = true;
			// The page title is h1. A standalone subsection starts at h2.
			const level = heading[1].length <= 2 || !hasSection ? 'h2' : 'h3';
			const style = level === 'h2' ? 'text-lg' : 'text-base';
			out.push(`<${level} class="mt-4 ${style} font-semibold">${format(title)}</${level}>`);
			hasSection = true;
			continue;
		}
		const li = line.match(/^\s*[-*]\s+(.*)$/);
		if (li) {
			if (!list) out.push('<ul class="list-disc space-y-1 pl-5">');
			list = true;
			out.push(`<li>${format(li[1])}</li>`);
			continue;
		}
		if (line.trim().startsWith('|')) {
			closeList();
			const rows: string[][] = [];
			while (i < lines.length && lines[i].trim().startsWith('|')) {
				const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
				if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
				i++;
			}
			i--;
			// A divider-only block has no header row: skip it instead of rendering an empty table.
			if (!rows.length) continue;
			const [head, ...rest] = rows;
			out.push(
				'<div class="overflow-x-auto"><table class="table text-sm"><thead><tr>' +
					head.map((c) => `<th>${format(c)}</th>`).join('') +
					'</tr></thead><tbody>' +
					rest.map((r) => '<tr>' + r.map((c) => `<td>${format(c)}</td>`).join('') + '</tr>').join('') +
					'</tbody></table></div>',
			);
			continue;
		}
		closeList();
		if (line.trim()) out.push(`<p>${format(line)}</p>`);
	}
	closeList();
	return { html: out.join('\n'), notes: [...notes.values()], hasRelatedHeading };
}

const DESCRIPTION_MAX = 160;

/** Plain-text first paragraph of a body, used as the entry description after a user edit. */
export function summarizeBody(body: string): string | undefined {
	let fence = false;
	for (const raw of body.replace(/\r\n/g, '\n').split('\n')) {
		const line = raw.trim();
		if (/^(`{3,}|~{3,})/.test(line)) fence = !fence;
		if (fence || !line || /^(#|[-*]\s|\d+\.\s|\||>|\[\^|`{3,}|~{3,})/.test(line)) continue;
		const text = line
			.replace(/\[\^[^\]]+\]/g, '')
			.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
			.replace(/\*\*([^*]+)\*\*/g, '$1')
			.replace(/\s+/g, ' ')
			.trim();
		if (!text) continue;
		return text.length > DESCRIPTION_MAX ? `${text.slice(0, DESCRIPTION_MAX - 1)}…` : text;
	}
	return undefined;
}
