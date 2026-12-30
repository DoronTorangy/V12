/** A player who goes unseen: finds ways round every light that shows who is faded, waits where one is in the way, and puts out a lamp only where there is no other way */
import { type Entity, isGateOpen, type Vec2, type World } from '@v12-engine/engine'
import { WALKED } from '../../scripts/maps/lib/land'
import { away, COVER, inSight, type Watch, watching } from '../../src/game/lib/index'

const BLOCKED = 2
const DEEP = 2

/** What a cell in the light weighs against one in the dark: a long way round is worth it */
const LIT = 60

export interface Sneak {
	/** The way to a place with as little light on it as can be, cell by cell: none where there is none */
	way(from: Vec2, to: Vec2): Vec2[] | undefined
	/** Whose light, that shows who is faded, lies on a place */
	lightOn(at: Vec2): Entity | undefined
	/** Whether anybody would see one who stands there now */
	seen(at: Vec2): boolean
}

export function sneaking(world: World): Sneak {
	const { terrain } = world
	const { width, depth } = terrain
	const rises = (x: number, z: number) =>
		Math.hypot(terrain.heightAt(x + 0.7, z) - terrain.heightAt(x - 0.7, z), terrain.heightAt(x, z + 0.7) - terrain.heightAt(x, z - 0.7)) / 1.4
	const open = Array.from({ length: width * depth }, (_, cell) => {
		const [x, z] = [(cell % width) + 0.5, Math.floor(cell / width) + 0.5]
		return terrain.waterAt(x, z) !== DEEP && terrain.blocked[cell] !== BLOCKED && rises(x, z) <= WALKED
	})
	const besideTrunks = new Map<number, number>()
	for (let cell = 0; cell < open.length; cell++) {
		if (!terrain.cells[COVER]?.[cell]) continue
		open[cell] = false
		for (const next of [cell - 1, cell + 1, cell - width, cell + width]) besideTrunks.set(next, 5)
	}
	const watchers = (): { one: Entity; watch: Watch }[] =>
		[...world.index.with(watching)].filter(({ alive }) => alive).map((one) => ({ one, watch: one.get(watching)! }))
	/** Room for friends who walk beside; one who carries her light may come nearer meanwhile */
	const room = (one: Entity) => (one.isUnit ? 3 : 1.6)

	const lit = new Map<number, number[]>()
	const lights = () => watchers().filter(({ watch }) => watch.shows)
	const lies = ({ one, watch }: { one: Entity; watch: Watch }, at: Vec2) => {
		const far = watch.sight.range + room(one)
		return away(at, one.pos) < far && inSight(world, one, { range: far }, at)
	}

	return {
		way(from, to) {
			const cost = new Map(besideTrunks)
			const cells = (middle: Vec2, halfWidth: number, halfDepth: number, each: (cell: number, at: Vec2) => void) => {
				for (let z = Math.floor(middle.z - halfDepth); z <= middle.z + halfDepth; z++)
					for (let x = Math.floor(middle.x - halfWidth); x <= middle.x + halfWidth; x++) each(z * width + x, { x: x + 0.5, z: z + 0.5 })
			}
			for (const light of lights()) {
				const far = light.watch.sight.range + room(light.one)
				// (a lamp stands where it stands: its light is looked up once)
				let known = lit.get(light.one.id)
				if (!known) {
					known = []
					cells(light.one.pos, far, far, (cell, at) => lies(light, at) && known!.push(cell))
					if (!light.one.isUnit) lit.set(light.one.id, known)
				}
				for (const cell of known) cost.set(cell, LIT)
			}
			for (const one of world.query({ kinds: ['building'] })) {
				// (beside a web nobody gets by either)
				const beside = one.def.id === 'webwall' ? 1.5 : 0
				cells(one.pos, one.halfWidth + beside, one.halfDepth + beside, (cell) => cost.set(cell, Infinity))
			}
			for (const { name, gate, radius = 0, ...where } of world.map.doodads)
				if (gate && !isGateOpen(world, name!)) cells(where, radius, radius, (cell) => cost.set(cell, Infinity))
			const cellOf = ({ x, z }: Vec2) => Math.floor(z) * width + Math.floor(x)
			const [start, end] = [cellOf(from), cellOf(to)]
			const best = new Map([[start, 0]])
			const came = new Map<number, number>()
			const reached: number[][] = [[start]]
			for (let far = 0; far < reached.length; far++)
				for (const cell of reached[far] ?? []) {
					if (best.get(cell) !== far) continue
					for (const next of [cell - 1, cell + 1, cell - width, cell + width]) {
						const there = far + (cost.get(next) ?? 1)
						if (!open[next] || !(there < (best.get(next) ?? Infinity))) continue
						best.set(next, there)
						came.set(next, cell)
						;(reached[there] ??= []).push(next)
					}
				}
			if (!came.has(end)) return undefined
			const way: Vec2[] = []
			for (let cell = end; cell !== start; cell = came.get(cell)!) way.unshift({ x: (cell % width) + 0.5, z: Math.floor(cell / width) + 0.5 })
			return way
		},
		lightOn: (at) => lights().find((light) => lies(light, at))?.one,
		seen: (at) => watchers().some(({ one, watch }) => inSight(world, one, watch.sight, at))
	}
}
