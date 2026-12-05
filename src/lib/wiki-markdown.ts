import { isSafeHref } from './safe-href.ts';

// ---- Markdown (subset used by the OKF files) ----

const esc = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text: string, courseId: string): string {
	let s = esc(text);
	s = s.replace(/\[\^([\w-]+)\]/g, (_, id) => `<sup><a href="#src-${id}" class="text-primary underline">[근거]</a></sup>`);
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
export function renderMarkdown(body: string, courseId: string): { html: string; notes: { id: string; text: string }[] } {
	const notes: { id: string; text: string }[] = [];
	const out: string[] = [];
	const lines = body.replace(/\r\n/g, '\n').split('\n');
	let list = false;
	const closeList = () => {
		if (list) out.push('</ul>');
		list = false;
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const fn = line.match(/^\[\^([\w-]+)\]:\s*(.*)$/);
		if (fn) {
			notes.push({ id: fn[1], text: fn[2] });
			continue;
		}
		const h = line.match(/^(#{1,4})\s+(.*)$/);
		if (h) {
			closeList();
			out.push(`<h3 class="mt-4 text-base font-semibold">${inline(h[2], courseId)}</h3>`);
			continue;
		}
		const li = line.match(/^\s*[-*]\s+(.*)$/);
		if (li) {
			if (!list) out.push('<ul class="list-disc space-y-1 pl-5">');
			list = true;
			out.push(`<li>${inline(li[1], courseId)}</li>`);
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
					head.map((c) => `<th>${inline(c, courseId)}</th>`).join('') +
					'</tr></thead><tbody>' +
					rest.map((r) => '<tr>' + r.map((c) => `<td>${inline(c, courseId)}</td>`).join('') + '</tr>').join('') +
					'</tbody></table></div>',
			);
			continue;
		}
		closeList();
		if (line.trim()) out.push(`<p>${inline(line, courseId)}</p>`);
	}
	closeList();
	return { html: out.join('\n'), notes };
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
