/**
 * The demo's rules: a showcase of characters, nothing else. No economy, no buildings, no winning: an empty field, a
 * character of yours, and something to hit. The engine alone (`@v12-engine/engine`), so the page, the editor and the
 * tests play the same game. A character is its own file (`./adam.ts`); add the next one beside it
 */
import {
	createGame,
	createMap,
	defineIds,
	entityDied,
	type GameMap,
	hotGame,
	type IdOf,
	movesPack,
	type PlayerId,
	presetTiles,
	type Vec2
} from '@v12-engine/engine'
import { ADAM, adam, adamAbilities, adamBuffs } from './adam'
import { adamFeats } from './rush'

/** The ids of the demo's unit types */
export const UNIT = defineIds(ADAM, 'dummy', 'sparring')
export type Unit = IdOf<typeof UNIT>

/** The demo's own abilities and buffs: what the sparring partner fights with */
const SPARRING = { hamstring: 'demoHamstring', hamstrung: 'demoHamstrung', bash: 'demoBash', bashed: 'demoBashed' } as const

const tiles = [...presetTiles]

export const game = createGame({
	id: 'demo',
	name: 'Demo',
	checkView: 'throw',
	tiles,
	// dashes that run into who is in the way, knockbacks thrown over (Bull Rush)
	packs: [movesPack()],
	abilities: [
		...adamAbilities,
		{
			id: SPARRING.hamstring,
			name: 'Hamstring',
			description: 'Its attacks slow',
			target: 'passive',
			effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: SPARRING.hamstrung }] }]
		},
		{
			id: SPARRING.bash,
			name: 'Bash',
			description: 'Every third attack stuns a second',
			target: 'passive',
			effects: [{ type: 'onHit', every: 3, effects: [{ type: 'buff', buff: SPARRING.bashed }] }]
		}
	],
	buffs: [
		...adamBuffs,
		{ id: SPARRING.hamstrung, name: 'Hamstrung', harmful: true, duration: 2, percent: { moveSpeed: -0.35 } },
		{ id: SPARRING.bashed, name: 'Bashed', harmful: true, stun: true, duration: 1 }
	],
	victory: null
})

game.unit(adam)
/** Something to hit: stands still, never fights back, gets up again */
game.unit({
	id: UNIT.dummy,
	name: 'Training Dummy',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 3000, healthRegen: 30, armor: 0, moveSpeed: 0 },
	sight: 6
})

/** Something that fights back: its blows slow, and every third stuns (to try Iron Hide and Berserk on) */
game.unit({
	id: UNIT.sparring,
	name: 'Sparring Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1800, healthRegen: 5, attackDamage: 45, attackSpeed: 1, attackRange: 0.6, armor: 20, moveSpeed: 3.6 },
	sight: 10,
	attacks: [{ damageType: 'physical', damagePoint: 0.4, acquisitionRange: 7 }],
	abilities: [SPARRING.hamstring, SPARRING.bash]
})

/** Where everything stands at the start, on a field of `SIZE` a side */
const SIZE = 48
export const PLACES = {
	adam: { x: 24, z: 14 },
	dummies: [
		{ x: 18, z: 26 },
		{ x: 22, z: 28 },
		{ x: 26, z: 28 },
		{ x: 30, z: 26 }
	],
	// a line of dummies to Bull Rush through: run at the far one from the near end
	line: [
		{ x: 10, z: 30 },
		{ x: 10, z: 33 },
		{ x: 10, z: 36 },
		{ x: 10, z: 40 }
	],
	sparring: [
		{ x: 38, z: 32 },
		{ x: 40, z: 34 }
	]
} as const

/** The players: you (1), and the targets (2), enemies of each other */
export const YOU: PlayerId = 1
export const TARGETS: PlayerId = 2

/** The empty field: flat, unpainted, nothing on it but its two starts */
function emptyField(): GameMap {
	const map = createMap({ name: 'Empty field', width: SIZE, depth: SIZE, players: 2, game: 'demo', tileset: tiles.map((tile) => tile.id) })
	map.players[0].start = PLACES.adam
	map.players[1].start = PLACES.dummies[0]
	return map
}

game.maps({ field: emptyField() })

/** A unit that died, put back where it stood a few seconds later: the targets always, and Adam */
const comeBack = game.timer({
	id: 'demo.comeBack',
	run(world, { type, at, owner }: { type: string; at: Vec2; owner: PlayerId }) {
		homes.set(world.spawn(type, { at, owner }), at)
	}
})

/** Where each unit stood when it was put down, by its id, so that it comes back there */
const homes = new WeakMap<object, Vec2>()

game.on(entityDied, (world, { entity, reason }) => {
	if (reason === 'removed') return
	const home = homes.get(entity) ?? { x: entity.pos.x, z: entity.pos.z }
	world.timers.after(entity.def.id === ADAM ? 6 : 4, comeBack, { type: entity.def.id, at: home, owner: entity.owner })
})

game.onStart((world) => {
	const put = (type: string, at: Vec2, owner: PlayerId) => homes.set(world.spawn(type, { at, owner }), at)
	put(ADAM, PLACES.adam, YOU)
	for (const at of [...PLACES.dummies, ...PLACES.line]) put(UNIT.dummy, at, TARGETS)
	for (const at of PLACES.sparring) put(UNIT.sparring, at, TARGETS)
	// a showcase: the whole field seen, no fog
	world.fog.setRevealed(world.player(YOU).team, true)
})

if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, game, module?.game))

adamFeats(game)
