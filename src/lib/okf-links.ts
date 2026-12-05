function isAllowedDestination(destination: string): boolean {
	const url = destination.trim().replace(/\\([!-/:-@[-`{-~])/g, '$1');
	const firstSegment = url.replace(/&#(?:x[\da-f]+|\d+);?/gi, '&numeric;').split(/[/?#]/, 1)[0];
	if (!url || /[\u0000-\u0020\u007f\\]/.test(url) || url.startsWith('//')) return false;
	// Reject entity encodings in the scheme position where a renderer could decode them.
	if (/&(?:#|[a-z]+;)/i.test(firstSegment)) return false;
	if (!firstSegment.includes(':')) return true;
	if (!/^https?:\/\//i.test(url)) return false;
	try {
		return Boolean(new URL(url).hostname);
	} catch {
		return false;
	}
}

function destinationOf(target: string): string {
	const trimmed = target.trim();
	return trimmed.startsWith('<')
		? /^<([^<>]*)>/.exec(trimmed)?.[1] ?? ''
		: trimmed.split(/\s/, 1)[0];
}

export function neutralizeMarkdownLinks(markdown: string): string {
	return markdown
		// Match balanced parentheses commonly used inside destinations and optional titles.
		.replace(/!?\[([^\]\r\n]+)\]\(((?:\\.|[^()\\]|\((?:\\.|[^()\\])*\))*)\)/g,
			(match, label: string, target: string) => isAllowedDestination(destinationOf(target)) ? match : label)
		// Cover the wiki renderer's inline syntax even when the destination is not balanced.
		.replace(/!?\[([^\]\r\n]+)\]\(([^)\s]+)\)/g,
			(match, label: string, target: string) => isAllowedDestination(target) ? match : label)
		.replace(/^ {0,3}\[([^\]\r\n]+)\]:[ \t]*([^\r\n]+)/gm,
			(match, label: string, target: string) => isAllowedDestination(destinationOf(target)) ? match : label)
		.replace(/<([a-z][\w+.-]*:[^\s<>]+)>/gi,
			(match, target: string) => isAllowedDestination(target) ? match : target);
}
