/**
 * The ground's speeds as the game says them, and as a game playing changes them (`debug.cellStyles`): a layer's
 * `speed` multiplied as it is written (a double, not rounded to a float), and a style given a speed or made a thicket
 * while the game plays weighs the ways where it is painted, then and as it is painted later, as a world made with that
 * style from the first does
 */
import { describe, expect, it } from 'vitest'
import { type CellLayerDef, createWorld, groundSpeedOfCell, LocalSession, type Rules, Terrain, type World } from '#engine/index'
import { cellStylesCommand } from '#engine/debugging'

const SIZE = 64
const knight = { id: 'knight', name: 'Knight', kind: 'unit' as const, radius: 0.5, stats: { health: 400, moveSpeed: 4 }, sight: 12 }
const giant = { id: 'giant', name: 'Giant', kind: 'unit' as const, radius: 1.2, stats: { health: 900, moveSpeed: 3 }, sight: 12 }
const players = [{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] as [number, number, number] }]

/** Grass of one style, which neither slows nor stops at first; and a swamp that slows, so that the ways weigh the ground */
const grass = (style: { speed?: number; walkable?: boolean } = {}): CellLayerDef => ({
	id: 'grass',
	name: 'Grass',
	values: [{ value: 1, name: 'Tall grass', foliage: { conceals: true, ...style } }]
})
const rules = (style: { speed?: number; walkable?: boolean } = {}, swamp = 0.5): Rules => ({
	id: 'styles',
	name: 'Styles',
	units: [knight, giant],
	tiles: [{ id: 'grass', name: 'Grass' }],
	cellLayers: [{ id: 'swamp', name: 'Swamp', speed: swamp }, grass(style)]
})

const rect = (x: number, z: number, width: number, depth: number) => {
	const out: number[] = []
	for (let cz = z; cz < z + depth; cz++) for (let cx = x; cx < x + width; cx++) out.push(cz * SIZE + cx)
	return out
}

/** Rolling ground, a little swamp in a corner */
function ground(): Terrain {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = Math.sin(x / 7) * 0.5 + Math.cos(z / 11) * 0.4
	const terrain = new Terrain(SIZE, SIZE, heights)
	for (const cell of rect(2, 2, 4, 4)) terrain.cellLayer('swamp')[cell] = 1
	return terrain
}

interface Tile {
	header(): { x(): number; y(): number; layer(): number; polyCount(): number } | null
	polys(index: number): { verts(index: number): number; vertCount(): number; areaAndType(): number }
	verts(index: number): number
}

/** The ground navigations of the two unit sizes */
function sizes(world: World): { drain(): void; navMesh: { getMaxTiles(): number; getTile(i: number): Tile } }[] {
	const ground = (world.nav as unknown as { ground: { sizes: { navigation: unknown }[] } }).ground
	return ground.sizes.map((size) => size.navigation as ReturnType<typeof sizes>[number])
}

/** Each unit size's navigation's polygons: its tile, its corners rounded and its area, in an order of their own */
function polygons(world: World): string[][] {
	for (let i = 0; i < 4; i++) world.step()
	return sizes(world).map((nav) => {
		nav.drain()
		return polygonsOf(nav)
	})
}

function polygonsOf(nav: ReturnType<typeof sizes>[number]): string[] {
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
}

/** A world made now of the ground as `world` has it, with the grass's style `style` from the first */
async function fresh(world: World, style: { speed?: number; walkable?: boolean }): Promise<World> {
	const terrain = ground()
	for (const [id, values] of Object.entries(world.terrain.cells)) terrain.cellLayer(id).set(values)
	return createWorld({ terrain, rules: rules(style), players })
}

describe('the ground’s speeds', () => {
	it('multiply by a layer’s speed as it is written, not rounded to a float', async () => {
		const world = await createWorld({ terrain: ground(), rules: rules({}, 0.7), players })
		expect(groundSpeedOfCell(world, 3.5, 3.5)).toBe(0.7)
		world.dispose()
	})

	for (const style of [{ speed: 0.4 }, { walkable: false }]) {
		const said = style.walkable === false ? 'made a thicket' : 'given a speed'
		it(`weigh a style ${said} while the game plays where it is painted, and where it is painted after`, async () => {
			const world = await createWorld({ terrain: ground(), rules: rules(), players })
			world.setCells('grass', rect(20, 20, 8, 6), 1)
			world.step()
			const session = new LocalSession(world, 1, { debug: true })
			session.send(cellStylesCommand.make({ layer: 'grass', values: grass(style).values! }))
			world.step()
			const before = await fresh(world, style)
			expect(polygons(world)).toEqual(polygons(before))
			before.dispose()
			// painted in play after: a layer that slowed nowhere as the world was made
			world.setCells('grass', rect(40, 30, 6, 9), 1)
			const after = await fresh(world, style)
			expect(polygons(world)).toEqual(polygons(after))
			after.dispose()
			world.dispose()
		})
	}

	it('weigh a thicket painted in play beside a tile’s edge on the tiles across it too', async () => {
		const thicket = { walkable: false }
		const world = await createWorld({ terrain: ground(), rules: rules(thicket), players })
		world.step()
		// cells of the tile west of a line, and of the tile north of one, at its edge: what the ways keep from them reaches over
		world.setCells('grass', [...rect(23, 30, 1, 3), ...rect(30, 35, 3, 1), 47 * SIZE + 47], 1)
		const after = await fresh(world, thicket)
		expect(polygons(world)).toEqual(polygons(after))
		after.dispose()
		world.dispose()
	})
})
