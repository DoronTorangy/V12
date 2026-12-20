/**
 * A simulation for `simulate` to play in worker threads (check.mjs): each worker imports this file, so the game is
 * written here and not handed over. Two knights each, facing each other on a field; who is standing is counted
 */
import { createMap, defineIds } from '@v12-engine/engine'

const UNIT = defineIds('knight')

const game = {
	id: 'simulated-knights',
	name: 'Simulated knights',
	units: [
		{
			id: UNIT.knight,
			name: 'Knight',
			kind: 'unit',
			radius: 0.5,
			stats: { health: 400, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
			sight: 12,
			attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
		}
	]
}

const map = createMap({ name: 'The field', width: 32, depth: 32, game: game.id })
map.players = [
	{ id: 1, name: 'Red', team: 1, color: [1, 0, 0], start: { x: 12, z: 16 } },
	{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1], start: { x: 18, z: 16 } }
]

export default {
	rules: game,
	map,
	// nobody to play them: the knights fight what they see
	computers: [],
	onStart(world) {
		for (const player of [1, 2]) for (const z of [15, 17]) world.spawn(UNIT.knight, player, { x: player === 1 ? 13 : 17, z })
	},
	seconds: 20,
	measure: (world) => ({
		standing: [...world.units.values()].filter((entity) => entity.alive && entity.isUnit).length
	})
}
