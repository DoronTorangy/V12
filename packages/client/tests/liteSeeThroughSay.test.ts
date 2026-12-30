/**
 * The rest of the lite twin of `seeThrough.test.ts` (frame for frame beside the client's, and a building drawn in its
 * dithered variant while in the way: `liteUnitsLayers`): what is seen through on lite (`lite/units/seeThrough.ts`), as
 * the old file's cases say. Off until the game or the map says anything, the map's over the game's, code's own; what
 * stands between the camera and an own unit faded out over `fade` and back in, not what is behind it or aside, each
 * told how much of it is left (`show`); for whom the game says (own, selected, allies, all, a test of its own), code's
 * units (`targets`) and its say thing by thing (`decide`); the map's doodads found in the way, and buildings only when
 * asked; a thing held in code until let go; the style `none` telling nothing (code shows it its own way).
 *
 * The cutout style: a hole round each unit something stands in front of, eased in and out, in the block the views
 * bind (`holes`), and what is in front told to draw itself with them cut through it (`show(thing, 1, true)`); the
 * same holes frame for frame as the client's (`liteUnitsLayers`), a doodad faded or cut on a copy of its own
 * (`liteSceneryBatching`).
 * Obsolete on lite: the shaders told in uniforms (a copy by where it stands, merged by its vertices) and at most
 * `SEE_THROUGH_SLOTS` of them, the nearest first; the plugin's code put only in the meshes that need it, behind its
 * define, in GLSL and WGSL: lite tells every thing in the way to who draws it (`show`), which draws it in a dithered
 * variant of its kind while it is not whole.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { SeeThroughEntity, SeeThroughTarget } from '#client/client/seeThrough'
import { SeeThrough, type SeeThroughHost, sharedAt } from '#client/lite/units/seeThrough'

type Kind = 'unit' | 'resource' | 'building'
const entity = (id: number, kind: Kind, x: number, z: number, own = false): SeeThroughEntity => ({
	id,
	owner: own ? 1 : 2,
	isUnit: kind === 'unit',
	isBuilding: kind === 'building',
	isResource: kind === 'resource',
	hidden: false,
	inSight: true,
	pos: { x, z },
	own: own ? {} : undefined
})

/** A camera south of the unit (towards -z), up high, as the RTS camera stands; what each thing is told */
function world(entities: SeeThroughEntity[], doodads: MapDoodad[] = []) {
	const seeThrough = new SeeThrough()
	const selected = new Set<number>()
	let eye = { x: 20, y: 20, z: 2 }
	const shown = new Map<string, number>()
	const holed = new Map<string, boolean>()
	const host: SeeThroughHost = {
		eye: () => eye,
		entities: () => entities,
		selected: () => selected,
		friend: (e) => e.owner === 1,
		place: (e, out: SeeThroughTarget) => Object.assign(out, { x: e.pos.x, y: 0, z: e.pos.z, height: 1.6, radius: 0.5 }),
		inView: () => true,
		size: (e) => (e.isResource ? { radius: 1.5, top: 6 } : { radius: 2, top: 4 }),
		ground: () => 0,
		doodads: { version: 1, all: doodads, reach: () => 1.5, sizeOf: () => ({ y: 5 }) },
		show: (thing, share, hole) => {
			shown.set(`${thing.kind}:${thing.id}`, share)
			holed.set(`${thing.kind}:${thing.id}`, !!hole)
		}
	}
	seeThrough.attach(host)
	return { seeThrough, selected, shown, holed, moveEye: (to: typeof eye) => (eye = to) }
}

const ids = (seeThrough: SeeThrough) =>
	seeThrough.occluders
		.map((o) => `${o.kind}:${o.id}`)
		.sort()
		.join(' ')

describe('seeing through trees and scenery on lite (seeThrough.test.ts)', () => {
	it('is off until the game or the map says anything, and the map says over the game', () => {
		const { seeThrough } = world([])
		expect(seeThrough.on).toBe(false)
		seeThrough.look = {}
		expect(seeThrough.settings).toMatchObject({ on: true, who: 'own', style: 'fade', opacity: 0.3, trees: true, doodads: true, buildings: false })
		seeThrough.look = { on: false }
		expect(seeThrough.on).toBe(false)
		seeThrough.map = { on: true, opacity: 0.5 }
		expect(seeThrough.settings).toMatchObject({ on: true, opacity: 0.5 })
		seeThrough.map = undefined
		seeThrough.look = { opacity: 0.1, style: 'cutout' }
		seeThrough.map = { style: 'fade' }
		expect(seeThrough.settings).toMatchObject({ on: true, opacity: 0.1, style: 'fade' })
	})

	it('fades what stands between the camera and an own unit, not what is behind it or beside the way, and back in after', () => {
		const unit = entity(1, 'unit', 20, 20, true)
		const front = entity(10, 'resource', 20, 18)
		const behind = entity(11, 'resource', 20, 23.5)
		const aside = entity(12, 'resource', 28, 18)
		const { seeThrough, shown } = world([unit, front, behind, aside])
		seeThrough.look = { fade: 0.5 }
		seeThrough.frame(0.25)
		expect(ids(seeThrough)).toBe('tree:10')
		expect(seeThrough.occluders[0].fade).toBeCloseTo(0.5)
		expect(shown.get('tree:10')).toBeCloseTo(sharedAt(0.5, 0.3))
		seeThrough.frame(0.25)
		expect(seeThrough.occluders[0].fade).toBe(1)
		expect(shown.get('tree:10')).toBeCloseTo(0.3)
		expect([...shown.keys()]).toEqual(['tree:10'])
		// the unit walks out from behind it: it fades back in, whole again, then gone from the list
		;(unit.pos as { x: number }).x = 12
		seeThrough.frame(0.25)
		expect(seeThrough.occluders[0].fade).toBeCloseTo(0.5)
		seeThrough.frame(0.3)
		expect(seeThrough.occluders).toEqual([])
		expect(shown.get('tree:10')).toBe(1)
	})

	it('marks, of those by a hidden unit, only who may stand before it: they would be painted over with its shape', () => {
		const hidden = entity(1, 'unit', 20, 20, true)
		const tree = entity(10, 'resource', 19.2, 18)
		const [before, after, aside] = [entity(2, 'unit', 20.3, 17.4, true), entity(3, 'unit', 22.2, 22, true), entity(4, 'unit', 22.9, 20, true)]
		const { seeThrough } = world([hidden, before, after, aside, tree])
		seeThrough.look = { silhouettes: 1 }
		seeThrough.frame(0.1)
		expect([[...seeThrough.shaped], [...seeThrough.beside]]).toEqual([[1], [2]])
	})

	it('is done for whom the game says: own, selected, allies, all, or code', () => {
		const mine = entity(1, 'unit', 20, 20, true)
		const theirs = entity(2, 'unit', 40, 20)
		const trees = [entity(10, 'resource', 20, 18), entity(11, 'resource', 40, 18)]
		const { seeThrough, selected, moveEye } = world([mine, theirs, ...trees])
		moveEye({ x: 30, y: 20, z: 2 })
		const found = (look: NonNullable<SeeThrough['look']>) => {
			seeThrough.look = look
			seeThrough.frame(10)
			const result = ids(seeThrough)
			seeThrough.frame(10)
			seeThrough.frame(10)
			return result
		}
		expect(found({})).toBe('tree:10')
		expect(found({ who: 'all' })).toBe('tree:10 tree:11')
		expect(found({ who: 'selected' })).toBe('')
		selected.add(2)
		expect(found({ who: 'selected' })).toBe('tree:11')
		expect(found({ who: (unit) => unit.id === 2 })).toBe('tree:11')
		expect(found({ who: 'allies' })).toBe('tree:10')
		// code's own units, and its say thing by thing
		seeThrough.targets = () => [{ x: 40, y: 0, z: 20, height: 1.6, radius: 0.5 }]
		expect(found({})).toBe('tree:11')
		seeThrough.targets = undefined
		seeThrough.decide = (thing) => thing.id !== 10
		expect(found({})).toBe('')
		seeThrough.decide = undefined
	})

	it('finds doodads in the way, and buildings only when asked', () => {
		const unit = entity(1, 'unit', 20, 20, true)
		const house = entity(20, 'building', 20, 17)
		const rock: MapDoodad = { id: 7, model: 'rock.glb', x: 21, z: 18.5, yaw: 0, scale: [1, 1, 1] }
		const { seeThrough } = world([unit, house], [rock])
		seeThrough.look = {}
		seeThrough.frame(10)
		expect(ids(seeThrough)).toBe('doodad:7')
		seeThrough.look = { buildings: true, doodads: false }
		seeThrough.frame(10)
		seeThrough.frame(10)
		expect(ids(seeThrough)).toBe('building:20')
	})

	it('holds a thing seen through in code until let go, and tells nothing in the style that leaves it to code', () => {
		const unit = entity(1, 'unit', 20, 20, true)
		const tree = entity(10, 'resource', 50, 50)
		const front = entity(11, 'resource', 20, 18)
		const { seeThrough, shown } = world([unit, tree, front])
		seeThrough.look = {}
		const letGo = seeThrough.hold('tree', 10)
		seeThrough.frame(10)
		expect(ids(seeThrough)).toBe('tree:10 tree:11')
		expect(shown.get('tree:10')).toBeCloseTo(0.3)
		letGo()
		letGo()
		seeThrough.look = { style: 'none' }
		seeThrough.frame(10)
		seeThrough.frame(10)
		expect(ids(seeThrough)).toBe('tree:11')
		// code shows it its own way: whole as drawn
		expect(shown.get('tree:11')).toBe(1)
		expect(shown.get('tree:10')).toBe(1)
	})

	it('cuts a hole round a unit through what is in front of it in the cutout style, eased in and out over fade', () => {
		const unit = entity(1, 'unit', 20, 20, true)
		const front = entity(11, 'resource', 20, 18)
		const { seeThrough, holed } = world([unit, front])
		seeThrough.look = { style: 'cutout', radius: 2, fade: 0.2 }
		seeThrough.frame(0.1)
		// half way in: its middle, the radius times how far; what is in front drawn whole, the holes cut through it
		expect(seeThrough.holes[1]).toBe(1)
		expect(seeThrough.holes[2]).toBe(1)
		expect([...seeThrough.holes.slice(4, 8)]).toEqual([20, 0.8, 20, 1].map(Math.fround))
		expect(holed.get('tree:11')).toBe(true)
		seeThrough.frame(10)
		expect(seeThrough.holes[7]).toBe(2)
		// the unit away from behind it: the hole closes, and the tree is drawn plain again once it has faded back
		;(unit.pos as { x: number }).x = 40
		seeThrough.frame(0.1)
		seeThrough.frame(10)
		expect(seeThrough.holes[1]).toBe(0)
		expect(holed.get('tree:11')).toBe(false)
	})
})
