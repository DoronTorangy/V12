import type { Tool, ToolHost, ToolPointer } from './types'

/**
 * Puts things of a kind of the game's own down where the ground is clicked, one a click, and again where the map's
 * symmetry says: the tool stays picked, for many in a row. What is put down is selected; moving, turning and deleting
 * it is the select tool's, as for everything else
 */
export class ThingTool implements Tool {
	readonly cursor = 'target'

	constructor(private readonly host: ToolHost) {}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'thing' || !pointer.ground) return
		host.placeThing(tool.thing, pointer.ground)
	}
}
