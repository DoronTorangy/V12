/**
 * What the buttons of the preview do (`panel.ts`), as commands of the game's: everyone made the player's to command, an enemy dummy put
 * down, and a mass fight of two armies the same. The last player of a map is the foe: it has nothing on the map, and stays everyone's
 * enemy, so that there is someone to fight once the races are on one side
 */
import { defineCommand, defineIds, number, type PlayerId, point, type UnitTypeDef, type Vec2, type World } from '@v12-engine/engine'
import { FIGHTERS, type Folk, type Race, RACES, unitsOf } from 'folk'

export const DUMMY = defineIds('dummy').dummy

/** Something to hit: it stands where it is put, cannot die, and is whole again a moment after. Nobody goes for it unless told to */
export const dummy: UnitTypeDef = {
	id: DUMMY,
	name: 'Training Dummy',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 3000 },
	sight: 2,
	undying: true,
	recovers: 3,
	ignored: true,
	threat: 0
}

/** How many a mass fight may have, both sides together */
export const FIGHT = { least: 10, most: 400, step: 10, first: 100 } as const

/** Whom a player fights here: the last player of the map who is not them */
export const foeOf = (world: World, player: PlayerId): PlayerId | undefined =>
	[...world.players.values()].filter((other) => !other.neutral && !other.creeps && other.id !== player).at(-1)?.id

const noFoe = (world: World, player: PlayerId) => world.message(player, { key: 'wilds.noFoe' })

/** Everyone but the foe on the player's team, and theirs to command */
export const allies = defineCommand('wilds.allies', {}, (world, player) => {
	const foe = foeOf(world, player)
	for (const other of world.players.values()) {
		if (other.neutral || other.creeps || other.id === player || other.id === foe) continue
		world.sides.setTeam(other.id, world.player(player).team)
		world.sides.shareControl(other.id, player)
	}
})

/** An enemy dummy at a place */
export const putDummy = defineCommand('wilds.dummy', { at: point }, (world, player, { at }) => {
	const foe = foeOf(world, player)
	if (foe === undefined) return noFoe(world, player)
	world.spawn(DUMMY, { at, owner: foe })
})

/** Who comes, in the order they are taken: the first tier most, every race in turn, so that a small army has some of each too */
const DECK: Folk[] = (() => {
	const races = Object.keys(RACES) as Race[]
	// (tier, place in it: the workers stay at home)
	const picks = [
		[0, 1],
		[0, 2],
		[1, 0],
		[0, 1],
		[1, 1],
		[2, 0],
		[0, 2],
		[1, 2],
		[2, 1],
		[0, 1],
		[1, 3],
		[2, 2]
	] as const
	return picks.flatMap(([tier, at]) => races.map((race): Folk => RACES[race].tiers[tier][at as 0]))
})()
/** The heroes, one of each race and then the next */
const HEROES: Folk[] = [0, 1, 2].flatMap((at) => (Object.keys(RACES) as Race[]).map((race) => unitsOf(race).slice(-3)[at]))

/** An army of so many: a hero to every dozen (never the same one twice), the rest from the deck */
export function armyOf(count: number): Folk[] {
	const heroes = HEROES.slice(0, Math.floor(count / 12))
	return [...heroes, ...Array.from({ length: count - heroes.length }, (_, i) => DECK[i % DECK.length])]
}

/** Puts an army down in rows facing the middle, who strikes up close in front and who shoots farthest at the back. `side`: which way of the middle, 1 or -1 */
function line(world: World, army: Folk[], owner: PlayerId, middle: Vec2, side: 1 | -1): number[] {
	const across = Math.min(world.terrain.width - 8, 8 + Math.sqrt(army.length) * 2.8)
	const room = (id: Folk) => world.registry.unit(id).radius * 2 + 0.45
	const rows: Folk[][] = [[]]
	let used = 0
	for (const id of [...army].sort((a, b) => (FIGHTERS[a].range ?? 0) - (FIGHTERS[b].range ?? 0))) {
		if (used + room(id) > across && rows.at(-1)!.length) {
			rows.push([])
			used = 0
		}
		rows.at(-1)!.push(id)
		used += room(id)
	}
	const made: number[] = []
	let z = 6
	for (const row of rows) {
		const deep = Math.max(...row.map(room))
		let x = middle.x - row.reduce((sum, id) => sum + room(id), 0) / 2
		for (const id of row) {
			const at = { x: x + room(id) / 2, z: Math.min(Math.max(middle.z + side * (z + deep / 2), 2), world.terrain.depth - 2) }
			made.push(world.spawn(id, { at, owner, facing: side > 0 ? Math.PI : 0 }).id)
			x += room(id)
		}
		z += deep
	}
	return made
}

/** The field cleared, and two armies the same sent at each other: the player's and the foe's, `count` of them in all */
export const massFight = defineCommand('wilds.fight', { count: number }, (world, player, { count }) => {
	const foe = foeOf(world, player)
	if (foe === undefined) return noFoe(world, player)
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	const each = Math.round(Math.min(Math.max(count, FIGHT.least), FIGHT.most) / 2)
	const middle = { x: world.terrain.width / 2, z: world.terrain.depth / 2 }
	for (const [owner, side] of [
		[player, 1],
		[foe, -1]
	] as const) {
		const entities = line(world, armyOf(each), owner, middle, side)
		world.issue({
			type: 'order',
			player: owner,
			entities,
			order: { type: 'attackMove', point: { x: middle.x, z: middle.z - side * 10 }, formation: 'none' }
		})
	}
})

export const commands = [allies, putDummy, massFight]
