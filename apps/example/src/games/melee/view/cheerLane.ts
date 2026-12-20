import type { Clip, LaneDef } from '@v12-engine/client'
import { oneOf, text } from '@v12-engine/engine'

/**
 * A lane of melee's own for its cinematics: everyone of a side cheers at a moment (`who`: `me`, `enemy` or
 * `everyone`), for a victory, a taunt. Made the way the client's own lanes are (`defineLane`), listed on the view
 * (`lanes`), so it plays from a cinematic file and the Cinematic panel draws it like any other
 */

export interface CheerClip extends Clip {
	who: 'me' | 'enemy' | 'everyone'
	/** The clip they play: `cheer` when left out */
	clip?: string
}

// (`defineLane` gives its def back as it is: written as one, the file names nothing of the client's code)
export const cheerLane: LaneDef<CheerClip> = {
	kind: 'melee.cheer',
	name: 'Cheer',
	read: (item, what) => ({
		...item,
		who: oneOf('me', 'enemy', 'everyone')(item.who ?? 'everyone', `${what}.who`),
		...(item.clip !== undefined && { clip: text(item.clip, `${what}.clip`) })
	}),
	run(cut, item, from) {
		// a cheer seeked into is not cheered again: it is a burst, not a stretch
		if (from > 0) return
		const state = cut.lane('melee.cheer').state as { cheered?: number }
		state.cheered = (state.cheered ?? 0) + 1
		const side = cut.stage.units?.(item.who) ?? []
		for (const id of side) cut.stage.playClip(id, item.clip ?? 'cheer')
	},
	editor: {
		color: '#f0c040',
		icon: 'cheer',
		hint: 'A side of the game’s units cheers at a moment: each plays its cheer clip (or the one said)',
		fields: [
			{ key: 'who', kind: 'choice', label: 'Who', options: ['me', 'enemy', 'everyone'] },
			{ key: 'clip', kind: 'clip', label: 'Clip' }
		],
		label: (item) => `${item.who} cheer`
	}
}
