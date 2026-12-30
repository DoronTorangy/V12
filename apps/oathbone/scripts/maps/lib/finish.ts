/**
 * A map's last step: whether it can be played (each start reaches every other, each named place can be stood on, each effect is known), and how
 * its scenery is drawn by distance. Throws with what is wrong and where
 */
import { type GameMap, type MapDetailLevel, mapTerrain, type Vec2 } from '@v12-engine/engine'
import { effects } from 'folk/view'
import { landEffects } from '../../../src/look/effects'
import { coverCells } from './cover'
import { played } from './map'
import { heightAt, slopeAt, WALKED } from './land'

/** Which cells are walked on */
function walkable(map: GameMap): Uint8Array {
	const terrain = mapTerrain(map)
	const cells = new Uint8Array(map.width * map.depth)
	for (let cell = 0; cell < cells.length; cell++) {
		const [x, z] = [(cell % map.width) + 0.5, Math.floor(cell / map.width) + 0.5]
		// the engine's 2 is water too deep to wade, and what blocks the way
		cells[cell] = played(map, x, z) && map.water[cell] !== 2 && terrain.blocked[cell] !== 2 && slopeAt(map, x, z) <= WALKED ? 1 : 0
	}
	return cells
}

/** The cells reached on foot from a place */
function reached(map: GameMap, open: Uint8Array, from: Vec2): Uint8Array {
	const seen = new Uint8Array(open.length)
	const start = nearestOpen(map, open, from, 4)
	if (start < 0) return seen
	const queue = [start]
	seen[start] = 1
	for (let i = 0; i < queue.length; i++) {
		const cell = queue[i]
		const x = cell % map.width
		for (const next of [x ? cell - 1 : -1, x + 1 < map.width ? cell + 1 : -1, cell - map.width, cell + map.width]) {
			if (next < 0 || next >= open.length || seen[next] || !open[next]) continue
			const step = Math.abs(map.levels[next] - map.levels[cell])
			if (step && !map.ramps[next] && !map.ramps[cell]) continue
			seen[next] = 1
			queue.push(next)
		}
	}
	return seen
}

function nearestOpen(map: GameMap, open: Uint8Array, at: Vec2, within: number): number {
	let [best, far] = [-1, Infinity]
	for (let dz = -within; dz <= within; dz++)
		for (let dx = -within; dx <= within; dx++) {
			const [x, z] = [Math.floor(at.x) + dx, Math.floor(at.z) + dz]
			if (x < 0 || z < 0 || x >= map.width || z >= map.depth || !open[z * map.width + x]) continue
			if (Math.hypot(dx, dz) < far) [best, far] = [z * map.width + x, Math.hypot(dx, dz)]
		}
	return best
}

export interface Checks {
	/** Names of points, regions, cameras or paths the mission reads: each has to be there */
	names?: readonly string[]
	/** Points that need not be reached on foot: a ledge for a camera, a ship at sea */
	apart?: readonly string[]
}

/** Checks a map and gives it back, its scenery's detail set */
export function finish(map: GameMap, checks: Checks = {}): GameMap {
	const wrong: string[] = []
	const open = walkable(map)
	const starts = map.players.flatMap((seat) => (seat.start ? [{ name: `the start of ${seat.name}`, ...seat.start }] : []))
	if (starts.length) {
		const seen = reached(map, open, starts[0])
		const apart = new Set(checks.apart)
		for (const place of [...starts, ...map.points.filter((each) => !apart.has(each.name))]) {
			const cell = nearestOpen(map, seen, place, 3)
			if (cell < 0)
				wrong.push(
					`${place.name} (${place.x.toFixed(0)}, ${place.z.toFixed(0)}; height ${heightAt(map, place.x, place.z).toFixed(1)}) is not reached from ${starts[0].name}`
				)
		}
	}
	const named = new Set([...map.points, ...map.regions, ...map.paths, ...map.cameras, ...map.objects].map((each) => each.name))
	for (const name of checks.names ?? []) if (!named.has(name)) wrong.push(`nothing is named ${name}`)
	for (const { fx, x, z } of map.environment!.fx ?? [])
		if (!(fx in landEffects || fx in effects)) wrong.push(`no effect is called ${fx} (${x.toFixed(0)}, ${z.toFixed(0)})`)
	if (wrong.length) throw new Error(`${map.name}:\n\t${wrong.join('\n\t')}`)
	map.environment!.detail = { ...map.environment!.detail, models: { ...detailOf(map), ...map.environment!.detail?.models } }
	coverCells(map)
	return map
}

/** Near a whole model, further its lighter copies (`*.lod1.glb`, `*.lod2.glb`), a tree far off a picture of itself, a flower nothing */
function detailOf(map: GameMap): Record<string, MapDetailLevel[]> {
	const load = 'eager' as const
	const tall: MapDetailLevel[] = [{}, { ratio: 0.4, from: 45, load }, { ratio: 0.15, from: 85, load }, { draw: 'impostor', from: 150, load }]
	const middling: MapDetailLevel[] = [{}, { ratio: 0.4, from: 35, load }, { ratio: 0.15, from: 70, load }, { draw: 'none', from: 190 }]
	const tiny: MapDetailLevel[] = [{}, { draw: 'none', from: 80 }]
	const levels = (model: string) =>
		/tree|oak|pine|fir_/.test(model) ? tall : /grass|flower|fern|pebble|mushrooms|branch|plant_|clover|petal/.test(model) ? tiny : middling
	const models = new Set(map.doodads.map((each) => each.model).filter((model) => /^(wilds|forest|moth)\//.test(model)))
	return Object.fromEntries([...models].map((model) => [model, levels(model)]))
}
