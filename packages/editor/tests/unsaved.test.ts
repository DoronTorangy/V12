/** Leaving a map for another (Leave, New, Open) asks first where anything is unsaved: the map, or a game file a panel wrote */
import { describe, expect, it } from 'vitest'
import { EditorClient } from '#editor/editor/EditorClient'

/** `mayDiscard` over what it reads: the map's files, the game's files, and the shell that asks */
async function discarding(mapDirty: boolean, gameFiles: string[], answer: boolean, pinned = false) {
	const asked: number[] = []
	const client = Object.assign(Object.create(EditorClient.prototype), {
		mapFiles: { dirty: mapDirty },
		files: { unsaved: () => gameFiles },
		tabs: { keepsOpen: pinned },
		shell: { confirmDiscard: async () => (asked.push(1), answer) }
	}) as EditorClient
	return { may: await client.mayDiscard(), asked }
}

describe('whether a map may be left', () => {
	it('is so without asking where nothing is unsaved', async () => {
		expect(await discarding(false, [], false)).toEqual({ may: true, asked: [] })
	})
	it('asks where anything is unsaved, a game file included, and goes by the answer', async () => {
		expect(await discarding(false, ['waves.json'], false)).toEqual({ may: false, asked: [1] })
		expect(await discarding(true, [], true)).toEqual({ may: true, asked: [1] })
	})
	it('is so without asking where the map is pinned as a tab: it is kept, changes and all (RV104)', async () => {
		expect(await discarding(true, [], false, true)).toEqual({ may: true, asked: [] })
	})
})
