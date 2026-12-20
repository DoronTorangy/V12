/**
 * Composition (cinematic plan D3): a long cinematic in sections played one at a time (`cut.section`); a def included
 * in another on a control lane, on the outer's clock, seeked into part way; a loop over a stretch until the script
 * ends it; `cut.preload` loading what the defs need, those they include too
 */
import { describe, expect, it } from 'vitest'
import { type CinematicDef, Cut, readCinematic, writeCinematic } from '@v12-engine/client'
import { sectionAt, setDefLoop, toggleSections } from '#editor/editor/cinematic'
import { nullCinematicStage, type Stage } from '@v12-engine/client'

function staged(defs: Record<string, CinematicDef> = {}) {
	const heard: string[] = []
	const preloaded: string[] = []
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => ({ x: 0, z: 0 }),
		named: () => undefined,
		playClip: () => false,
		cinematic: (id: string) => defs[id],
		preload: async (def: CinematicDef) => {
			preloaded.push(def.id, ...(def.preload?.types ?? []))
			for (const lane of def.lanes)
				for (const item of lane.items) if ('include' in item && defs[item.include as string]) preloaded.push(item.include as string)
		}
	} as unknown as Stage
	const cut = new Cut(stage)
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 5; i++) await Promise.resolve()
	}
	cut.on('lane:hooks:clip', (_cut, event) => void heard.push((event.item as unknown as { hook: string }).hook))
	return { cut, frames, heard, preloaded }
}

/** A def whose hooks lane says each second's name as it is reached */
const said = (id: string, names: string[], extra: Partial<CinematicDef> = {}) =>
	readCinematic({
		id,
		lanes: [{ id: 'h', kind: 'hooks', items: names.map((name, at) => ({ at, hook: `${id}:${name}` })) }],
		length: names.length,
		...extra
	})

describe('sections', () => {
	it('plays one section of a def from its marker to the next', async () => {
		const opening = said('opening', ['sea', 'sea2', 'shore', 'shore2', 'keep'], {
			markers: [
				{ at: 0, name: 'sea', kind: 'section' },
				{ at: 2, name: 'shore', kind: 'section' },
				{ at: 4, name: 'keep', kind: 'section' }
			]
		} as never)
		expect(opening.markers[1].kind).toBe('section')
		expect(writeCinematic(opening)).toContain('"kind": "section"')
		const { cut, frames, heard } = staged()
		void cut.play(opening).catch(() => {})
		let over = false
		void cut.section('shore').then(() => (over = true))
		await frames(1.5)
		expect(over).toBe(false)
		await frames(0.6)
		expect(over).toBe(true)
		expect(heard.filter((hook) => hook.startsWith('opening:'))).toEqual(['opening:sea', 'opening:shore', 'opening:shore2', 'opening:keep'])
		expect(() => readCinematic({ id: 'x', lanes: [], markers: [{ at: 0, name: 'a', kind: 'chapter' }] })).toThrow(/section/)
	})
})

describe('a def inside a def', () => {
	it('plays the included def on the outer’s clock, from as far into it as a seek lands', async () => {
		const inner = said('inner', ['a', 'b', 'c'])
		const outer = readCinematic({
			id: 'outer',
			lanes: [{ id: 'c', kind: 'control', items: [{ at: 1, include: 'inner' }] }],
			length: 5
		})
		const { cut, frames, heard } = staged({ inner })
		let over = false
		void cut.play(outer).then(
			() => (over = true),
			() => {}
		)
		await frames(2.1)
		expect(heard.filter((hook) => hook.startsWith('inner:'))).toEqual(['inner:a', 'inner:b'])
		// a seek into it: from 1.5 s into the inner, nothing of it heard again before that
		heard.length = 0
		cut.seek(2.5)
		await frames(0.1)
		expect(heard.filter((hook) => hook.startsWith('inner:'))).toEqual([])
		await frames(0.6)
		expect(heard.filter((hook) => hook.startsWith('inner:'))).toEqual(['inner:c'])
		await frames(2)
		expect(over).toBe(true)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'control', items: [{ at: 0, include: 'a', wait: 'key' }] }] })).toThrow(/not both/)
	})
})

describe('a loop', () => {
	it('goes round its stretch until the script ends it, then plays on to the end', async () => {
		const menu = said('menu', ['in', 'fly', 'fly2', 'out'], { loop: { from: 1, to: 3 } } as never)
		expect(menu.loop).toEqual({ from: 1, to: 3 })
		const { cut, frames, heard } = staged()
		let over = false
		void cut.play(menu).then(
			() => (over = true),
			() => {}
		)
		await frames(7.1)
		// in, then fly fly2 three times round
		expect(heard.filter((hook) => hook.startsWith('menu:'))).toEqual([
			'menu:in',
			'menu:fly',
			'menu:fly2',
			'menu:fly',
			'menu:fly2',
			'menu:fly',
			'menu:fly2',
			'menu:fly'
		])
		expect(over).toBe(false)
		cut.endLoop()
		await frames(2.1)
		expect(heard.filter((hook) => hook.startsWith('menu:')).slice(-2)).toEqual(['menu:fly2', 'menu:out'])
		await frames(1)
		expect(over).toBe(true)
		expect(() => readCinematic({ id: 'x', lanes: [], loop: { from: 2, to: 1 } })).toThrow(/after/)
	})
})

describe('preload', () => {
	it('loads what the defs need by id and the models of types, those they include too', async () => {
		const inner = said('inner', ['a'])
		const outer = readCinematic({
			id: 'outer',
			lanes: [{ id: 'c', kind: 'control', items: [{ at: 1, include: 'inner' }] }],
			preload: { types: ['dragon'], sounds: ['roar'] }
		})
		expect(outer.preload).toEqual({ types: ['dragon'], sounds: ['roar'] })
		const { cut, preloaded } = staged({ inner, outer })
		await cut.preload('outer', { types: ['soldier'] })
		expect(preloaded).toEqual(['outer', 'dragon', 'inner', 'preload', 'soldier'])
	})
})

describe('in the editor', () => {
	it('makes markers sections and back, finds the section of a time, and sets the cinematic’s loop', () => {
		const def = readCinematic({
			id: 'e',
			lanes: [],
			markers: [
				{ at: 0, name: 'sea' },
				{ at: 4, name: 'shore' },
				{ at: 6, name: 'gull' }
			],
			length: 10
		})
		const both = toggleSections(def, [0, 1]).def
		expect(both.markers.map((marker) => marker.kind)).toEqual(['section', 'section', undefined])
		expect(sectionAt(both, 5, 10)).toEqual({ name: 'shore', from: 4, to: 10 })
		expect(sectionAt(both, 2, 10)).toEqual({ name: 'sea', from: 0, to: 4 })
		// the one at the playhead, when none is selected; all sections already: plain again
		expect(toggleSections(both, [], 4).def.markers[1].kind).toBeUndefined()
		const looped = setDefLoop(def, { from: 2, to: 8 })
		expect(readCinematic(JSON.parse(writeCinematic(looped))).loop).toEqual({ from: 2, to: 8 })
		expect(setDefLoop(looped, null).loop).toBeUndefined()
	})
})
