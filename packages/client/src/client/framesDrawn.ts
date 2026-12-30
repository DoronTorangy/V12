/** Waits for the screen to draw that many frames, or for as long as they take where it draws none (a hidden page) */
export async function framesDrawn(frames: number): Promise<void> {
	for (let i = 0; i < frames; i++)
		await new Promise<void>((resolve) => {
			const timer = setTimeout(resolve, 100)
			requestAnimationFrame(() => (clearTimeout(timer), resolve()))
		})
}
