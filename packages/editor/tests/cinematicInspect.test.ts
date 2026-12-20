/**
 * The Inspector of a cinematic and its paths in the scene (cinematic plan E3), as plain functions: a field of several
 * selected set at once (a field of a field too), refs made and renamed, the camera's path on the ground as it plays
 * (straight, smooth, bezier with its handles), a key or a handle found under the pointer and dragged; the eases drawn;
 * a drag of the scene's (`grab`) told the pointer as it moves and is let go
 */
import { describe, expect, it } from 'vitest'
import { type CinematicDef, readCinematic } from '@v12-engine/client'
import { BUILT_IN_LANES, LaneRegistry } from '@v12-engine/client'
import { cameraPoseAt } from '@v12-engine/client'
import { addStep, fieldOf, freeRefName, setRef, setSelected, withField } from '#editor/editor/cinematic'
import { cinematicItemProblems } from '#editor/editor/cinematicCatalog'
import { cameraPaths, grabAt, moveHandle, moveKey, selectsCameraKey } from '#editor/editor/cinematicPaths'
import { EditorPickRequests } from '#editor/editor/parts/pickRequests'
import { ease } from '@v12-engine/client'
import { easePath } from '#editor/ui/CinematicInspector.tsx'

const lanes = BUILT_IN_LANES

const shot = (x: number, z: number) => ({ x, z, distance: 30, yaw: 0, pitch: 0.9 })

function made(): CinematicDef {
	return readCinematic(
		{
			id: 'td.intro',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: shot(0, 0) },
						{ at: 2, value: shot(10, 0), path: 'bezier', handles: { in: { x: 0, z: 5 } } },
						{ at: 4, value: shot(20, 0), path: 'smooth' },
						{ at: 6, value: { view: 'gate' } }
					]
				},
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 1, speaker: 'a', text: 'One' },
						{ at: 3, speaker: 'b', text: 'Two', side: 'left' }
					]
				},
				{ id: 'env', kind: 'env', items: [{ at: 0, value: { hour: 8 } }] }
			],
			markers: []
		},
		{ lanes }
	)
}

const view = (name: string) => (name === 'gate' ? shot(30, 10) : undefined)

describe('the Inspector’s edits', () => {
	it('reads and sets a field of a field, taking an empty one away', () => {
		const key = { at: 0, value: { hour: 8 } }
		expect(fieldOf(key, 'value.hour')).toBe(8)
		expect(withField(key, 'value.hour', 20)).toEqual({ at: 0, value: { hour: 20 } })
		expect(withField(key, 'value.hour', undefined)).toEqual({ at: 0, value: {} })
		expect(key.value.hour).toBe(8)
		const line = { at: 1, text: 'x', side: 'left' }
		expect(withField(line, 'side', undefined)).toEqual({ at: 1, text: 'x' })
		expect(withField(line, 'at', -3).at).toBe(0)
	})

	it('sets a field of every item selected at once, and leaves a locked lane’s', () => {
		const def = made()
		const both = { items: [0, 1].map((index) => ({ lane: 'dialog', index })), markers: [] }
		const edited = setSelected(def, both, 'side', 'right')
		expect(edited.def.lanes[1].items.map((item) => (item as { side?: string }).side)).toEqual(['right', 'right'])
		expect(edited.selection).toEqual(both)
		// the def handed in is kept, for undo
		expect((def.lanes[1].items[0] as { side?: string }).side).toBeUndefined()
		const locked = setSelected(def, both, 'side', 'right', { locked: new Set(['dialog']) })
		expect(locked.def.lanes[1].items).toEqual(def.lanes[1].items)
		// an item moved by its time stays selected where it goes
		const moved = setSelected(def, { items: [{ lane: 'dialog', index: 0 }], markers: [] }, 'at', 5)
		expect(moved.selection.items).toEqual([{ lane: 'dialog', index: 1 }])
	})

	it('makes, renames and takes away refs, keeping their order', () => {
		let def = made()
		def = setRef(def, 'hero', { name: 'Aldric' })
		def = setRef(def, freeRefName(def, 'hero'), { query: { type: 'footman', owner: 'me', near: 'hero', nearest: true } })
		expect(Object.keys(def.refs!)).toEqual(['hero', 'hero-2'])
		def = setRef(def, 'hero', def.refs!.hero, 'king')
		expect(Object.keys(def.refs!)).toEqual(['king', 'hero-2'])
		expect(def.refs!['hero-2']).toEqual({ query: { type: 'footman', owner: 'me', near: 'hero', nearest: true } })
		// read back from its file as it was made
		expect(readCinematic(JSON.parse(JSON.stringify(def)), { lanes }).refs).toEqual(def.refs)
		def = setRef(setRef(def, 'king', undefined), 'hero-2', undefined)
		expect(def.refs).toBeUndefined()
	})
})

describe('the camera’s path in the scene', () => {
	it('is the line the camera’s point takes as it plays, through every key', () => {
		const def = made()
		const [path] = cameraPaths(def, { view, step: 0.05 })
		expect(path.lane).toBe('camera')
		expect(path.keys.map((key) => [key.point.x, key.point.z, key.fixed])).toEqual([
			[0, 0, false],
			[10, 0, false],
			[20, 0, false],
			[30, 10, true]
		])
		// sampled from the lane itself: a point of the line is the pose then
		const items = def.lanes[0].items
		const at = cameraPoseAt(items, 1, view)!
		const sample = path.line[20]
		expect(sample.x).toBeCloseTo(at.x, 6)
		expect(sample.z).toBeCloseTo(at.z, 6)
		// the bezier bends the line out to its handle's side
		expect(Math.max(...path.line.slice(0, 41).map((point) => point.z))).toBeGreaterThan(1)
		// its handles: in, at the key reached along a bezier; out, at the key before it
		expect(path.keys[1].in).toEqual({ x: 10, z: 5 })
		expect(path.keys[0].out).toEqual({ x: 0, z: 0 })
		expect(path.keys[2].in).toBeUndefined()
		expect(selectsCameraKey(def, { items: [{ lane: 'camera', index: 1 }], markers: [] })).toBe(true)
		expect(selectsCameraKey(def, { items: [{ lane: 'dialog', index: 0 }], markers: [] })).toBe(false)
	})

	it('draws a smooth rail with its bends rounded, a straight one through its corners', () => {
		const road = [
			{ x: 0, z: 0 },
			{ x: 20, z: 0 },
			{ x: 20, z: 20 }
		]
		const railed = (smooth?: boolean) =>
			readCinematic({
				id: 'rail',
				lanes: [
					{
						id: 'camera',
						kind: 'camera',
						items: [
							{ at: 0, value: { rail: 'road', distance: 15, pitch: 0.7, yaw: 'along', ...(smooth && { smooth }) } },
							{ at: 2, value: shot(0, 0) }
						]
					}
				]
			})
		const context = { view, step: 0.01, path: (name: string) => (name === 'road' ? road : undefined) }
		const corner = (def: CinematicDef) => Math.min(...cameraPaths(def, context)[0].line.map((point) => Math.hypot(point.x - 20, point.z)))
		expect(corner(railed())).toBeLessThan(0.5)
		// from half way along the first leg to half way along the second: its middle (10/4)√2 from the corner
		expect(corner(railed(true))).toBeCloseTo((10 / 4) * Math.SQRT2, 0)
	})

	it('finds the key or handle under the pointer, and drags it on the ground', () => {
		const def = made()
		const paths = cameraPaths(def, { view })
		// a plain projection: ten pixels a unit of ground
		const project = (point: { x: number; z: number }) => ({ x: point.x * 10, y: point.z * 10 })
		expect(grabAt(paths, project, 101, 2)).toEqual({ ref: { lane: 'camera', index: 1 }, part: 'key' })
		expect(grabAt(paths, project, 100, 48)).toEqual({ ref: { lane: 'camera', index: 1 }, part: 'in' })
		// a view's key is the map's: not dragged
		expect(grabAt(paths, project, 300, 100)).toBeUndefined()
		expect(grabAt(paths, project, 160, 60)).toBeUndefined()
		const moved = moveKey(def, { lane: 'camera', index: 1 }, { x: 12.345, z: -4 })
		expect(moved.def.lanes[0].items[1]).toMatchObject({ value: { x: 12.35, z: -4, distance: 30 }, handles: { in: { x: 0, z: 5 } } })
		const pulled = moveHandle(def, { lane: 'camera', index: 1 }, 'in', { x: 14, z: 8 }, { x: 10, z: 0 })
		expect((pulled.def.lanes[0].items[1] as unknown as { handles: unknown }).handles).toEqual({ in: { x: 4, z: 8 } })
		expect(def.lanes[0].items[1]).toMatchObject({ handles: { in: { x: 0, z: 5 } } })
	})
})

describe('the scene’s drag of a panel’s', () => {
	it('is told the pointer as it moves held and as it is let go; a press it does not take is the tool’s', () => {
		const host = {
			say: () => {},
			status: '',
			changes: { mark: () => {} },
			picking: { groundAt: (x: number, y: number) => ({ x, z: y }) },
			screen: { pickAt: () => null }
		}
		const requests = new EditorPickRequests(host as never)
		const heard: string[] = []
		requests.ask({
			many: true,
			pick: () => heard.push('pick'),
			grab: (at) =>
				at.x < 10 && {
					move: (to) => heard.push(`move ${to.x}`),
					drop: (to) => heard.push(`drop ${to.x}`),
					cancel: () => heard.push('cancel')
				}
		})
		const keys = { shift: false, alt: false, ctrl: false }
		expect(requests.passes()).toBe(true)
		expect(requests.pressed(50, 0, keys)).toBe(false)
		expect(requests.pressed(5, 0, keys)).toBe(true)
		requests.dragged(6, 0, keys, false)
		requests.dragged(7, 0, keys, true)
		expect(requests.dragging).toBeUndefined()
		// Escape takes a drag back, and does not stop a panel that only drags
		expect(requests.pressed(5, 0, keys)).toBe(true)
		expect(requests.escape()).toBe(true)
		expect(requests.escape()).toBe(false)
		expect(requests.active).toBeDefined()
		expect(heard).toEqual(['move 6', 'drop 7', 'cancel'])
	})
})

describe('the ease picker', () => {
	it('draws a curve from the bottom left to the top right', () => {
		const path = easePath(ease.inOutQuad, 40, 6)
		expect(path.startsWith('M6.0,34.0')).toBe(true)
		expect(path.endsWith('34.0,6.0')).toBe(true)
	})
})

describe('the eases', () => {
	it('each goes from 0 to 1', () => {
		for (const [name, curve] of Object.entries(ease)) {
			expect(curve(0), name).toBeCloseTo(0, 6)
			expect(curve(1), name).toBeCloseTo(1, 6)
		}
		expect(Object.keys(ease).length).toBeGreaterThanOrEqual(24)
	})
})

describe('a sequence and the world’s waits in the Inspector (CN2)', () => {
	const sequence = (item: Record<string, unknown>) => ({
		id: 'scene',
		lanes: [{ id: 'units', kind: 'units', items: [item] }],
		markers: []
	})

	it('sets a field through a place in a list, the list kept a list and its empty places what a file can have', () => {
		const item = { at: 0, until: { inRange: ['a'] } }
		const cells = withField(item, 'until.inRange.2', 6)
		expect(fieldOf(cells, 'until.inRange')).toEqual(['a', null, 6])
		expect(item.until.inRange).toEqual(['a'])
		expect(fieldOf(withField(cells, 'until.inRange.2', undefined), 'until.inRange')).toEqual(['a'])
		// made from nothing: a list, where a number comes next
		expect(fieldOf(withField({ at: 0 }, 'until.inRange.0', 'a'), 'until')).toEqual({ inRange: ['a'] })
		const steps = { at: 0, steps: [{ order: 'move' }, {}] }
		expect(fieldOf(withField(steps, 'steps.1.kill', true), 'steps')).toEqual([{ order: 'move' }, { kill: true }])
		// a step with nothing left keeps its place
		expect(fieldOf(withField(steps, 'steps.0.order', undefined), 'steps')).toEqual([{}, {}])
	})

	it('makes an item a sequence, what it does its first step, and adds to one that is', () => {
		const def = readCinematic(sequence({ at: 1, for: 3, unit: 'a', order: 'move', to: { x: 1, z: 2 } }), { lanes })
		const selection = { items: [{ lane: 'units', index: 0 }], markers: [] }
		const made = addStep(def, selection)
		const [one] = made.def.lanes[0].items
		expect(one).toEqual({ at: 1, for: 3, unit: 'a', steps: [{ order: 'move', to: { x: 1, z: 2 } }, {}] })
		// what the file reads, as it will be read back
		expect(() => readCinematic(made.def as never, { lanes })).not.toThrow()
		const more = addStep(made.def, selection)
		expect((more.def.lanes[0].items[0] as Record<string, unknown[]>).steps).toHaveLength(3)
	})

	it('says a unit of a step, or of the world’s words, that is not on the map, and a wait with no condition', () => {
		const def = readCinematic(
			{
				id: 'scene',
				lanes: [
					{
						id: 'units',
						kind: 'units',
						items: [{ at: 0, unit: 'hero', steps: [{ unit: 'ghost', order: 'move' }, { together: [{ unit: 'shade', kill: true }] }] }]
					},
					{
						id: 'control',
						kind: 'control',
						items: [
							{ at: 1, wait: 'until', until: { dead: 'wraith' } },
							{ at: 2, wait: 'until', until: { inRange: ['hero', 'spectre'] } },
							{ at: 3, wait: 'until' }
						]
					}
				],
				markers: []
			},
			{ lanes }
		)
		const names = {
			units: new Set(['hero']),
			regions: new Set<string>(),
			cameras: new Set<string>(),
			paths: new Set<string>(),
			cinematics: new Set<string>()
		}
		const said = [...cinematicItemProblems(def, names as never, new LaneRegistry(lanes)).values()].flat().join('\n')
		for (const name of ['ghost', 'shade', 'wraith', 'spectre']) expect(said).toContain(`"${name}"`)
		expect(said).toContain('needs both and the cells')
		expect(said).toContain('says none')
	})

	it('sets the fields of a fight by their paths, takes them away, and says a target that is not on the map', () => {
		const item = { at: 0, unit: 'hero' } as never
		const fought = withField(withField(withField(item, 'fight.target', 'ghost'), 'fight.outcome', 'draw'), 'fight.seconds', 5)
		expect(fieldOf(fought, 'fight')).toEqual({ target: 'ghost', outcome: 'draw', seconds: 5 })
		expect(fieldOf(withField(fought, 'fight.flash', [1, 0, 0]), 'fight.flash')).toEqual([1, 0, 0])
		const def = readCinematic(
			{
				id: 'scene',
				lanes: [{ id: 'u', kind: 'units', items: [{ at: 0, unit: 'hero', fight: { target: 'ghost', outcome: 'draw', seconds: 5 } }] }],
				markers: []
			},
			{ lanes }
		)
		const names = {
			units: new Set(['hero']),
			regions: new Set<string>(),
			cameras: new Set<string>(),
			paths: new Set<string>(),
			cinematics: new Set<string>()
		}
		const said = [...cinematicItemProblems(def, names as never, new LaneRegistry(lanes)).values()].flat().join('\n')
		expect(said).toContain('"ghost"')
		const fields = new LaneRegistry(lanes).get('units')!.editor!.fields!.map((field) => field.key)
		expect(fields).toEqual(expect.arrayContaining(['fight.target', 'fight.outcome', 'fight.seconds', 'fight.flash']))
		expect(new LaneRegistry(lanes).get('units')!.editor!.label!(def.lanes[0].items[0] as never)).toBe('hero: fights ghost (draw)')
	})
})
