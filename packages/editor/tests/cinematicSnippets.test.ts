/**
 * Templates and snippets of the Cinematic panel (CN40): a group of items put in at the playhead as a paste puts them
 * (the lanes it has none of made, a lane taken there left for a new one), each template reading back as a cinematic, a
 * selection saved as a snippet and its file read again (one the game's cinematics do not list)
 */
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, readCinematic, writeCinematic } from '@v12-engine/client'
import { CinematicFiles, newCinematic } from '#editor/editor/cinematic'
import { insertSnippet, readSnippet, SNIPPET_TEMPLATES, SnippetFiles, snippetOf, snippetSummary } from '#editor/editor/cinematicSnippets'
import { type EditorFiles, EditorGameFiles } from '#editor/editor/gameFiles'

const lanes = BUILT_IN_LANES
const context = { pose: { x: 10, z: 20, distance: 30, yaw: 0.5, pitch: 0.9 }, speakers: ['td.king', 'td.hero'], effects: ['spark', 'big-explosion'] }

function filesOf() {
	const kept = new Map<string, string>()
	const store: EditorFiles = {
		read: async (path) => kept.get(path),
		write: async (path, text) => void kept.set(path, text),
		list: async (dir = '') => [...kept.keys()].filter((path) => path.startsWith(`${dir}/`)),
		remove: async (path) => void kept.delete(path)
	}
	return new EditorGameFiles(store, () => {})
}

describe('templates and snippets', () => {
	it('put each template in at the playhead, the lanes it needs made, and it reads back', () => {
		for (const template of SNIPPET_TEMPLATES) {
			const { def, selection } = insertSnippet(newCinematic('td.intro'), template.make(context), 5, { lanes })
			// what was put in is selected, every item of it at the playhead or after
			expect(selection.items.length, template.name).toBe(template.make(context).items.length)
			for (const lane of def.lanes) for (const item of lane.items) expect(item.at).toBeGreaterThanOrEqual(5)
			const read = readCinematic(JSON.parse(writeCinematic(def)), { lanes: [...lanes] })
			expect(read.lanes.map((lane) => lane.kind).sort(), template.name).toEqual(
				[...new Set(template.make(context).items.map((each) => each.kind))].sort()
			)
		}
	})

	it('make the intro for where the view looks: pushed in to it, with the bars and a fade from black', () => {
		const { def } = insertSnippet(newCinematic('td.intro'), SNIPPET_TEMPLATES.find((each) => each.name === 'intro')!.make(context), 2, { lanes })
		const camera = def.lanes.find((lane) => lane.kind === 'camera')!
		expect(camera.items.map((item) => item.at)).toEqual([2, 6])
		expect((camera.items[1] as { value: { distance: number } }).value.distance).toBe(30)
		expect((camera.items[0] as { value: { distance: number } }).value.distance).toBeGreaterThan(30)
		const screen = def.lanes.find((lane) => lane.kind === 'screen')!
		expect(screen.items.some((item) => (item as { letterbox?: unknown }).letterbox === true)).toBe(true)
		expect(screen.items.some((item) => (item as { fade?: number }).fade === 1)).toBe(true)
	})

	it('give the talk the game’s first two speakers, and the explosion an effect of the game’s', () => {
		const talk = SNIPPET_TEMPLATES.find((each) => each.name === 'dialog')!.make(context)
		const speakers = talk.items.filter((each) => each.kind === 'dialog').map((each) => (each.item as unknown as { speaker: string }).speaker)
		expect(speakers).toEqual(['td.king', 'td.hero', 'td.king', 'td.hero'])
		const boom = SNIPPET_TEMPLATES.find((each) => each.name === 'explosion')!.make(context)
		expect((boom.items.find((each) => each.kind === 'fx')!.item as unknown as { fx: string }).fx).toBe('big-explosion')
	})

	it('make the duel of the first two units named on the map, a fight with a fixed outcome that reads back', () => {
		const duel = SNIPPET_TEMPLATES.find((each) => each.name === 'duel')!
		const named = duel.make({ ...context, units: ['kinsman', 'cow', 'extra'] })
		expect(named.items.map((each) => each.item)).toEqual([{ at: 0, unit: 'kinsman', fight: { target: 'cow', outcome: 'kill', seconds: 4 } }])
		const { def } = insertSnippet(newCinematic('td.intro'), named, 1, { lanes })
		const read = readCinematic(JSON.parse(writeCinematic(def)), { lanes: [...lanes] })
		expect(read.lanes[0].items[0]).toMatchObject({ at: 1, unit: 'kinsman', fight: { target: 'cow', outcome: 'kill', seconds: 4 } })
		// a map with no units named gives names to fill in
		expect(duel.make(context).items[0].item).toMatchObject({ unit: 'attacker', fight: { target: 'defender' } })
	})

	it('go onto the lanes there where they are free, and onto new lanes where they are not', () => {
		const base = readCinematic(
			{
				id: 'td.intro',
				lanes: [
					{ id: 'camera', kind: 'camera', items: [{ at: 7, value: { view: 'gate' } }] },
					{ id: 'screen', kind: 'screen', items: [] }
				]
			},
			{ lanes: [...lanes] }
		)
		const intro = SNIPPET_TEMPLATES.find((each) => each.name === 'intro')!.make(context)
		// the camera's keys at 5 and 9 lie over nothing there: on the lane there
		const free = insertSnippet(base, intro, 5, { lanes }).def
		expect(free.lanes.map((lane) => lane.id)).toEqual(['camera', 'screen'])
		expect(free.lanes[0].items.map((item) => item.at)).toEqual([5, 7, 9])
		// at 7, a key is there already: a camera lane of their own
		const taken = insertSnippet(base, intro, 3, { lanes }).def
		expect(taken.lanes.map((lane) => lane.id)).toEqual(['camera', 'camera-2', 'screen'])
		// a locked lane is not put on
		const locked = insertSnippet(base, intro, 0, { lanes, locked: new Set(['screen']) }).def
		expect(locked.lanes.map((lane) => lane.id)).toContain('screen-2')
	})

	it('save what is selected as a snippet: a file of its own the cinematics do not list, read back to put in again', async () => {
		const files = filesOf()
		const def = insertSnippet(newCinematic('td.intro'), SNIPPET_TEMPLATES[3].make(context), 4, { lanes })
		const snippet = snippetOf(def.def, def.selection, 'boom')
		expect(snippet.items.map((each) => each.item.at)).toEqual([0, 0, 0, 0])
		expect(snippetSummary(snippet)).toBe('4 items on fx, camera, audio, screen')
		const snippets = new SnippetFiles(files)
		await snippets.write(snippet)
		expect(await snippets.list()).toEqual(['boom'])
		expect(await new CinematicFiles(files).list()).toEqual([])
		const read = (await snippets.read('boom'))!
		expect(read.items).toEqual(snippet.items)
		const again = insertSnippet(newCinematic('td.outro'), read, 1, { lanes }).def
		expect(again.lanes.flatMap((lane) => lane.items).every((item) => item.at === 1)).toBe(true)
		await expect(snippets.write({ ...snippet, name: '../out' })).rejects.toThrow(/not a snippet's name/)
	})

	it('read a snippet’s file with the path of what is wrong', () => {
		expect(() => readSnippet({ items: [{ lane: 'camera', item: { at: 0 } }] }, 'bad')).toThrow(
			'cinematics/snippets/bad.json.items[0] is { lane, kind, item'
		)
		expect(() => readSnippet([], 'bad')).toThrow('is { items, markers }')
		expect(readSnippet({ items: [], markers: [{ at: 1, name: 'go' }] }, 'ok').markers).toEqual([{ at: 1, name: 'go' }])
	})
})
