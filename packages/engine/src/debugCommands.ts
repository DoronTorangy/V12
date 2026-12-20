import { type CommandDef, defineCommand, type DefinedCommand } from './commands'
import { footprintOf } from './defs'
import type { PlayerId } from './entity'
import { bool, type Check, type Checked, type Fields, id, ids, Invalid, isObject, number, object, oneOf, optional, point, string } from './fields'
import { grantXp, heroesOf, setHeroLevel } from './hero'
import { createItem, giveItem } from './items'
import { gameOver } from './engineEvents'
import { defeat } from './systems/victory'
import { earn } from './player'
import type { World } from './world'
import { teamMemory } from './session/memory'
import {
	blankDefinition,
	COPY_OF,
	DATA_KINDS,
	definitionIn,
	editableFields,
	fitValue,
	nested,
	NEW_DEFINITION,
	pathCheck,
	valueCheck
} from './gameData'
import { hypot } from './exactMath'
import { replicateEvent, snapshotField } from './replication'
import { groundReshaped } from './engineEvents'
import { type TerrainPatch, terrainPatchProblem } from './ground'
import type { MapObject } from './map'
import { giveMapOrders, spawnMapObject } from './mapObjects'
import { corpses } from './summons'

/*
 * The debug tools as commands: cheats, the fog lifted, the time of day, the speed, things created and cleared, and
 * resources, experience and deaths given out. Commands like any other, so that they work the same wherever the
 * simulation runs, a server included; and only from players the session lets use them (`world.debugPlayers`): a seat
 * in the page that asked for it, a server started to allow it. Everyone else is told no
 */

/**
 * A debug command of a game's or a scene's own: one that goes through only for players allowed the debug tools
 * (`world.debugPlayers`), and tells others so. Otherwise like `defineCommand`
 *
 * @beta
 */
export function defineDebugCommand<const T extends string, F extends Fields>(
	type: T,
	fields: F,
	execute: (world: World, player: PlayerId, command: Checked<F>) => void
): DefinedCommand<T, F> {
	return defineCommand(type, fields, (world, player, command) => {
		if (!world.debugPlayers.has(player)) {
			world.message(player, { key: 'debugNotAllowed' })
			return
		}
		execute(world, player, command)
	})
}

/**
 * A prefab of the game's put down where it says, for the sender, turned as said: to try one out, and for the editor's Play
 *
 * @beta
 */
export const spawnPrefabCommand = defineDebugCommand(
	'debug.spawnPrefab',
	{ prefab: string, at: point, facing: optional(number) },
	(world, player, command) => {
		if (!world.registry.prefabs.has(command.prefab)) return world.message(player, { key: 'unknownPrefab', params: { prefab: command.prefab } })
		world.spawnPrefab(command.prefab, { at: command.at, owner: player, facing: command.facing })
	}
)

/**
 * A switch for trying things out: abilities used again at once, abilities that cost no mana, the units of those who may
 * use the debug tools unharmed (`World.cheats`)
 *
 * @beta
 */
export const cheatCommand = defineDebugCommand(
	'debug.cheat',
	{ cheat: oneOf('noCooldowns', 'noManaCosts', 'invulnerable'), on: bool },
	(world, _player, command) => {
		world.cheats[command.cheat] = command.on
	}
)

/**
 * Lifts the fog for the sender's team, or puts it back: in the simulation itself, so that units react to what is shown
 *
 * @beta
 */
export const revealCommand = defineDebugCommand('debug.reveal', { on: bool }, (world, player, command) => {
	world.fog.setRevealed(world.player(player).team, command.on)
})

/**
 * The whole map explored for everyone, as a map that starts explored has it (`FogSettings.startExplored`): the fog stays,
 * over what is not seen now, but the ground is dim, not black, and what stands on it and is no player's is known. Or no
 * longer: each team has explored what it sees now, and forgets what it does not
 *
 * @beta
 */
export const exploreCommand = defineDebugCommand('debug.explore', { on: bool }, (world, _player, command) => {
	world.fog.exploreFromStart(command.on)
	for (const [team, memory] of Object.entries(world.state(teamMemory))) {
		// what stands on it put among what each team knows again, at its next look (`TeamMemory.startKnown`)
		memory.startKnown = false
		if (command.on) continue
		for (const [id, state] of Object.entries(memory.structures))
			if (!world.fog.isVisible(Number(team), state.x, state.z)) delete memory.structures[Number(id)]
	}
})

/**
 * The time of day, in a game with days and nights
 *
 * @beta
 */
export const hourCommand = defineDebugCommand('debug.hour', { hour: number }, (world, _player, command) => {
	if (world.registry.day) world.clock.setHour(((command.hour % 24) + 24) % 24)
})

/**
 * How fast the game goes, 0 to pause, 8 at most: whoever runs it (a session in the page, a server) goes by it
 *
 * @beta
 */
export const speedCommand = defineDebugCommand('debug.speed', { speed: number }, (world, _player, command) => {
	world.cheats.speed = Math.min(Math.max(command.speed, 0), 8)
})

/**
 * Creates something at a point, for a player: a building or a resource where there is room, or a group of units
 * (`count`, 50 at most). `hidden`: what can be invisible is out of sight from the start
 *
 * @beta
 */
export const spawnCommand = defineDebugCommand(
	'debug.spawn',
	{ unitType: string, owner: id, point, count: optional(number), hidden: optional(bool) },
	(world, player, command) => {
		if (!world.registry.units.has(command.unitType) || !world.players.has(command.owner)) return
		const def = world.registry.unit(command.unitType)
		const at = command.point
		if (def.kind !== 'unit') {
			const fp = footprintOf(def)
			const cell = world.grid.cellFor(at.x, at.z, fp.w, fp.d)
			if (!world.grid.canPlace(cell.x, cell.z, fp.w, fp.d)) world.message(player, { key: 'noRoomHere' })
			else world.spawn(def.id, command.owner, at)
			return
		}
		const count = Math.min(Math.max(Math.round(command.count ?? 1), 1), 50)
		const columns = Math.ceil(Math.sqrt(count))
		const spacing = def.radius * 2 + 0.4
		for (let i = 0; i < count; i++) {
			const column = (i % columns) - (columns - 1) / 2
			const row = Math.floor(i / columns) - (Math.ceil(count / columns) - 1) / 2
			const entity = world.spawn(def.id, command.owner, { x: at.x + column * spacing, z: at.z - row * spacing })
			if (command.hidden && entity.unseenIn !== null) entity.unseenIn = 0
		}
	}
)

/**
 * A brush: fills a circle with what stands on the grid (trees, rocks), thinner towards its edge, wherever there is room;
 * or, with `erase`, clears it of that type
 *
 * @beta
 */
export const paintCommand = defineDebugCommand(
	'debug.paint',
	{ unitType: string, owner: id, point, radius: number, erase: bool },
	(world, _player, command) => {
		if (!world.registry.units.has(command.unitType)) return
		const def = world.registry.unit(command.unitType)
		const { point: at } = command
		const radius = Math.min(Math.max(command.radius, 0.5), 20)
		if (command.erase) {
			for (const entity of [...world.entities.values()]) {
				if (entity.def.id === def.id && hypot(entity.pos.x - at.x, entity.pos.z - at.z) <= radius) world.kill(entity, undefined, false, 'removed')
			}
			return
		}
		if (def.kind === 'unit' || !world.players.has(command.owner)) return
		const fp = footprintOf(def)
		for (let z = Math.floor(at.z - radius); z <= at.z + radius; z += fp.d) {
			for (let x = Math.floor(at.x - radius); x <= at.x + radius; x += fp.w) {
				const centre = { x: x + fp.w / 2, z: z + fp.d / 2 }
				const distance = hypot(centre.x - at.x, centre.z - at.z)
				if (distance > radius) continue
				// thinner towards the edge, the same way for the same cell so that a stroke does not fill up by going over it
				const chance = ((x * 73856093) ^ (z * 19349663)) >>> 0
				if (distance > radius * 0.6 && chance % 100 < ((distance / radius - 0.6) / 0.4) * 70) continue
				if (!world.grid.canPlace(x, z, fp.w, fp.d)) continue
				world.spawn(def.id, command.owner, centre)
			}
		}
	}
)

/**
 * Gives the sender this much of every resource
 *
 * @beta
 */
export const giveCommand = defineDebugCommand('debug.give', { amount: number }, (world, player, command) => {
	for (const resource of world.registry.resources) earn(world.player(player).resources, resource.id, command.amount)
})

/**
 * Gives the sender's heroes this much experience
 *
 * @beta
 */
export const experienceCommand = defineDebugCommand('debug.experience', { amount: number }, (world, player, command) => {
	for (const hero of heroesOf(world, player)) if (hero.alive) grantXp(world, hero, command.amount)
})

/**
 * Puts units at a point, side by side, wherever they stood: structures stay where they were built. The way there is
 * not their concern (`World.place`)
 *
 * @internal
 */
export const teleportCommand = defineDebugCommand('debug.teleport', { entities: ids, point }, (world, _player, command) => {
	const units = command.entities.flatMap((entityId) => {
		const entity = world.get(entityId)
		return entity?.alive && entity.isUnit ? [entity] : []
	})
	const columns = Math.ceil(Math.sqrt(units.length))
	units.forEach((entity, i) => {
		const spacing = entity.def.radius * 2 + 0.4
		const column = (i % columns) - (columns - 1) / 2
		const row = Math.floor(i / columns) - (Math.ceil(units.length / columns) - 1) / 2
		world.place(entity, { x: command.point.x + column * spacing, z: command.point.z - row * spacing })
	})
})

/**
 * Gives what it names to another player (`World.setOwner`): what it was doing is called off
 *
 * @internal
 */
export const setOwnerCommand = defineDebugCommand('debug.setOwner', { entities: ids, owner: id }, (world, _player, command) => {
	if (!world.players.has(command.owner)) return
	for (const entityId of command.entities) {
		const entity = world.get(entityId)
		if (entity?.alive) world.setOwner(entity, command.owner)
	}
})

/**
 * Puts an item of the game's in the first free slot of what carries things
 *
 * @beta
 */
export const giveItemCommand = defineDebugCommand('debug.giveItem', { entity: id, item: string }, (world, _player, command) => {
	const entity = world.get(command.entity)
	if (!entity?.alive || !world.registry.items.has(command.item)) return
	giveItem(world, entity, createItem(world, command.item))
})

/**
 * Researches an upgrade for the sender, to the level asked (its last when left out), at once and for nothing: what it
 * does to the units there are runs for each level it gains
 *
 * @internal
 */
export const researchCommand = defineDebugCommand('debug.research', { upgrade: string, level: optional(number) }, (world, player, command) => {
	if (!world.registry.upgrades.has(command.upgrade)) return
	const def = world.registry.upgrade(command.upgrade)
	const who = world.player(player)
	const to = Math.min(Math.max(Math.round(command.level ?? def.maxLevel ?? 1), 0), def.maxLevel ?? 1)
	for (let level = (who.upgrades.get(command.upgrade) ?? 0) + 1; level <= to; level++) {
		who.setUpgrade(command.upgrade, level)
		if (def.apply) for (const entity of [...world.index.ownedBy(player)]) if (entity.alive) def.apply(world, entity, level)
	}
	who.researching.delete(command.upgrade)
})

/**
 * Raises heroes to a level (never down, and no further than they can go: `setHeroLevel`)
 *
 * @beta
 */
export const setLevelCommand = defineDebugCommand('debug.setLevel', { entities: ids, level: number }, (world, _player, command) => {
	for (const entityId of command.entities) {
		const entity = world.get(entityId)
		if (entity?.alive) setHeroLevel(world, entity, command.level)
	}
})

/**
 * Wins the game for the sender's team: the others are out, and it is over. A game with a way to win of its own is
 * ended all the same
 *
 * @beta
 */
export const winCommand = defineDebugCommand('debug.win', {}, (world, player) => {
	if (world.winner !== null) return
	const team = world.player(player).team
	for (const other of world.players.values()) {
		if (other.neutral || other.creeps) continue
		other.established = true
		if (other.team !== team && !other.defeated) defeat(world, other.id)
	}
	world.winner = team
	world.events.emit(gameOver, { winner: team })
})

/**
 * Puts the sender out of the game, as if beaten: the others play on, or win by the game's own rule
 *
 * @beta
 */
export const loseCommand = defineDebugCommand('debug.lose', {}, (world, player) => {
	const who = world.player(player)
	if (who.neutral || who.creeps || who.defeated || world.winner !== null) return
	who.established = true
	defeat(world, player)
})

/**
 * Kills what it names, whoever's it is: what cannot be hurt included, but not scenery the map is made of
 *
 * @beta
 */
export const killCommand = defineDebugCommand('debug.kill', { entities: ids }, (world, _player, command) => {
	for (const entityId of command.entities) {
		const entity = world.get(entityId)
		if (entity?.alive && !entity.def.invulnerable) world.kill(entity, undefined, false, 'removed')
	}
})

/**
 * Changes a field of a definition while the game runs, as the editor's Data panel tries it: only one the game lets be
 * changed (`Rules.editable`), and for players allowed the debug tools
 *
 * @beta
 */
export const redefineCommand = defineDebugCommand(
	'debug.redefine',
	{ kind: oneOf(...DATA_KINDS), id: string, path: pathCheck, value: valueCheck },
	(world, player, command) => {
		const def = definitionIn(world.registry, command.kind, command.id)
		// a copy made, of one the game lets be changed
		if (!def && command.path === COPY_OF && typeof command.value === 'string') {
			const base = definitionIn(world.registry, command.kind, command.value)
			if (base && editableFields(world.registry.module, command.kind, base).length)
				world.redefine(command.kind, command.id, { [COPY_OF]: command.value })
			return
		}
		// one of its own made of nothing, of a kind the game lets be changed
		if (!def && command.path === NEW_DEFINITION && command.value === true) {
			if (editableFields(world.registry.module, command.kind, blankDefinition(command.kind, command.id)).length)
				world.redefine(command.kind, command.id, { [NEW_DEFINITION]: true })
			return
		}
		if (!def) return
		const field = editableFields(world.registry.module, command.kind, def).find((each) => each.path === command.path)
		const fit = field ? fitValue(field, command.value) : { error: `${command.path} cannot be changed` }
		if ('error' in fit) world.message(player, { key: 'dataRefused', params: { why: fit.error } })
		else world.redefine(command.kind, command.id, nested(command.path, fit.value))
	}
)

/** The most of anything a value of a map's own may hold, and as deep: a field of the game's, not a file */
const PLAIN_MOST = 10_000
const PLAIN_DEPTH = 16

/** What the map's own fields hold (`MapObject.data`): numbers, words, switches, lists and objects of them, and nothing else */
const plain: Check<unknown> = (value, path) => {
	let count = 0
	const copy = (each: unknown, at: string, depth: number): unknown => {
		if (++count > PLAIN_MOST || depth > PLAIN_DEPTH) throw new Invalid(`${path} is more than a field of the map holds`)
		if (each === null || typeof each === 'boolean' || typeof each === 'string') return each
		if (typeof each === 'number') return number(each, at)
		if (Array.isArray(each)) return each.map((item, i) => copy(item, `${at}[${i}]`, depth + 1))
		if (isObject(each)) return Object.fromEntries(Object.entries(each).map(([key, item]) => [key, copy(item, `${at}.${key}`, depth + 1)]))
		throw new Invalid(`${at} is not a value of the map's`)
	}
	return copy(value, path, 0)
}

/** A list of what a check takes, so long at most */
const listOf =
	<T>(check: Check<T>, most: number): Check<T[]> =>
	(value, path) => {
		if (!Array.isArray(value) || value.length > most) throw new Invalid(`${path} is a list of at most ${most}`)
		return value.map((item, i) => check(item, `${path}[${i}]`))
	}

/** What a cell of the ground holds: 0 to 255 */
const byte: Check<number> = (value, path) => {
	if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 255) throw new Invalid(`${path} is a whole number of 0 to 255`)
	return value as number
}

/** The most cells a patch of the ground has: a map of 2048 a side */
const MOST_CELLS = 2049 * 2049

/** A patch of the ground (`TerrainPatch`), each layer the size the ground says, checked as it is put in */
const terrainPatchCheck: Check<TerrainPatch> = (value, path) => {
	const checked = object({
		x: id,
		z: id,
		width: id,
		depth: id,
		heights: listOf(number, MOST_CELLS),
		waterHeights: listOf(number, MOST_CELLS),
		levels: listOf(byte, MOST_CELLS),
		water: listOf(byte, MOST_CELLS),
		tiles: listOf(byte, MOST_CELLS),
		blocked: listOf(byte, MOST_CELLS),
		cells: optional((layers, at): Record<string, number[]> => {
			if (!isObject(layers)) throw new Invalid(`${at} is the layers of cells by id`)
			return Object.fromEntries(
				Object.entries(layers).map(([layer, cells]) => [string(layer, at), listOf(byte, MOST_CELLS)(cells, `${at}.${layer}`)])
			)
		})
	})(value, path)
	return checked as TerrainPatch
}

/** An object of the map (`MapObject`), as the editor has it: what of it the world reads, checked. Not turned, and as big as its type, when it does not say */
const mapObjectCheck: Check<MapObject> = (value, path) =>
	({
		facing: 0,
		scale: 1,
		...object({
			id,
			type: string,
			owner: id,
			x: number,
			z: number,
			facing: optional(number),
			scale: optional(number),
			look: optional(string),
			drops: optional(string),
			name: optional(string),
			health: optional(number),
			mana: optional(number),
			level: optional(number),
			abilities: optional(plain),
			items: optional(listOf(string, 100)),
			amount: optional(number),
			underConstruction: optional(bool),
			lifetime: optional(number),
			orders: optional(plain),
			data: optional(plain)
		})(value, path)
	}) as MapObject

/**
 * An object placed on the map put in the world as the map's are as the world is made (`spawnMapObject`): its type,
 * owner, where it stands and how it is turned, and the rest the map says of it (its health, level, items, the game's
 * fields, its orders), kept as the entity of that object (`World.fromMap`): what the editor's Play here sends as
 * something is placed on the map while it plays (EQ10). A building where there is no room is refused, as `debug.spawn`
 * refuses it
 *
 * @beta
 */
export const mapObjectCommand = defineDebugCommand('debug.mapObject', { object: mapObjectCheck }, (world, player, command) => {
	const { object } = command
	if (!world.registry.units.has(object.type) || !world.players.has(object.owner)) return
	const def = world.registry.unit(object.type)
	if (def.kind !== 'unit') {
		const fp = footprintOf(def)
		const cell = world.grid.cellFor(object.x, object.z, fp.w, fp.d)
		if (!world.grid.canPlace(cell.x, cell.z, fp.w, fp.d)) return world.message(player, { key: 'noRoomHere' })
	}
	const entity = spawnMapObject(world, object)
	if (Array.isArray(object.orders) && object.orders.length) giveMapOrders(world, entity, object.orders)
})

/**
 * Moves what an object of the map became (`World.fromMap`, by the object's id) where it stands on the map now,
 * turned as it is: a unit is put there (`World.place`), the way there not its concern. A structure is not moved: the
 * editor takes it away and puts it down again
 *
 * @beta
 */
export const placeCommand = defineDebugCommand('debug.place', { object: id, point, facing: optional(number) }, (world, _player, command) => {
	const entity = world.get(world.fromMap.get(command.object))
	if (!entity?.alive || entity.isStructure) return
	world.place(entity, command.point)
	if (command.facing !== undefined) entity.facing = command.facing
})

/**
 * Takes what objects of the map became (`World.fromMap`, by the objects' ids) out of the world, whatever they
 * are, scenery included: no corpse is left. What the editor's Play here sends as something is taken off the map
 *
 * @beta
 */
export const unplaceCommand = defineDebugCommand('debug.unplace', { objects: ids }, (world, _player, command) => {
	const gone = new Set<number>()
	for (const object of command.objects) {
		const entity = world.get(world.fromMap.get(object))
		world.fromMap.delete(object)
		if (!entity?.alive) continue
		world.kill(entity, undefined, false, 'removed')
		gone.add(entity.id)
	}
	const lying = world.state(corpses)
	if (lying.some((corpse) => gone.has(corpse.id)))
		world.setState(
			corpses,
			lying.filter((corpse) => !gone.has(corpse.id))
		)
})

/**
 * Reshapes a part of the ground as the patch has it (`World.reshapeGround`): what the editor's Play here sends of the
 * map's ground as its heights, cliffs, water and paint are edited while it plays. A patch that does not fit the ground
 * is refused
 *
 * @beta
 */
export const groundCommand = defineDebugCommand('debug.ground', { patch: terrainPatchCheck }, (world, player, command) => {
	const problem = terrainPatchProblem(world.terrain, command.patch)
	if (problem) return world.message(player, { key: 'dataRefused', params: { why: problem } })
	world.reshapeGround(command.patch)
})

/** The ground reshaped (`World.reshapeGround`): to everyone, as it is now */
export const toldGround = replicateEvent(groundReshaped, 'ground', ({ patch }) => ({ type: 'ground', patch: structuredClone(patch) }))

/**
 * The debug commands of the engine, which every game has; they go through only for who may use them
 *
 * @beta
 */
export const debugCommands: CommandDef[] = [
	cheatCommand,
	revealCommand,
	exploreCommand,
	hourCommand,
	speedCommand,
	spawnCommand,
	paintCommand,
	giveCommand,
	experienceCommand,
	killCommand,
	spawnPrefabCommand,
	teleportCommand,
	setOwnerCommand,
	giveItemCommand,
	researchCommand,
	setLevelCommand,
	winCommand,
	loseCommand,
	mapObjectCommand,
	placeCommand,
	unplaceCommand,
	groundCommand
] as unknown as CommandDef[]

/** What a player who may use the debug commands is told of them (`Snapshot.debug`): the switches on, and whether the map started explored */
export const debugPart = snapshotField(
	'debug',
	({ world, player }) => (world.debugPlayers.has(player) ? { ...world.cheats, explored: world.fog.exploredFromStart } : undefined),
	true
)
