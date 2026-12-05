const RETRY_DELAYS = [300, 800];

export async function retryChunkUpload(
	send: () => Promise<Response>,
	onRetry: () => void,
	wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<Response> {
	for (const delay of RETRY_DELAYS) {
		const response = await send().catch(() => undefined);
		if (response && response.status !== 408 && response.status !== 429 && response.status < 500) return response;
		onRetry();
		await wait(delay);
	}
	return send();
}
