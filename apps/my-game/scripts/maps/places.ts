/**
 * Places Book II's maps share (`book-two.md` §4): a kraal of the Varrek's, the Reach's settlement as it has grown by a
 * year, its fields as Grain to gather, the great dyke. Each puts what it puts with `lib.ts`'s helpers and returns where
 * it put what a script names after
 */
import type { GameMap, PlayerId, Vec2 } from '@v12-engine/engine'
import { UNIT } from '../../src/ids'
import { circle, noise, paint, paintWhere, place, rect, water } from './lib'

/** A kraal: a ring of turf wall with a gate toward `gate` (radians, 0 east), the fire in the middle, the chief's hut, huts round it */
export function kraal(
	map: GameMap,
	at: Vec2,
	options: {
		radius?: number
		owner?: PlayerId
		gate?: number
		huts?: number
		beacon?: boolean
		fire?: string
		names?: { gate?: string; beacon?: string }
	} = {}
): { gate: Vec2; beacon?: Vec2 } {
	const radius = options.radius ?? 9
	const owner = options.owner ?? 0
	const gateTurn = options.gate ?? Math.PI
	paint(map, circle(at.x, at.z, radius + 1), 'hillTurf')
	const gate = { x: Math.floor(at.x + Math.cos(gateTurn) * radius) + 0.5, z: Math.floor(at.z + Math.sin(gateTurn) * radius) + 0.5 }
	const ring = Math.round(radius * 7)
	const taken = new Set<string>()
	for (let i = 0; i < ring; i++) {
		const turn = (i / ring) * Math.PI * 2
		const x = Math.floor(at.x + Math.cos(turn) * radius) + 0.5
		const z = Math.floor(at.z + Math.sin(turn) * radius) + 0.5
		if (Math.hypot(x - gate.x, z - gate.z) < 2 || taken.has(`${x},${z}`)) continue
		taken.add(`${x},${z}`)
		place(map, UNIT.kraalWall, owner, { x, z })
	}
	place(map, UNIT.kraalGate, owner, gate, { facing: gateTurn + Math.PI / 2, ...(options.names?.gate && { name: options.names.gate }) })
	place(map, UNIT.kraalFire, owner, { x: at.x + 0.5, z: at.z + 0.5 }, options.fire ? { name: options.fire } : {})
	place(map, UNIT.chiefHut, owner, { x: at.x + radius * 0.45, z: at.z + radius * 0.45 })
	const huts = options.huts ?? 6
	for (let i = 0; i < huts; i++) {
		const turn = gateTurn + Math.PI * 0.35 + (i / huts) * Math.PI * 1.3
		place(map, UNIT.hut, owner, { x: at.x + Math.cos(turn) * radius * 0.65, z: at.z + Math.sin(turn) * radius * 0.65 })
	}
	let beacon: Vec2 | undefined
	if (options.beacon) {
		beacon = { x: at.x - Math.cos(gateTurn) * (radius + 3), z: at.z - Math.sin(gateTurn) * (radius + 3) }
		place(map, UNIT.beacon, owner, beacon, options.names?.beacon ? { name: options.names.beacon } : {})
	}
	return { gate, beacon }
}

/** A camp on the open ground: tents round a fire, the clan's */
export function camp(map: GameMap, at: Vec2, owner: PlayerId, tents = 6, fire?: string): void {
	place(map, UNIT.kraalFire, owner, at, fire ? { name: fire } : {})
	for (let i = 0; i < tents; i++) {
		const turn = (i / tents) * Math.PI * 2 + 0.3
		place(map, UNIT.hut, owner, { x: at.x + Math.cos(turn) * 6, z: at.z + Math.sin(turn) * 6 })
	}
}

/** The Reach's buildings of a year round its Hearth: what each later year adds, named where the missions read them */
export function reach(
	map: GameMap,
	hearth: Vec2,
	options: { owner: PlayerId; houses?: number; year: number; seed?: number }
): Record<'hearth' | 'hall' | 'granary', Vec2> & Partial<Record<'mill' | 'bellTower' | 'school' | 'hospital', Vec2>> {
	const { owner, year } = options
	const at = (dx: number, dz: number) => ({ x: hearth.x + dx, z: hearth.z + dz })
	paint(map, circle(hearth.x, hearth.z, 13), 'meadow')
	paint(map, circle(hearth.x, hearth.z, 3), 'cobble')
	place(map, UNIT.hearth, owner, hearth, { name: 'hearth' })
	const hall = at(8.5, 2)
	place(map, UNIT.hall, owner, hall, { name: 'hall' })
	const granary = at(-8, -4)
	place(map, UNIT.granary, owner, granary, { name: 'granary' })
	const houses = options.houses ?? 10
	for (let i = 0; i < houses; i++) {
		const turn = (i / houses) * Math.PI * 2 + 0.4
		const far = 11 + (i % 3) * 2.5
		place(map, UNIT.house, owner, at(Math.cos(turn) * far, Math.sin(turn) * far))
	}
	const out: ReturnType<typeof reach> = { hearth, hall, granary }
	if (year >= 6) {
		out.bellTower = at(4.5, 8.5)
		place(map, UNIT.bellTower, owner, out.bellTower, { name: 'bellTower' })
	}
	if (year >= 7) {
		out.school = at(-6, 9)
		place(map, UNIT.school, owner, out.school, { name: 'school' })
		out.hospital = at(14, -6)
		place(map, UNIT.hospital, owner, out.hospital, { name: 'hospital' })
	}
	return out
}

/** The Reach's fields: the ground painted, and Grain to gather on `count` two-by-two fields nearest the hummock */
export function fields(
	map: GameMap,
	area: { x0: number; z0: number; x1: number; z1: number },
	count: number,
	owner: PlayerId,
	near: Vec2,
	keep: (x: number, z: number) => boolean = () => false
): Vec2[] {
	const rough = noise(41, 6)
	paint(map, rect(area.x0, area.z0, area.x1, area.z1), 'field')
	paintWhere(map, rect(area.x0, area.z0, area.x1, area.z1), 'stubble', (x, z) => rough(x, z) > 0.72 && !keep(x, z))
	const spots: Vec2[] = []
	for (let z = area.z0 + 1; z + 2 <= area.z1; z += 3)
		for (let x = area.x0 + 1; x + 2 <= area.x1; x += 3) if (!keep(x, z) && !keep(x + 2, z + 2)) spots.push({ x: x + 1, z: z + 1 })
	spots.sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z) || a.x - b.x || a.z - b.z)
	const placed = spots.slice(0, count)
	for (const spot of placed) {
		paint(map, rect(spot.x - 1, spot.z - 1, spot.x + 1, spot.z + 1), 'field')
		place(map, UNIT.field, owner, spot)
	}
	return placed
}

/** The great dyke along a row, from `x0` to `x1`: its pieces, the ground under them dry stone */
export function greatDyke(map: GameMap, row: number, x0: number, x1: number, owner: PlayerId): void {
	paint(map, rect(x0, row - 1, x1, row + 2), 'dykeStone')
	water(map, rect(x0, row, x1, row + 1), 0)
	for (let x = x0; x < x1; x++) place(map, UNIT.dyke, owner, { x: x + 0.5, z: row + 0.5 })
}
