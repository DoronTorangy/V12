/** A small flat world of the game's rules, for the tests of the helpers: 64 by 64, a path from the west to the east, a region at its end */
import { createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { rules } from '../../src/game/rules'
import { tiles } from '../../src/game/tiles'
import { ALLY, PLAYER } from '../../src/ids'

export const SIZE = 64

export async function worldOf(more: Partial<GameMap> = {}): Promise<World> {
	const map = createMap({ width: SIZE, depth: SIZE, name: 'proof', tileset: tiles.map(({ id }) => id), players: 4, height: 1 })
	map.paths.push({
		id: 900,
		name: 'road',
		width: 4,
		points: [
			{ x: 4, z: 32 },
			{ x: 60, z: 32 }
		]
	})
	map.regions.push({ id: 901, name: 'refuge', shape: { kind: 'rect', x: 56, z: 32, width: 12, depth: 12 } })
	map.points.push({ id: 902, name: 'gate', x: 58, z: 50, facing: 0 })
	Object.assign(map, more)
	const world = await createWorldFromMap({ map, rules: rules.toRules(), seed: 3 })
	world.sides.setRelation(PLAYER, ALLY, 'ally')
	return world
}

export function play(world: World, seconds: number, until?: () => boolean): void {
	for (let i = 0; i < seconds * world.tickRate && !until?.(); i++) world.step()
}
