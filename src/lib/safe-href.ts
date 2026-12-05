// Link allowlist for rendered wiki Markdown, whose text comes from user edits and model output.
export function isSafeHref(href: string): boolean {
	// Callers pass an HTML-escaped href (every "&" is already "&amp;"), so the browser cannot
	// decode an entity into a scheme. Browsers do drop control characters, so strip those first.
	const url = href.replace(/[\u0000-\u001f\s]/g, '');
	if (url.startsWith('//')) return false;
	if (/^https?:\/\//i.test(url)) return true;
	return !/^[a-z][a-z0-9+.-]*:/i.test(url);
}
