import { type Clip, defineLane } from '#client/client/cinematics/api'
import { isObject, text } from '@v12-engine/engine'

/**
 * The hooks lane: a clip that calls a hook by name at its moment, so that data calls code. The hook is the view's
 * (`GameView.cinematics.defs[id].hooks`) or the script's (`cut.on(name, ...)`): `{ at: 5, hook: 'flare' }` runs the hook
 * `flare` five seconds in, told the clip and what it carries (`params`). It is a moment, not something that lasts: a seek
 * past it does not call it, and one back before it calls it again when it is reached
 */

/**
 * A clip of the hooks lane: calls the hook `hook` at its moment, with `params`
 *
 * @beta
 */
export interface HookClip extends Clip {
	/** The hook's name */
	hook: string
	/** What the hook is told, plain data */
	params?: Record<string, unknown>
}

export const hooksLane = defineLane<HookClip>({
	kind: 'hooks',
	name: 'Hooks',
	read(item, what) {
		const params = item.params
		if (params !== undefined && !isObject(params)) throw new Error(`${what}.params is a record of plain data`)
		return { ...item, hook: text(item.hook, `${what}.hook`), ...(params !== undefined && { params }) }
	},
	// a moment: nothing to start part way into after a seek
	length: () => 0,
	run(cut, clip) {
		cut.emit(clip.hook, { item: clip, ...(clip.params && { params: clip.params }) })
	},
	editor: {
		moment: true,
		hint: 'Code of the game’s run at a moment: a hook by name, of the view’s cinematic entry (hooks) or the script’s (cut.on)',
		color: '#d68c4f',
		icon: 'code',
		fields: [
			{ key: 'hook', kind: 'text', label: 'Hook', hint: 'A hook of the view’s entry (hooks) or of the script (cut.on)' },
			{ key: 'params', kind: 'data', label: 'Params' }
		],
		label: (clip) => clip.hook
	}
})
