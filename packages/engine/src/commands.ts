import { commandHandled as commandHandledEvent, commandRejected as commandRejectedEvent, constructionCancelled } from '#engine/engineEvents'
import { aimKind } from './targeting'
import type { Message } from './messages'
import type { RejectedKind } from './errors'
import { productionOf } from './systems/productionQueue'
import { statsOf } from './stats'
import { constructionSite, underConstruction } from './systems/construction'
import { isStunned } from './abilities/buffs'
import { steerMissile } from './abilities/effects'
import { dashing } from './dashing'
import type { Entity, EntityId, PlayerId } from './entity'
import { bool, type Checked, type Fields, id, ids, index, Invalid, number, object, oneOf, optional, point, string } from './fields'
import { formationPoints } from './formation'
import { distSq, type Vec2 } from './math'
import { castAside, notReady } from './orders/cast'
import { createOrder, giveOrder, interrupt } from './orders/queue'
import { giveBack } from './player'
import type { OrderInit } from './registry'
import { smartOrder } from './smart'
import { chat, ping } from './talk'
import { give, shareWith } from './trade'
import { askPause, surrender } from './endings'
import { canAttack, disengage } from './systems/combat'
import { runOrder } from './systems/orders'
import { halt, joinFormation } from './systems/movement'
import { cameraCommanded, cameraCommandFields } from './cameraOrders'
import { CINEMATIC_OUTCOMES, cinematicChose, cinematicEnded } from './cinematics'
import { cancelProduction, enqueueMorph, enqueueProduction, enqueueResearch } from './systems/production'
import type { World } from './world'
import { atan2 } from './exactMath'
import { fighting, moving } from './entity'
import { replicateEvent } from './replication'

/**
 * Commands are everything a player can ask for: plain data, and the only way input reaches the simulation,
 * which keeps the door open for replays, the AI and multiplayer.
 *
 * A command type is a `CommandDef`: the fields it carries, and what it does. What arrives is checked against the
 * fields before anything happens, because on a server it is whatever anyone sends. The engine's own commands are
 * defined the same way as a game module's (`Rules.commands`).
 *
 * @beta
 */
export interface CommandDef<F extends Fields = Fields> {
	/** The command's name, which a sent command carries as its `type` */
	type: string
	/** What it carries, besides its type and the player who sent it. See `fields.ts` for the checkers */
	fields: F
	/** Carries it out, for `player`. Whether the player owns or can see what it names is for this to check */
	execute(world: World, player: PlayerId, command: Checked<F>): void
	/**
	 * Carried out at once when given between two ticks, a paused game's too, not at the start of the next (`World.issue`):
	 * talk, a line of chat or a ping, which a game that waits is still to hear. Counted by the talk's own rate, not the
	 * commands a tick may have; a replay keeps it where it was given (RV14)
	 */
	outsideTick?: boolean
}

declare const modCommandBrand: unique symbol

/**
 * A command of a game module, as its definition's `make` puts it together. Sessions send it like the engine's own
 *
 * @beta
 */
export type ModCommand = { readonly type: string; readonly [modCommandBrand]: true }

/**
 * A command type, with `make` to put one together for a session to send
 *
 * @beta
 */
export type DefinedCommand<T extends string, F extends Fields> = CommandDef<F> & {
	type: T
	make(fields: Checked<F>): ModCommand
}

/**
 * Defines a command type, for a game module's `commands`: its type, its fields (see `fields.ts`), and what it does.
 * `command` is typed by the fields.
 *
 * ```ts
 * const sellTower = defineCommand('sellTower', { tower: id }, (world, player, command) => { ... })
 * session.send(sellTower.make({ tower: 12 }))
 * ```
 *
 * @public
 */
export function defineCommand<const T extends string, F extends Fields>(
	type: T,
	fields: F,
	execute: (world: World, player: PlayerId, command: Checked<F>) => void,
	options: { outsideTick?: boolean } = {}
): DefinedCommand<T, F> {
	// what every command carries of its own: a field of the same name would be written over on the way in
	for (const own of ['type', 'player', 'seq']) {
		if (own in fields)
			throw new Error(`Command "${type}": "${own}" is what every command carries (who sent it, and the like), name the field otherwise`)
	}
	return {
		type,
		fields,
		execute,
		...(options.outsideTick && { outsideTick: true }),
		make: (values) => ({ ...values, type }) as unknown as ModCommand
	}
}

/** What a command looks like on its way in: its type, who sent it, and its fields */
type CommandOf<D> = D extends DefinedCommand<infer T, infer F> ? { type: T; player: PlayerId } & Checked<F> : never

/** Part of the cost returned when a construction site is cancelled */

/** The buildings something is to be made in: the selected ones, of which the least busy gets it. `building` for just one */
/** @internal */
export const producers = { building: optional(id), buildings: optional(ids) }

/**
 * Of the player's buildings that were named, the one that will get to something first: finished, able to make it,
 * and with the shortest queue that has room. As in classic RTS games, a group of barracks shares the work. When none has
 * room, the first that could make it, which then says its queue is full
 *
 * @internal
 */
export function leastBusy(
	world: World,
	player: PlayerId,
	command: { building?: EntityId; buildings?: EntityId[] },
	fits: (entity: Entity) => boolean
): Entity | undefined {
	const named = [...(command.building !== undefined ? [command.building] : []), ...(command.buildings ?? [])]
	let best: Entity | undefined
	let first: Entity | undefined
	for (const entity of owned(world, player, named)) {
		const production = productionOf(entity)
		if (!production || !entity.operational || !fits(entity)) continue
		first ??= entity
		const length = production.queue.length
		if (length < world.settings.production.queue && (!best || length < productionOf(best)!.queue.length)) best = entity
	}
	return best ?? first
}

/**
 * The units a command names that the player may command: their own, and what another shares control of with them
 * (`world.mayCommand`). One of another's, or one there never was, is what their own client never sends: it is
 * turned away (`commandRejected`), and the rest goes on. One that has died meanwhile is let be
 *
 * @internal
 */
export function owned(world: World, player: PlayerId, ids: EntityId[]): Entity[] {
	const result: Entity[] = []
	for (const id of ids) {
		const entity = world.get(id)
		if (entity && world.mayCommand(player, entity)) result.push(entity)
		else if (entity) world.events.emit(commandRejectedEvent, { player, kind: 'notTheirs', reason: `unit ${id} is not theirs` })
		else if (!world.made(id)) world.events.emit(commandRejectedEvent, { player, kind: 'noSuchUnit', reason: `there is no unit ${id}` })
	}
	return result
}

/** Direction from the middle of a group to where it was sent, so the whole group ends up facing the same way */
function travelDirection(entities: Entity[], point: Vec2): number | undefined {
	let x = 0
	let z = 0
	for (const entity of entities) {
		x += entity.pos.x
		z += entity.pos.z
	}
	x = point.x - x / entities.length
	z = point.z - z / entities.length
	return x * x + z * z > 0.04 ? atan2(x, z) : undefined
}

/**
 * Entity a player may point at: one their team sees, a structure they have seen before, or, on a map explored from
 * the start, a structure of nobody's (a tree, a mine). Commands naming anything else are probing for what the player
 * cannot know.
 *
 * @internal
 */
export function known(world: World, player: PlayerId, id: EntityId | undefined): Entity | undefined {
	const entity = world.get(id)
	if (!entity) return undefined
	const { team } = world.player(player)
	if (world.areAllies(entity.owner, player) || world.isVisibleTo(entity, team)) return entity
	if (!entity.isStructure) return undefined
	if (world.sight.hasSeen(entity, team)) return entity
	// on a map explored from the start, what stands on it and is no player's (trees, mines, the creeps' own) is known
	// from the first snapshot, out of sight, as the session tells it (`TeamMemory.startKnown`): an order on it stands
	const owner = world.players.get(entity.owner)
	if (!owner?.neutral && !owner?.creeps) return undefined
	// (and where the rules have it known without the ground, `FogSettings.startKnown`: once its ground was seen)
	const { fog, settings } = world
	return fog.exploredFromStart || (settings.fog.startKnown && fog.isExplored(team, entity.pos.x, entity.pos.z)) ? entity : undefined
}

/** What a unit is told to do, as a command carries it. See `OrderInit` */
const orderInit = object({
	type: string,
	target: optional(id),
	point: optional(point),
	unitType: optional(string),
	ability: optional(string),
	item: optional(index),
	facing: optional(number),
	path: optional(string),
	towards: optional(oneOf('first', 'last')),
	formation: optional(string),
	together: optional(bool),
	faces: optional(id)
})

// ---- the engine's commands

/**
 * The engine's `order` command: gives an order to entities the player owns, replacing theirs or queued after them
 *
 * @internal
 */
export const orderCommand = defineCommand(
	'order',
	{ entities: ids, order: orderInit, queue: optional(bool) },
	(world, player, { entities: chosen, order: init, queue = false }) => {
		if (!world.registry.orders.has(init.type)) return
		if (init.target && !known(world, player, init.target)) return
		const behavior = world.registry.order(init.type)
		let entities = owned(world, player, chosen).filter((entity) => !entity.has(constructionSite) && behavior.accepts(world, entity, init))
		// what is carried and used on the spot does not stop whoever carries it
		if (init.type === 'cast' && init.item !== undefined && !queue) entities = entities.filter((entity) => !castAside(world, entity, init))
		// told to attack what it is attacking already: it goes on as it was, and only what was to come after is dropped
		if (init.type === 'attack' && init.target !== undefined && !queue) {
			entities = entities.filter((entity) => {
				const current = entity.orders[0]
				if (current?.type !== 'attack' || current.init.target !== init.target) return true
				entity.keepOrders(1)
				return false
			})
		}
		if (entities.length === 0) return

		const groupId = world.newId()
		const facing = init.facing ?? (init.point && !init.target ? travelDirection(entities, init.point) : undefined)
		// those who walk line up on the ground, those who fly above it
		const points = new Map<EntityId, Vec2>()
		if (behavior.formation && init.point && !init.target && entities.length > 1) {
			const id = init.formation ?? world.settings.movement.formation(world, entities, init)
			// a formation nobody knows is no formation: the units go as the rules have them, rather than nowhere
			const formation = world.registry.formations.has(id)
				? world.registry.formation(id)
				: world.registry.formation(world.settings.movement.formation(world, entities, init))
			const flyers = entities.filter((entity) => entity.flying)
			const walkers = entities.filter((entity) => !entity.flying)
			for (const [id, point] of formationPoints(world, walkers, init.point, formation, init.facing)) points.set(id, point)
			for (const [id, point] of formationPoints(world, flyers, init.point, formation, init.facing)) points.set(id, point)
		}
		// a group that goes together goes at its slowest's pace: what the slowest of them goes, as they are now
		const together = init.type === 'move' && !init.target && entities.length > 1 && (init.together ?? false)
		const speedCap = together ? Math.min(...entities.map((entity) => statsOf(world, entity).moveSpeed)) : undefined
		for (const entity of entities) {
			const point = points.get(entity.id) ?? init.point
			giveOrder(world, entity, createOrder(world, { ...init, point, facing, ...(speedCap !== undefined && { speedCap }) }, groupId), queue)
			// one of a formation: it keeps its place in it, and swaps places with the others on the way (`MovementState.formation`)
			if (points.has(entity.id) && entity.orders.at(-1)?.groupId === groupId) joinFormation(entity, groupId)
		}
	}
)

/**
 * The engine's `rally` command: sets where the units a building makes go, a point or an entity
 *
 * @internal
 */
export const rallyCommand = defineCommand('rally', { buildings: ids, point, target: optional(id) }, (world, player, command) => {
	const target = known(world, player, command.target)
	for (const building of owned(world, player, command.buildings)) {
		const production = productionOf(building)
		if (!production) continue
		// clicking the building itself clears the rally point
		if (target === building) production.rally = null
		else production.rally = { point: { x: command.point.x, z: command.point.z }, target: target?.id ?? 0 }
	}
})

/**
 * The right-click: every unit does what makes sense for it, buildings set their rally point
 *
 * @internal
 */
export const smartCommand = defineCommand(
	'smart',
	{ entities: ids, point, target: optional(id), queue: optional(bool), formation: optional(string), facing: optional(number) },
	(world, player, { point, queue, formation, facing, ...command }) => {
		const target = known(world, player, command.target)
		const entities = owned(world, player, command.entities)
		const units = entities.filter((entity) => entity.get(moving))
		if (units.length === 0) {
			rallyCommand.execute(world, player, { buildings: entities.map((entity) => entity.id), point, target: target?.id })
			return
		}
		// units that end up with the same order are commanded together, so they move as a group
		const groups = new Map<string, { order: OrderInit; ids: EntityId[] }>()
		for (const unit of units) {
			const order = smartOrder(world, unit, point, target)
			if (!order) continue
			if (formation !== undefined) order.formation = formation
			if (facing !== undefined && !target) order.facing = facing
			// moves of a group together, where the rules say (not attack-moves: those fight their way, each as it can)
			if (order.type === 'move' && world.settings.movement.together) order.together = true
			const key = `${order.type}:${order.target ?? ''}`
			let group = groups.get(key)
			if (!group) groups.set(key, (group = { order, ids: [] }))
			group.ids.push(unit.id)
		}
		for (const group of groups.values()) orderCommand.execute(world, player, { entities: group.ids, order: group.order, queue })
	}
)

/**
 * Attack the target, for whoever can. Everyone else, or without a target: attack-move to the point
 *
 * @internal
 */
export const attackCommand = defineCommand(
	'attack',
	{ entities: ids, point, target: optional(id), queue: optional(bool), formation: optional(string) },
	(world, player, { point, queue, formation, ...command }) => {
		const target = known(world, player, command.target)
		const units = owned(world, player, command.entities).filter((entity) => entity.get(moving) || entity.get(fighting))
		const attackers = target ? units.filter((unit) => canAttack(world, unit, target, true)) : []
		if (target && attackers.length) {
			orderCommand.execute(world, player, { entities: attackers.map((unit) => unit.id), order: { type: 'attack', target: target.id }, queue })
			return
		}
		orderCommand.execute(world, player, { entities: units.map((unit) => unit.id), order: { type: 'attackMove', point }, queue })
	}
)

/**
 * Use an ability. Abilities that need a target are cast by one unit, the one that can and is closest
 *
 * @internal
 */
export const castCommand = defineCommand(
	'cast',
	{ entities: ids, ability: string, point: optional(point), to: optional(point), target: optional(id), queue: optional(bool) },
	(world, player, command) => {
		const { queue } = command
		if (!world.registry.abilities.has(command.ability)) return
		const ability = world.registry.ability(command.ability)
		const target = known(world, player, command.target)
		if (command.target && !target) return
		const init: OrderInit = { type: 'cast', ability: ability.id, target: target?.id, point: command.point, ...(command.to && { to: command.to }) }
		const kind = aimKind(world.registry, ability)
		const behavior = world.registry.order('cast')
		const casters = owned(world, player, command.entities).filter((entity) => behavior.accepts(world, entity, init))
		if (casters.length === 0) return

		// what goes off on the spot goes off now: a move given in the same breath must not get in first
		const instant = !queue && !ability.castTime && (kind === 'none' || kind === 'direction')
		const give = (caster: Entity) => {
			const order = createOrder(world, init)
			giveOrder(world, caster, order, queue)
			// only what it was given: an order the rules refused (`beforeOrder`), or a unit under control did not take, is in no queue
			if (instant && caster.orders[0] === order && !isStunned(world, caster) && !caster.get(dashing)?.pulled) runOrder(world, caster, order, 0)
		}
		if (kind === 'none') {
			for (const caster of casters) {
				if (queue) give(caster)
				// on the spot, in the middle of whatever the caster is doing
				else if (!notReady(world, caster, ability) && !castAside(world, caster, { ability: ability.id })) give(caster)
			}
			return
		}
		const aim = target?.pos ?? command.point
		const ready = casters.filter((caster) => !notReady(world, caster, ability))
		const pool = ready.length ? ready : casters
		let best = pool[0]
		for (const caster of pool) {
			if (aim && distSq(caster.pos, aim) < distSq(best.pos, aim)) best = caster
		}
		// towards somewhere, at once: in the middle of whatever the caster is doing, like the ones cast on the spot
		if (instant && !notReady(world, best, ability) && castAside(world, best, { ability: ability.id }, command.point)) return
		// with nobody ready the order still goes out, so the player hears why it failed
		give(best)
	}
)

/**
 * Turns the player's missiles of an ability that are steered (`EffectFields.steer`) towards a point, as they fly
 * (`steerMissile`): what the screen sends while one is in the air, for where the pointer is
 *
 * @beta
 */
export const steerCommand = defineCommand('steer', { ability: string, point }, (world, player, command) => {
	for (const missile of world.missiles)
		if (missile.owner === player && missile.ability === command.ability) steerMissile(world, missile, command.point)
})

/**
 * The engine's `autocast` command: turns an ability's autocast on or off for the entities named
 *
 * @internal
 */
export const autocastCommand = defineCommand('autocast', { entities: ids, ability: string, enabled: bool }, (world, player, command) => {
	for (const entity of owned(world, player, command.entities)) {
		const state = entity.abilities.find((ability) => ability.id === command.ability)
		if (state) state.autocast = command.enabled
	}
})

/**
 * Stops what units are doing, as the classic Stop does: a plain interrupt. They fight what comes near again at once; a
 * unit that is to stand down and take no fights is put in a stance (`stanceCommand`, `stancesPack`), or stands until its
 * next order where the rules say so (`RuleSettings.combat.stopStands`)
 *
 * @beta
 */
export const stopCommand = defineCommand('stop', { entities: ids }, (world, player, command) => {
	for (const entity of owned(world, player, command.entities)) {
		interrupt(world, entity)
		const combat = entity.get(fighting)
		if (!combat || !world.settings.combat.stopStands(world, entity)) continue
		combat.passive = true
		combat.autoTarget = 0
		combat.lastAttacker = 0
		combat.guard = null
		disengage(world, entity)
		if (!entity.orders.length && entity.get(moving)) halt(world, entity)
	}
})

/**
 * The engine's `train` command: queues a unit type at the least busy building that can train it
 *
 * @internal
 */
export const trainCommand = defineCommand('train', { ...producers, unitType: string }, (world, player, command) => {
	const building = leastBusy(world, player, command, (entity) => !!entity.def.trains?.includes(command.unitType))
	if (building) enqueueProduction(world, building, command.unitType)
})

/**
 * The engine's `research` command: queues an upgrade at the least busy building that can research it
 *
 * @internal
 */
export const researchCommand = defineCommand('research', { ...producers, upgrade: string }, (world, player, command) => {
	const building = leastBusy(world, player, command, (entity) => !!entity.def.researches?.includes(command.upgrade))
	if (building) enqueueResearch(world, building, command.upgrade)
})

/**
 * Upgrades a building into a type it can become: `into`, one of its `upgradesTo`, or the first where none is named
 *
 * @internal
 */
export const upgradeBuildingCommand = defineCommand('upgradeBuilding', { building: id, into: optional(string) }, (world, player, command) => {
	const [building] = owned(world, player, [command.building])
	if (building) enqueueMorph(world, building, command.into)
})

/**
 * The engine's `cancelTrain` command: takes the item at an index out of a building's queue
 *
 * @internal
 */
export const cancelTrainCommand = defineCommand('cancelTrain', { building: id, index }, (world, player, command) => {
	const [building] = owned(world, player, [command.building])
	if (building) cancelProduction(world, building, command.index)
})

/**
 * The engine's `cancelConstruction` command: stops a building under construction, refunds part of its cost and removes it
 *
 * @internal
 */
export const cancelConstructionCommand = defineCommand('cancelConstruction', { building: id }, (world, player, command) => {
	const [building] = owned(world, player, [command.building])
	const site = building && underConstruction(building)
	if (!site) return
	giveBack(world, player, site.paid ?? building.def.cost, world.settings.production.cancelRefund, 'structure', building.def.id)
	world.events.emit(constructionCancelled, building)
	world.kill(building, undefined, false, 'cancelled')
})

/** The player skips the line of dialog they hear: a conversation goes on to its next line. See `world.dialog` */
export const skipLineCommand = defineCommand('skipLine', {}, (world, player) => world.dialog.skip(player))

/** A player marks a spot of the map for their allies: `look`, `danger`, `assist` or `onMyWay` (see `ping`) */
export const pingCommand = defineCommand(
	'ping',
	{ point, kind: optional(string), to: optional(string), by: optional(string) },
	(world, player, command) => ping(world, player, command.point, command.kind, command.to, command.by),
	{ outsideTick: true }
)

/** A player says a line of chat: to `allies` (when left out), or to `all` (see `chat`) */
export const chatCommand = defineCommand(
	'chat',
	{ text: string, to: optional(string), by: optional(string) },
	(world, player, command) => chat(world, player, command.text, command.to, command.by),
	{ outsideTick: true }
)

/** A player gives an ally some of a resource they have (see `give`) */
export const giveCommand = defineCommand('give', { to: id, resource: string, amount: number }, (world, player, command) =>
	give(world, player, command.to, command.resource, command.amount)
)

/** A player shares control of their units, or their team's sight, with an ally, or no longer (see `shareWith`) */
export const shareCommand = defineCommand('share', { with: id, vision: optional(bool), control: optional(bool) }, (world, player, command) =>
	shareWith(world, player, command.with, { vision: command.vision, control: command.control })
)

/**
 * A player gives up: out of the game, as if beaten (see `surrender`)
 *
 * @internal
 */
export const surrenderCommand = defineCommand('surrender', {}, (world, player) => surrender(world, player))

/**
 * A player asks for the game to be paused, one of their pauses (see `askPause`): whoever runs it pauses it
 *
 * @internal
 */
export const pauseCommand = defineCommand('pause', {}, (world, player) => askPause(world, player))

/**
 * A player's own screen says something of its camera (see `cameraFor`): being a command, a replay has it. A seat that
 * names another's (`seat`) is refused
 *
 * @internal
 */
export const cameraCommand = defineCommand('camera', cameraCommandFields, cameraCommanded)

/**
 * A player's screen says a cinematic the rules played on it is over, and how (see `cinematic`'s `wait`): sent by the
 * client as the cinematic ends, so that the rules hear it in the same tick on every machine and in a replay
 *
 * @internal
 */
export const cinematicCommand = defineCommand('cinematic', { cinematic: string, outcome: oneOf(...CINEMATIC_OUTCOMES) }, (world, player, command) =>
	cinematicEnded(world, player, command.cinematic, command.outcome)
)

/**
 * A player's screen says which answer of a cinematic's choice they picked (C3): heard by the rules in the same tick on
 * every machine and in a replay, as `cinematicChoice`
 *
 * @internal
 */
export const cinematicChoiceCommand = defineCommand(
	'cinematicChoice',
	{ cinematic: string, question: string, choice: string, timedOut: optional(bool) },
	(world, player, command) =>
		cinematicChose(world, { player, cinematic: command.cinematic, question: command.question, choice: command.choice, timedOut: !!command.timedOut })
)

/**
 * The commands the engine knows, which every game has
 *
 * @beta
 */
export const coreCommands = [
	cameraCommand,
	orderCommand,
	smartCommand,
	attackCommand,
	castCommand,
	steerCommand,
	autocastCommand,
	stopCommand,
	trainCommand,
	researchCommand,
	upgradeBuildingCommand,
	cancelTrainCommand,
	rallyCommand,
	cancelConstructionCommand,
	skipLineCommand,
	pingCommand,
	chatCommand,
	giveCommand,
	shareCommand,
	surrenderCommand,
	pauseCommand,
	cinematicCommand,
	cinematicChoiceCommand
] as const

/**
 * The commands a world takes, by who defines them: the engine's (`core`), and each pack's, which adds its own by
 * declaration merging, as the heroes pack does:
 *
 * ```ts
 * declare module '@v12-engine/engine' {
 * 	interface Commands {
 * 		mypack: (typeof myPackCommands)[number]
 * 	}
 * }
 * ```
 *
 * @beta
 */
export interface Commands {
	/** The engine's commands, as a union of their types; a game or pack adds its own by merging into `Commands` */
	core: (typeof coreCommands)[number]
}

/**
 * A command a world takes, as it comes in: its type, who sent it, and its fields. The engine's, and its packs'
 * (`Commands`)
 *
 * @beta
 */
export type Command = CommandOf<Commands[keyof Commands]>

/**
 * Any command on its way in: the engine's own, or a game module's
 *
 * @beta
 */
export type IssuedCommand = (Command | (ModCommand & { player: PlayerId })) & {
	/** The sender's own number for it, told back with how it went (`commandHandled`): what a screen waits on */
	seq?: number
}

/** Type and sender, the part every command has */
const head = object({ type: string, player: id })

/**
 * Checks a command and carries it out. A command that is not what it says it is (an unknown type, a field missing
 * or of the wrong kind, a player that is not in the game) is turned away with `commandRejected`, and changes nothing
 */
export function executeCommand(world: World, raw: unknown): void {
	let def: CommandDef
	let player: PlayerId
	let fields: Checked<Fields>
	let kind: RejectedKind = 'badFields'
	try {
		const { type, player: sender } = head(raw, 'command')
		const found = world.registry.command(type)
		kind = 'unknownType'
		if (!found) throw new Invalid(`there is no command "${type}"`)
		kind = 'noSuchPlayer'
		if (!world.players.has(sender)) throw new Invalid(`there is no player ${sender}`)
		kind = 'badFields'
		def = found
		player = sender
		fields = object(def.fields)(raw, '')
	} catch (error) {
		if (!(error instanceof Invalid)) throw error
		const { type, player, seq } = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>
		const sender = typeof player === 'number' ? player : undefined
		world.events.emit(commandRejectedEvent, { player: sender, type: typeof type === 'string' ? type : undefined, kind, reason: error.message })
		if (sender !== undefined && typeof seq === 'number')
			world.events.emit(commandHandledEvent, { player: sender, seq, refusal: { key: error.message } })
		return
	}
	const seq = (raw as { seq?: unknown }).seq
	// who is out has no say any more
	if (world.player(player).defeated) {
		if (typeof seq === 'number') world.events.emit(commandHandledEvent, { player, seq, refusal: { key: 'defeated' } })
		return
	}
	// what the rules refuse it with as it is carried out, they tell the player: the first of it is the answer
	const handling = { player, refusal: undefined as Message | undefined }
	world.handling = handling
	try {
		def.execute(world, player, fields)
	} catch (error) {
		// what the world says of errors (`World.caught`): it throws, or the command is refused and the tick goes on
		world.caught(error, { kind: 'command', id: def.type, player })
		handling.refusal ??= { key: 'failed' }
	} finally {
		world.handling = undefined
	}
	if (typeof seq === 'number') world.events.emit(commandHandledEvent, { player, seq, refusal: handling.refusal })
}

/** What became of a command: to whoever sent it */
export const toldCommand = replicateEvent(commandHandledEvent, 'command', ({ player, seq, refusal }, view) =>
	player === view.player ? { type: 'command', seq, ...(refusal ? { refusal } : {}) } : undefined
)
