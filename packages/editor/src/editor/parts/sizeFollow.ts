/**
 * When the editor's view follows its canvas's new size (`EditorClient.resizeSoon`): once the size holds from one frame
 * to the next, or every `atMost` milliseconds while it goes on changing. A panel sliding open or shut changes the
 * view's size every frame of its slide; resized each time, Chrome showed the view black for the whole slide
 *
 * @internal
 */
export class SizeFollow {
	/** The size seen at the last frame while it changes (`w×h`), or none */
	private seen = ''
	/** When it started changing */
	private since = 0

	constructor(private readonly atMost: number) {}

	/** Asked at a frame while the size has changed and is not followed yet: whether to follow it now */
	settled(width: number, height: number, now: number): boolean {
		const size = `${width}x${height}`
		if (!this.seen) this.since = now
		const held = size === this.seen
		this.seen = size
		if (!held && now - this.since < this.atMost) return false
		this.seen = ''
		return true
	}
}
