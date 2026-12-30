/**
 * Units seen among trees, in any number (`SeeThrough`, `cutout`): the holes put into the picture's tiles, what stands near
 * the camera left out, the pointer's own hole, and who is drawn as a shape for being hidden by what is not seen through
 */
import { describe, expect, it } from 'vitest'
import type { SeeThroughLook } from '#client/client/seeThrough'
import { SEE_HOLE_FLOATS, SEE_HOLE_SLOTS, SeeThrough, type SeeThroughHost } from '#client/lite/units/seeThrough'

const TILES = 4 + SEE_HOLE_SLOTS * 4

/** From the world to the picture for a camera straight above (32, 32), 40 up, that sees 40 cells across */
const ABOVE = [2, 0, 0, 0, 0, 0, 0, -1, 0, 2, 0, 0, -64, -64, 0, 40]

function wood(
	look: SeeThroughLook,
	units: { id: number; x: number; z: number }[],
	things: { id: number; x: number; z: number; tall: number; radius?: number; building?: boolean }[],
	more: Partial<SeeThroughHost> = {}
) {
	const entities = [
		...units.map((unit) => ({
			id: unit.id,
			owner: 1,
			own: {},
			isUnit: true,
			isBuilding: false,
			isResource: false,
			hidden: false,
			inSight: true,
			pos: { x: unit.x, z: unit.z }
		})),
		...things.map((thing) => ({
			id: thing.id,
			owner: 0,
			isUnit: false,
			isBuilding: !!thing.building,
			isResource: !thing.building,
			hidden: false,
			inSight: true,
			pos: { x: thing.x, z: thing.z }
		}))
	]
	const sizes = new Map(things.map((thing) => [thing.id, { radius: thing.radius ?? 1.5, top: thing.tall }]))
	const holed = new Map<number, boolean>()
	const holes = { data: new Float32Array(SEE_HOLE_FLOATS), write() {} }
	const through = new SeeThrough()
	through.look = { style: 'cutout', fade: 0.01, ...look }
	through.attach({
		eye: () => ({ x: 32, y: 40, z: 31 }),
		entities: () => entities as never,
		selected: () => new Set(),
		friend: () => true,
		place: (entity, out) => Object.assign(out, { x: entity.pos.x, y: 0, z: entity.pos.z, height: 2, radius: 0.5 }),
		inView: () => true,
		size: (entity) => sizes.get(entity.id),
		ground: () => 0,
		viewProjection: () => ABOVE,
		holes,
		show: (thing, _share, hole) => void holed.set(thing.id, !!hole),
		...more
	})
	return { through, holes, holed, words: () => new Uint32Array(holes.data.buffer, TILES * 4) }
}

describe('units seen among trees', () => {
	it('cuts round every unit of an army, each hole in the tiles of the picture it reaches into', () => {
		const units = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, x: 27 + (i % 10), z: 27 + Math.floor(i / 10) }))
		const { through, holes, words } = wood({ radius: 2 }, units, [{ id: 900, x: 32, z: 32, tall: 9, radius: 12 }])
		// (looked at by turns: a few frames, and all of them were)
		for (let frame = 0; frame < 12; frame++) through.frame(1 / 30)
		expect(holes.data[1]).toBe(100)
		const listed = new Set<number>()
		for (const word of words()) for (let i = 0; i < 4; i++) if ((word >>> (i * 8)) & 255) listed.add((word >>> (i * 8)) & 255)
		expect(Math.max(...listed)).toBeLessThanOrEqual(100)
		expect(listed.size).toBeGreaterThan(50)
		// the picture's corner has none
		expect([words()[0], words()[1]]).toEqual([0, 0])
	})

	it('leaves out what is tall and near the camera, behind it a unit or not, and not while a film has the camera', () => {
		let away: number | undefined = 40
		const things = [
			{ id: 900, x: 32, z: 32, tall: 30 },
			{ id: 901, x: 36, z: 34, tall: 6 }
		]
		const { through, holes, holed } = wood({ near: 0.5 }, [], things, { away: () => away })
		through.frame(1 / 30)
		through.frame(1 / 30)
		expect([holed.get(900), holed.get(901) ?? false]).toEqual([true, false])
		expect(holes.data[3]).toBe(20)
		away = undefined
		for (let frame = 0; frame < 10; frame++) through.frame(1 / 30)
		expect(holed.get(900)).toBe(false)
		expect(holes.data[3]).toBe(0)
	})

	it('cuts a hole of its own round the pointer', () => {
		const { through, holes, holed } = wood({ pointer: 1.2 }, [], [{ id: 900, x: 40, z: 40, tall: 6 }], { pointer: () => ({ x: 40, z: 40 }) })
		through.frame(1 / 30)
		through.frame(1 / 30)
		expect(holed.get(900)).toBe(true)
		expect([holes.data[1], holes.data[4], holes.data[6]]).toEqual([1, 40, 40])
		expect(holes.data[7]).toBeCloseTo(1.2, 5)
	})

	it('has whoever a building hides drawn as a shape, who stands beside them kept from being painted over, and nobody else', () => {
		const units = [
			{ id: 1, x: 32, z: 40 },
			{ id: 2, x: 34, z: 41 },
			{ id: 3, x: 50, z: 50 }
		]
		const { through, holed } = wood({ silhouettes: 0.6 }, units, [{ id: 900, x: 32, z: 39, tall: 8, radius: 1, building: true }])
		through.frame(1 / 30)
		expect([[...through.shaped], [...through.beside]]).toEqual([[1], [2]])
		// (a building is not seen through unless asked)
		expect(holed.get(900) ?? false).toBe(false)
		expect(through.through(900)).toBe(false)
	})

	it('has no shape drawn of a unit behind what is no bigger than itself: reeds, a fence', () => {
		const { through } = wood({ silhouettes: 0.6 }, [{ id: 1, x: 32, z: 40 }], [{ id: 900, x: 32, z: 39.4, tall: 2, radius: 0.6 }])
		through.frame(1 / 30)
		expect([through.shaped.size, through.beside.size]).toEqual([0, 0])
		expect(through.through(900)).toBe(true)
	})
})
