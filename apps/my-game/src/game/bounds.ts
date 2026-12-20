import type { Vec2, World } from '@v12-engine/engine'

/**
 * The play area of a framed map (`book-two.md` §4): a map is bigger than where play happens by a margin of scenery,
 * and its `bounds` are the rest. A mission reads named things, which move with the ground; a place it gives in numbers
 * is in the play area's own cells, its corner at `(0, 0)`, and this is where that is on the map
 */
export function inPlay(world: World, at: Vec2): Vec2 {
	const bounds = world.terrain.bounds
	return bounds ? { ...at, x: at.x + bounds.x, z: at.z + bounds.z } : at
}
