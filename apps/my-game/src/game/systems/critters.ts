import { defineComponent, type GamePack, MAP_NEUTRAL, type Vec2, type World } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * The critters' wandering (`units/critters.ts`, `book-two.md` §4 "Detail"): every two seconds each gull, crow and hare
 * may set off for a place near where it was first seen, a bird farther than a hare, never out of the play area. Its
 * home is kept as it is first seen, so a map's or a mission's are the same. What each does is a number of its own id
 * and the tick, not of the world's shared numbers: a game plays the same twice, and the same from a save
 */

/** Where a critter wanders round */
export const critterHome = defineComponent<Vec2>({ id: 'warden.critterHome' })

/** A number from 0 to 1 of a critter and a moment, the same every time */
function chance(id: number, tick: number, salt: number): number {
	let h = (id * 374761393 + tick * 668265263 + salt * 982451653) | 0
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** How far each kind goes from its home, in cells */
const REACH: Record<string, number> = { [UNIT.gull]: 14, [UNIT.crow]: 10, [UNIT.hare]: 7 }

function wander(world: World): void {
	const bounds = world.terrain.bounds ?? { x: 0, z: 0, width: world.terrain.width, depth: world.terrain.depth }
	for (const each of world.units.values()) {
		const reach = REACH[each.def.id]
		if (!reach || !each.alive) continue
		let home = each.get(critterHome)
		if (!home) {
			home = { x: each.pos.x, z: each.pos.z }
			each.set(critterHome, home)
		}
		if (chance(each.id, world.tick, 1) > 0.35) continue
		const angle = chance(each.id, world.tick, 2) * Math.PI * 2
		const far = reach * (0.3 + chance(each.id, world.tick, 3) * 0.7)
		const point = {
			x: Math.min(bounds.x + bounds.width - 1, Math.max(bounds.x + 1, home.x + Math.cos(angle) * far)),
			z: Math.min(bounds.z + bounds.depth - 1, Math.max(bounds.z + 1, home.z + Math.sin(angle) * far))
		}
		world.issue({ type: 'order', player: each.owner ?? MAP_NEUTRAL, entities: [each.id], order: { type: 'move', point } })
	}
}

/** The critters' wandering, as a pack of the game's */
export function withCritters(): GamePack {
	return {
		id: 'warden.critters',
		components: [critterHome],
		systems: [{ name: 'warden.critters', phase: 'cleanup' as const, every: 60, update: wander }]
	}
}
