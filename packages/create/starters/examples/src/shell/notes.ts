/**
 * What an example does not show yet, said over it (each a gap of the client's, in the renderer migration's log): the
 * rest of it plays. Data alone: the list's page names it
 */
export const EXAMPLE_NOTES: Readonly<Record<string, string>> = {
	'post-antialias': 'the choice is kept, not drawn: this renderer’s picture is smoothed by its own temporal pass, whatever is chosen.',
	'animation-clips': 'a clip plays at its own pace: this renderer tells a model’s clips by name, not their lengths, so the speed and the readout’s seconds are not there yet.'
}

/** The note over an example: what it does not show yet */
export function exampleNote(id: string, note: string): HTMLElement {
	const shown = document.createElement('div')
	shown.className = 'vx-example-note'
	shown.dataset.exampleNote = id
	shown.textContent = `Not shown yet: ${note}`
	return shown
}
