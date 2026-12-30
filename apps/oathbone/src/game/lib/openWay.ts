/**
 * The way on, laid open in the fog of war: the player sees where the road goes before they are on it, and nothing beside it. At the start of
 * a mission its first stretch, and at each new goal the stretch that leads there.
 *
 *     openWay(world, 'northRoad')                            // a path of the map, all of it
 *     openWay(world, 'northRoad', 6, { from: 'camp', long: 40 }) // forty cells of it, from the end nearer to the camp
 *     openWay(world, [camp, bend, bridge], 4)                // points of one's own
 *
 * It is known from that moment, dim, as all that was seen: what stands on it or walks there is not shown. `seconds`: in full sight for so long
 */
import { exactMath, type Terrain, type Vec2, type World } from '@v12-engine/engine'
import { PLAYER } from '../../ids'
import { type Place, placeOf } from './units'

export interface OpenWay {
	/** The place it starts by: of the way's points the one nearest to it, going on to the farther end. The first point when left out */
	from?: Place
	/** How far along it is opened, in cells: to its end when left out */
	long?: number
	/** How long it is in full sight, in seconds: just long enough to be known when left out */
	seconds?: number
}

/** Cells from one opened round to the next: closer than a round is wide, for its edges to be straight */
const STEP = 1.5
/** Long enough for the fog to be worked out once */
const A_LOOK = 0.2

/** How far behind a bank the game's camera sees nothing, for each cell it is high: it looks down at 35 degrees, from the map's lower edge */
const HIDDEN = 1.43
/** At most so far, in cells: past that it is another place, not the way's own foot */
const BEHIND = 5

/**
 * How far past a way's upper edge its bank hides the land from the player. On a raised road the dark's soft edge would lie all in there, and
 * the road end in a hard line against the black: it is opened so much farther, for the light to fall off where it is seen
 */
export function behindBank(terrain: Terrain, { x, z }: Vec2, radius: number): number {
	const top = terrain.heightAt(x, z)
	let behind = 0
	for (let past = 1; past <= BEHIND; past++) {
		// (up the screen is up the map: towards larger z)
		const at = z + radius + past
		if (at >= terrain.depth) break
		if ((top - terrain.heightAt(x, at)) * HIDDEN >= past) behind = past
	}
	return behind
}

/** The points a way is opened at, every few cells along it */
export function wayStops(points: readonly Vec2[], { from, long = Infinity }: { from?: Vec2; long?: number } = {}): Vec2[] {
	const away = ({ x, z }: Vec2, to: Vec2) => exactMath.hypot(x - to.x, z - to.z)
	let way = [...points]
	if (from) {
		const nearest = way.reduce((best, point, i) => (away(point, from) < away(way[best], from) ? i : best), 0)
		// (on to the end that is farther along the way)
		const length = (part: Vec2[]) => part.slice(1).reduce((sum, point, i) => sum + away(point, part[i]), 0)
		const [back, on] = [way.slice(0, nearest + 1).reverse(), way.slice(nearest)]
		way = length(back) > length(on) ? back : on
	}
	if (!way.length) return []
	const stops = [way[0]]
	let gone = 0
	let next = STEP
	for (let i = 1; i < way.length; i++) {
		const [a, b] = [way[i - 1], way[i]]
		const step = away(a, b)
		for (; next <= gone + step && next <= long; next += STEP) {
			const share = (next - gone) / step
			stops.push({ x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share })
		}
		gone += step
		if (gone > long) return stops
	}
	stops.push(way[way.length - 1])
	return stops
}

/** Opens a way for the player: a path of the map by its name, or points; `width` cells wide */
export function openWay(world: World, way: string | readonly Vec2[], width = 10, { from, long, seconds = A_LOOK }: OpenWay = {}): void {
	const { team } = world.player(PLAYER)
	const points = typeof way === 'string' ? world.map.path(way).points : way
	for (const stop of wayStops(points, { from: from === undefined ? undefined : placeOf(world, from), long })) {
		world.reveal(team, stop, width / 2, seconds, { quiet: true })
		const behind = behindBank(world.terrain, stop, width / 2)
		if (behind) world.reveal(team, { x: stop.x, z: stop.z + behind }, width / 2, seconds, { quiet: true })
	}
}
