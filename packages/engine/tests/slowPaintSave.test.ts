/**
 * A slowing layer of cells painted in play (`World.setCells`) is weighed by the ways as a world made of the ground as
 * it is now weighs it: the navmesh of every navigation (each unit size's, the water's, each side's) is the one a world
 * loaded from a save made afterwards cuts whole, polygon for polygon and area for area, so the two play out the same.
 * Painted back, painted again over tiles made before, with what is in the way put down before and after, and after the
 * ground was reshaped, whose patch's cells the patches of hiding follow too
 */
import { describe, expect, it, vi } from 'vitest'
import {
	concealmentPack,
	patchAt,
	createWorld,
	decodeSave,
	encodeSave,
	type GamePack,
	loadWorld,
	type Rules,
	saveWorld,
	Terrain,
	terrainPatch,
	type UnitTypeDef,
	type World,
	WATER_DEEP
} from '#engine/index'
import { RecastNavigation } from '#engine/navigation/recast'
import { checkDeterminism, order } from '@v12-engine/engine/testing'

const SIZE = 96
const knight = { id: 'knight', name: 'Knight', kind: 'unit' as const, radius: 0.5, stats: { health: 400, moveSpeed: 4 }, sight: 12 }
const giant = { id: 'giant', name: 'Giant', kind: 'unit' as const, radius: 1.2, stats: { health: 900, moveSpeed: 3 }, sight: 12 }
const boat = {
	id: 'boat',
	name: 'Boat',
	kind: 'unit' as const,
	naval: true,
	radius: 0.8,
	stats: { health: 300, moveSpeed: 3 },
	sight: 12
} as UnitTypeDef
const hall = { id: 'hall', name: 'Hall', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 4 } as UnitTypeDef
const players = [
	{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] as [number, number, number] },
	{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1] as [number, number, number] }
]
/** Where the swamp is painted in play: a field in the way, a strip beside it, and cells over a tile's edge */
const FIELD = { kind: 'rect' as const, x: 30, z: 30, width: 14, depth: 10 }
const STRIP = { kind: 'rect' as const, x: 47.5, z: 20, width: 1, depth: 22 }

function rules(options: { seen?: boolean; packs?: GamePack[] } = {}): Rules {
	return {
		id: 'swampy',
		name: 'Swampy',
		units: [knight, giant, boat, hall],
		tiles: [
			{ id: 'grass', name: 'Grass' },
			{ id: 'mud', name: 'Mud', speed: 0.6 }
		],
		cellLayers: [{ id: 'swamp', name: 'Swamp', speed: 0.3 }],
		...(options.seen && { paths: 'seen' as const }),
		packs: [concealmentPack({ layer: 'swamp' }), ...(options.packs ?? [])]
	}
}

/** Rolling ground with a pond of deep water to the south and a band of mud across it: a map of 8 by 8 tiles */
function ground(): Terrain {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = Math.sin(x / 9) * 0.8 + Math.cos(z / 13) * 0.6
	const terrain = new Terrain(SIZE, SIZE, heights)
	for (let z = 0; z < SIZE; z++) {
		for (let x = 0; x < SIZE; x++) {
			if ((x - 48) ** 2 + (z - 78) ** 2 < 64) {
				terrain.water[z * SIZE + x] = WATER_DEEP
				for (const [dx, dz] of [
					[0, 0],
					[1, 0],
					[0, 1],
					[1, 1]
				])
					terrain.waterHeights[(z + dz) * (SIZE + 1) + x + dx] = 1.5
			}
			if (z >= 60 && z < 64) terrain.tiles[z * SIZE + x] = 2
		}
	}
	return terrain
}

/** Every Recast navigation of a world, in the order they are found: the ground's sizes, the water's, each side's */
function recastNavigations(world: World): object[] {
	const found: object[] = []
	const seen = new Set<unknown>()
	const look = (value: unknown, depth: number) => {
		if (!value || typeof value !== 'object' || seen.has(value) || depth > 5) return
		seen.add(value)
		if (value.constructor?.name === 'RecastNavigation') {
			found.push(value)
			return
		}
		for (const each of value instanceof Map ? [...value.values()] : Object.values(value)) look(each, depth + 1)
	}
	look(world.nav, 0)
	look(world.sidePaths, 0)
	return found
}

interface Tile {
	header(): { x(): number; y(): number; layer(): number; polyCount(): number } | null
	polys(index: number): { verts(index: number): number; vertCount(): number; areaAndType(): number }
	verts(index: number): number
}

/**
 * Each navigation's polygons: its tile, its corners rounded and its area (the speed it is weighed at), in an order of
 * their own, so the same navmesh is the same list. A few ticks first (`ticks`): Detour makes one tile an update of
 * those an obstacle put down touches
 */
function navmeshes(world: World, ticks = 4): string[][] {
	for (let i = 0; i < ticks; i++) world.step()
	return recastNavigations(world).map((navigation) => {
		const nav = navigation as { drain(): void; navMesh: { getMaxTiles(): number; getTile(i: number): Tile } }
		nav.drain()
		const out: string[] = []
		for (let t = 0; t < nav.navMesh.getMaxTiles(); t++) {
			const tile = nav.navMesh.getTile(t)
			const header = tile.header()
			if (!header) continue
			for (let p = 0; p < header.polyCount(); p++) {
				const poly = tile.polys(p)
				const corners: string[] = []
				for (let k = 0; k < poly.vertCount(); k++) {
					const v = poly.verts(k) * 3
					corners.push([tile.verts(v), tile.verts(v + 1), tile.verts(v + 2)].map((n) => n.toFixed(2)).join(','))
				}
				out.push(`${header.x()},${header.y()},${header.layer()} ${corners.sort().join(' ')} area ${poly.areaAndType() & 0x3f}`)
			}
		}
		return out.sort()
	})
}

/** The differences between two lists of navmeshes: what is in one and not the other, of each, a few of each */
function differences(a: string[][], b: string[][]) {
	return a.map((mine, i) => {
		const theirs = new Set(b[i])
		const ours = new Set(mine)
		return { only: mine.filter((each) => !theirs.has(each)).length, missing: b[i].filter((each) => !ours.has(each)).length }
	})
}

/** Which cells of the swamp hide, and which of them hide together (the first cell of each one's patch), row by row */
function hiding(world: World): number[] {
	const first = new Map<number, number>()
	const out: number[] = []
	for (let z = 0; z < SIZE; z++) {
		for (let x = 0; x < SIZE; x++) {
			const patch = patchAt(world, 'swamp', x + 0.5, z + 0.5)
			if (patch && !first.has(patch)) first.set(patch, z * SIZE + x)
			out.push(patch ? first.get(patch)! : -1)
		}
	}
	return out
}

const make = (game: Rules) => createWorld({ terrain: ground(), rules: game, players, seed: 3 })
const loaded = (world: World, game: Rules) => loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })

/** Walkers sent through the field and round it, both sizes, both sides; a boat on the pond */
function walkers(world: World) {
	const sent = [
		world.spawn('knight', { at: { x: 10, z: 30 }, owner: 1 }),
		world.spawn('knight', { at: { x: 10, z: 34 }, owner: 1 }),
		world.spawn('giant', { at: { x: 12, z: 26 }, owner: 1 }),
		world.spawn('knight', { at: { x: 86, z: 30 }, owner: 2 }),
		world.spawn('giant', { at: { x: 86, z: 36 }, owner: 2 })
	]
	order(world, sent.slice(0, 3), { type: 'move', point: { x: 80, z: 32 } })
	order(world, sent.slice(3), { type: 'move', point: { x: 14, z: 30 } })
	const sail = world.spawn('boat', { at: { x: 44, z: 78 }, owner: 1 })
	order(world, [sail], { type: 'move', point: { x: 53, z: 76 } })
}

describe('a slowing layer painted in play', () => {
	for (const seen of [false, true]) {
		it(`is weighed as a world loaded from a save weighs it, on every navigation${seen ? ' (each side’s too)' : ''}`, async () => {
			const game = rules({ seen })
			const world = await make(game)
			world.spawn('hall', { at: { x: 30.5, z: 22.5 }, owner: 1 })
			walkers(world)
			for (let i = 0; i < 10; i++) world.step()
			world.setCells('swamp', FIELD, 1)
			world.setCells('swamp', STRIP, 1)
			// cells alone at the corners of tiles, on either side
			world.setCells('swamp', [47 * SIZE + 47, 48 * SIZE + 48, 36 * SIZE + 35, 59 * SIZE + 60], 1)
			for (let i = 0; i < 10; i++) world.step()
			const again = await loaded(world, game)
			const ours = navmeshes(world)
			const theirs = navmeshes(again)
			expect(ours.length).toBe(seen ? 5 : 3)
			expect(differences(ours, theirs)).toEqual(ours.map(() => ({ only: 0, missing: 0 })))
			expect(ours).toEqual(theirs)
			for (const each of [world, again]) each.dispose()
		})
	}

	it('painted back, painted again over tiles made before, with halls put down before and after and one taken down', async () => {
		const game = rules()
		const world = await make(game)
		world.spawn('hall', { at: { x: 30.5, z: 22.5 }, owner: 1 })
		walkers(world)
		world.setCells('swamp', FIELD, 1)
		for (let i = 0; i < 5; i++) world.step()
		const later = world.spawn('hall', { at: { x: 36.5, z: 33.5 }, owner: 1 })
		world.setCells('swamp', { kind: 'rect', x: 34, z: 30, width: 6, depth: 6 }, 0)
		world.setCells('swamp', STRIP, 1)
		for (let i = 0; i < 5; i++) world.step()
		const back = await loaded(world, game)
		expect(navmeshes(world)).toEqual(navmeshes(back))
		back.dispose()
		world.kill(later, undefined, false, 'removed')
		world.setCells('swamp', FIELD, 0)
		world.setCells('swamp', STRIP, 0)
		const plain = await loaded(world, game)
		expect(navmeshes(world)).toEqual(navmeshes(plain))
		for (const each of [world, plain]) each.dispose()
	})

	it('after the ground was reshaped, and reshaped where it was painted', async () => {
		const game = rules()
		const world = await make(game)
		walkers(world)
		world.setCells('swamp', FIELD, 1)
		world.step()
		// the field raised a little, and its swamp painted in the patch: no word of the swamp but the patch's
		const after = ground()
		after.heights.set(world.terrain.heights)
		after.tiles.set(world.terrain.tiles)
		for (const [id, values] of Object.entries(world.terrain.cells)) after.cellLayer(id).set(values)
		for (let z = 26; z < 36; z++) for (let x = 20; x < 30; x++) after.heights[z * (SIZE + 1) + x] += 0.4
		for (let z = 26; z < 36; z++) for (let x = 20; x < 26; x++) after.cellLayer('swamp')[z * SIZE + x] = 1
		world.reshapeGround(terrainPatch(after, { x: 20, z: 26, width: 10, depth: 10 }))
		world.step()
		// the patch's swamp hides as the field's does, joined to it
		expect(patchAt(world, 'swamp', 20.5, 30.5)).toBe(patchAt(world, 'swamp', 30.5, 30.5))
		expect(patchAt(world, 'swamp', 20.5, 30.5)).not.toBe(0)
		world.setCells('swamp', STRIP, 1)
		const again = await loaded(world, game)
		expect(navmeshes(world)).toEqual(navmeshes(again))
		expect(hiding(world)).toEqual(hiding(again))
		for (const each of [world, again]) each.dispose()
	})

	it('comes out the same from a save, painted in play as units walk through it', async () => {
		// the swamp spreading and drying as the game goes, some of it over where it was before
		const tide: GamePack = {
			id: 'tide',
			systems: [
				{
					name: 'tide',
					phase: 'commands',
					update(world) {
						if (world.tick === 15) world.setCells('swamp', FIELD, 1)
						if (world.tick === 45) world.setCells('swamp', STRIP, 1)
						if (world.tick === 75) world.setCells('swamp', { kind: 'rect', x: 34, z: 30, width: 6, depth: 6 }, 0)
						if (world.tick === 140) world.setCells('swamp', { kind: 'rect', x: 60, z: 34, width: 8, depth: 8 }, 1)
					}
				}
			]
		}
		const game = rules({ packs: [tide] })
		const report = await checkDeterminism(
			async () => {
				const world = await make(game)
				world.spawn('hall', { at: { x: 30.5, z: 22.5 }, owner: 1 })
				walkers(world)
				return world
			},
			{ ticks: 360, from: 100, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})

	it('several paints and a reshape of the same part in one tick are cut once, at its end, as a fresh world cuts them', async () => {
		// my-game's tide: the ground reshaped (the field raised), then its layer painted, and more paints, at the end of a tick
		const flood: GamePack = {
			id: 'flood',
			systems: [
				{
					name: 'flood',
					phase: 'cleanup',
					update(world) {
						if (world.tick !== 6) return
						world.reshapeGround(raised(world, FIELD))
						world.setCells('swamp', FIELD, 1)
						world.setCells('swamp', STRIP, 1)
						world.setCells('swamp', [47 * SIZE + 47, 48 * SIZE + 48, 36 * SIZE + 35, 59 * SIZE + 60], 1)
					}
				}
			]
		}
		const game = rules({ packs: [flood] })
		const world = await make(game)
		world.spawn('hall', { at: { x: 30.5, z: 22.5 }, owner: 1 })
		walkers(world)
		for (let i = 0; i < 6; i++) world.step()
		const before = world.nav.version
		const retile = vi.spyOn(RecastNavigation.prototype as never as { retile(...args: unknown[]): boolean }, 'retile')
		const whole = vi.spyOn(RecastNavigation.prototype as never as { cutWhole(): boolean }, 'cutWhole')
		world.step()
		const cut = [...retile.mock.contexts]
		const wholeCuts = whole.mock.calls.length
		retile.mockRestore()
		whole.mockRestore()
		// each of the two sizes' navigations cut its tiles once, none of them whole: one by one, each would have been cut four
		// times. The water's has nothing of its own in the field: it is not cut at all
		expect(cut.length).toBe(2)
		expect(new Set(cut).size).toBe(2)
		expect(wholeCuts).toBe(0)
		// the version up by one for each ask, as one by one
		expect(world.nav.version).toBe(before + 4)
		const again = await loaded(world, game)
		expect(navmeshes(world)).toEqual(navmeshes(again))
		for (const each of [world, again]) each.dispose()
	})

	it('is seen at once by what asks the navigation after the ground changed, in a tick and out of one', async () => {
		// deep water across the whole map, from a system before anyone moves: a way asked for right after ends at its shore
		const asked: { path?: { x: number; z: number }[] | null } = {}
		const sea: GamePack = {
			id: 'sea',
			systems: [
				{
					name: 'sea',
					phase: 'commands',
					update(world) {
						if (world.tick !== 3) return
						world.reshapeGround(flooded(world, { x: 0, z: 44, width: SIZE, depth: 3 }))
						asked.path = world.nav.findPath({ x: 10, z: 30 }, { x: 10, z: 54 })
					}
				}
			]
		}
		const game = rules({ packs: [sea] })
		const world = await make(game)
		expect(world.nav.findPath({ x: 10, z: 30 }, { x: 10, z: 54 })?.at(-1)?.z).toBeCloseTo(54, 1)
		for (let i = 0; i < 4; i++) world.step()
		expect(asked.path?.at(-1)?.z).toBeLessThan(44)
		// out of a tick: painted, and the ways changed as soon as they are asked
		const version = world.nav.version
		world.setCells('swamp', FIELD, 1)
		expect(world.nav.version).toBe(version + 1)
		world.dispose()
	})

	it('comes out the same from a save, reshaped and painted several times a tick', async () => {
		const tide: GamePack = {
			id: 'tide',
			systems: [
				{
					name: 'tide',
					phase: 'cleanup',
					update(world) {
						if (world.tick === 20 || world.tick === 110) {
							world.reshapeGround(raised(world, FIELD))
							world.setCells('swamp', FIELD, world.tick === 20 ? 1 : 0)
							world.setCells('swamp', STRIP, 1)
						}
						if (world.tick === 60) {
							world.setCells('swamp', { kind: 'rect', x: 34, z: 30, width: 6, depth: 6 }, 0)
							world.setCells('swamp', { kind: 'rect', x: 60, z: 34, width: 8, depth: 8 }, 1)
						}
					}
				}
			]
		}
		const game = rules({ packs: [tide] })
		const report = await checkDeterminism(
			async () => {
				const world = await make(game)
				world.spawn('hall', { at: { x: 30.5, z: 22.5 }, owner: 1 })
				walkers(world)
				return world
			},
			{ ticks: 200, from: 40, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})

/** The ground of a part as it is now, raised a little: a patch to reshape it with */
function raised(world: World, rect: { x: number; z: number; width: number; depth: number }) {
	const patch = terrainPatch(world.terrain, rect)
	for (let i = 0; i < patch.heights.length; i++) patch.heights[i] += 0.3
	return patch
}

/** The ground of a part as it is now, under deep water: a patch to reshape it with */
function flooded(world: World, rect: { x: number; z: number; width: number; depth: number }) {
	const patch = terrainPatch(world.terrain, rect)
	patch.water.fill(WATER_DEEP)
	for (let i = 0; i < patch.waterHeights.length; i++) patch.waterHeights[i] = Math.max(patch.heights[i] + 0.5, 1.5)
	return patch
}
