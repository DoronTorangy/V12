/**
 * Lanes of a game's own in the editor (cinematic plan E5): a lane made with `defineLane` of an item type of its own
 * goes into the view's lanes and the editor's with no cast; the editor knows the client's lanes, the view's and an
 * extension's (`defineEditorExtension({ lanes })`), one of a kind there already in that one's place until it is taken
 * away with its extension; a lane of moments makes its new items with no length; its own check is heard
 */
import { describe, expect, it } from 'vitest'
import { defineLane, LaneRegistry } from '@v12-engine/client'
import { BUILT_IN_LANES } from '@v12-engine/client'
import type { GameView } from '@v12-engine/client'
import { type Clip, readCinematic } from '@v12-engine/client'
import { defaultItem } from '#editor/editor/cinematic'
import { cinematicProblems } from '#editor/editor/cinematicCatalog'
import { EditorLanes } from '#editor/editor/lanes'
import { defineEditorExtension, EditorExtensions } from '#editor/editor/extensions'

interface WaveClip extends Clip {
	wave?: number
}

const sent: unknown[] = []
const waveLane = defineLane<WaveClip>({
	kind: 'td.wave',
	name: 'Waves',
	length: () => 0,
	run: (_cut, item, from) => void (from === 0 && sent.push(item.wave)),
	editor: {
		color: '#d9a441',
		moment: true,
		fields: [{ key: 'wave', kind: 'number', optional: true }],
		label: (item) => (item.wave ? `wave ${item.wave}` : 'next wave'),
		check: (item) => (item.wave && item.wave > 10 ? `the game has 10 waves, not ${item.wave}` : undefined)
	}
})

describe('a lane of the game’s own', () => {
	it('is a lane of the view’s and the editor’s with no cast', () => {
		const view: Pick<GameView, 'cinematics'> = {
			cinematics: { lanes: [waveLane] }
		}
		const registry = new LaneRegistry([...BUILT_IN_LANES, ...view.cinematics!.lanes!])
		expect(registry.get('td.wave')?.name).toBe('Waves')
		expect(registry.kinds().at(-1)).toBe('td.wave')
	})

	it('is known to the editor from the view, an extension, or code; one of a kind in the place of the other until it goes', () => {
		let touched = 0
		const editor = {
			view: {
				cinematics: { lanes: [waveLane] }
			} as Partial<GameView>,
			changes: { mark: () => touched++ }
		}
		const lanes = new EditorLanes(editor as never)
		expect(lanes.get('td.wave')).toBe(waveLane)
		// the same registry while nothing changed: what the panel draws from is not made again on every touch
		expect(lanes.registry()).toBe(lanes.registry())
		const louder = defineLane<WaveClip>({ ...waveLane, name: 'Waves, louder' })
		const takeAway = lanes.add(louder)
		expect(lanes.get('td.wave')?.name).toBe('Waves, louder')
		expect(touched).toBe(1)
		takeAway()
		expect(lanes.get('td.wave')).toBe(waveLane)
		// an extension's lanes come and go with it
		const shipped = defineEditorExtension({ id: 'td.lanes', lanes: [defineLane<WaveClip>({ kind: 'td.boss', name: 'Boss' })] })
		const host = { lanes, changes: { mark: () => {} } }
		const extensions = new EditorExtensions(host as never)
		const remove = extensions.add(shipped)
		expect(lanes.get('td.boss')?.name).toBe('Boss')
		remove()
		expect(lanes.get('td.boss')).toBeUndefined()
		extensions.dispose()
	})

	it('makes its new items as moments, and is checked as the client’s are', () => {
		expect(defaultItem(waveLane as never, 2)).toEqual({ at: 2 })
		expect(
			defaultItem(
				BUILT_IN_LANES.find((lane) => lane.kind === 'time'),
				2
			)
		).toMatchObject({ at: 2, for: 1 })
		// a new clip of the screen or the units says nothing yet (it was every number at 1: a black, blurred, squashed screen)
		const kind = (of: string) => BUILT_IN_LANES.find((lane) => lane.kind === of)
		expect(defaultItem(kind('screen'), 2)).toEqual({ at: 2, for: 1 })
		expect(defaultItem(kind('units'), 2)).toEqual({ at: 2, for: 1, unit: '', clip: '' })
		const def = readCinematic(
			{
				id: 'w',
				lanes: [
					{
						id: 'waves',
						kind: 'td.wave',
						items: [
							{ at: 1, wave: 3 },
							{ at: 2, wave: 12 }
						]
					}
				],
				markers: []
			},
			{ lanes: [waveLane] }
		)
		const names = {
			units: new Set<string>(),
			regions: new Set<string>(),
			cameras: new Set<string>(),
			paths: new Set<string>(),
			cinematics: new Set<string>()
		}
		expect(cinematicProblems(def, names, new LaneRegistry([waveLane])).map((problem) => problem.message)).toEqual([
			'w: the game has 10 waves, not 12, Waves at 2s'
		])
	})
})
