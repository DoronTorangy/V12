import { defineComponent } from '#engine/components'
import { type CommandDef, defineCommand } from '#engine/commands'
import { commandRejected } from '#engine/engineEvents'
import type { Entity, PlayerId } from '#engine/entity'
import { bool, id, number, oneOf, optional, point, string } from '#engine/fields'
import { defineHook, type HookDef } from '#engine/hooks'
import { createOrder, giveOrder, interrupt } from '#engine/orders/queue'
import type { GamePack } from '#engine/packs/pack'
import type { World } from '#engine/world'

/*
 * The director (campaign plan CI1): a cinematic that changes the game itself, for any player's units, as a film's
 * director does. A cinematic plays on a player's screen, and the rules change only by commands, so that every machine
 * and a replay have the same game: the screen says a cinematic began and ended (`cinematicPlaying`), and while one
 * plays on it, its `director` commands are taken: a unit put down, taken away, killed, put elsewhere, sized, made
 * invulnerable, given to another player, ordered, turned. Outside a cinematic they are turned away and counted
 * (`commandRejected`, `notDirecting`), as a server counts what a player's own client never sends. A game takes them
 * where it says so (`packs: [directorPack()]`)
 */

/**
 * The id of the director pack, the namespace of its commands and components
 *
 * @beta
 */
export const DIRECTOR = 'director'

/**
 * The cinematic playing on each player's screen, by its id, as their screen said (`cinematicPlaying`): whose
 * director's commands are taken
 *
 * @beta
 */
export const directing = defineComponent<Record<number, string>>({ id: 'director.playing', default: () => ({}) })

/**
 * The units a cinematic made invulnerable (`director` with `invulnerable`): nothing hurts or kills them until it says
 * otherwise
 *
 * @beta
 */
export const directorInvulnerable = defineComponent<true>({ id: 'director.invulnerable' })

/**
 * What a director's command does (`DirectorCommand.action`)
 *
 * @beta
 */
export const DIRECTOR_ACTIONS = ['spawn', 'remove', 'kill', 'teleport', 'scale', 'invulnerable', 'owner', 'order', 'facing'] as const

/**
 * One of the `DIRECTOR_ACTIONS`: what a director's command does
 *
 * @beta
 */
export type DirectorAction = (typeof DIRECTOR_ACTIONS)[number]

/**
 * The orders a director's command gives (`order`): to a spot, or at a unit
 *
 * @beta
 */
export const DIRECTOR_ORDERS = ['move', 'attack', 'attackMove', 'patrol', 'stop', 'hold'] as const

/**
 * A player's screen says a cinematic began on it (`playing: true`, its id) or ended: while one plays there, the
 * director's commands it sends are taken
 *
 * @beta
 */
export const cinematicPlayingCommand = defineCommand('cinematicPlaying', { cinematic: string, playing: bool }, (world, player, command) => {
	// a cinematic the game says its director plays in, where it says; a debug seat's screen (the editor's preview, Play
	// here with cheats) may say any, as it may cheat: the one being made is not in the game's list yet
	const known = directorOptions(world).cinematics
	if (command.playing && known && !known.includes(command.cinematic) && !world.debugPlayers.has(player))
		return refuse(world, player, `"${command.cinematic}" is no cinematic the director plays in (directorPack's cinematics)`)
	const now = { ...world.state(directing) }
	if (command.playing) now[player] = command.cinematic
	else if (now[player] === command.cinematic) delete now[player]
	world.setState(directing, now)
})

/**
 * What a game's director takes (`directorPack(options)`)
 *
 * @beta
 */
export interface DirectorOptions {
	/**
	 * The cinematics it plays in, by id: a screen that says another began is turned away (and counted), so that on a
	 * server a player's own client cannot direct a game with a cinematic made up. Any when left out
	 */
	cinematics?: readonly string[]
}

/** The options the game's director pack was made with */
const directorOptions = (world: World): DirectorOptions =>
	(world.registry.module?.packs?.find((pack) => pack.id === DIRECTOR)?.options as DirectorOptions | undefined) ?? {}

/** Turned away, and counted as what the player's own client never sends */
const refuse = (world: World, player: PlayerId, reason: string) =>
	world.events.emit(commandRejected, { player, type: 'director', kind: 'notDirecting', reason })

/**
 * A cinematic's say over the game (see the top of this file): `action` with what it takes. `unit` is the one it is
 * done to (any player's); `spawn` puts one of `unitType` down for `owner` at `at`, turned to `facing`, named `name` for
 * what comes after it in the cinematic (`world.named`)
 *
 * @beta
 */
export const directorCommand = defineCommand(
	'director',
	{
		cinematic: string,
		action: oneOf(...DIRECTOR_ACTIONS),
		unit: optional(id),
		unitType: optional(string),
		owner: optional(id),
		at: optional(point),
		facing: optional(number),
		scale: optional(number),
		on: optional(bool),
		name: optional(string),
		order: optional(oneOf(...DIRECTOR_ORDERS)),
		target: optional(id)
	},
	(world, player, command) => {
		const playing = world.state(directing)[player]
		if (playing !== command.cinematic) {
			refuse(world, player, playing ? `the cinematic playing is "${playing}", not "${command.cinematic}"` : 'no cinematic plays on their screen')
			return
		}
		const { action } = command
		if (action === 'spawn') {
			if (!command.unitType || !world.registry.units.has(command.unitType))
				return refuse(world, player, `there is no unit type "${command.unitType}"`)
			const owner = command.owner ?? player
			if (!world.players.has(owner)) return refuse(world, player, `there is no player ${owner}`)
			if (!command.at) return refuse(world, player, 'a unit put down needs where (at)')
			world.spawn(command.unitType, owner, command.at, {
				...(command.facing !== undefined && { facing: command.facing }),
				...(command.name && { name: command.name })
			})
			return
		}
		const entity = command.unit === undefined ? undefined : world.get(command.unit)
		if (!entity?.alive) return refuse(world, player, `there is no unit ${command.unit}`)
		act(world, entity, command)
	}
)

/** What a director's command does to a unit there is */
function act(world: World, entity: Entity, command: Parameters<typeof directorCommand.execute>[2]): void {
	switch (command.action) {
		case 'remove':
			world.kill(entity, undefined, false, 'removed')
			break
		case 'kill':
			world.kill(entity)
			break
		case 'teleport':
			if (command.at) world.place(entity, command.at)
			break
		case 'scale':
			if (command.scale !== undefined && command.scale > 0) entity.scale = command.scale
			break
		case 'invulnerable':
			if (command.on === false) entity.remove(directorInvulnerable)
			else entity.set(directorInvulnerable, true)
			break
		case 'owner':
			if (command.owner !== undefined && world.players.has(command.owner)) world.setOwner(entity, command.owner)
			break
		case 'facing':
			if (command.facing !== undefined) entity.facing = command.facing
			break
		case 'order': {
			const kind = command.order ?? 'move'
			const target = command.target === undefined ? undefined : world.get(command.target)
			// stop is a command, not an order type: the unit is interrupted, as stopCommand does
			if (kind === 'stop') {
				interrupt(world, entity)
				break
			}
			const init =
				kind === 'hold'
					? { type: kind }
					: kind === 'attack' && target
						? { type: 'attack', target: target.id }
						: command.at
							? { type: kind === 'attack' ? 'attackMove' : kind, point: command.at }
							: undefined
			if (init) giveOrder(world, entity, createOrder(world, init as never))
			break
		}
	}
}

/** Nothing hurts or kills a unit a cinematic made invulnerable */
const invulnerableHooks: HookDef[] = [
	defineHook({
		hook: 'beforeDamage',
		id: 'director',
		run(_world, damage) {
			if (damage.target.has(directorInvulnerable)) damage.cancelled = true
		}
	}),
	defineHook({
		hook: 'beforeDeath',
		id: 'director',
		run(_world, death) {
			if (death.entity.has(directorInvulnerable) && death.reason !== 'removed') death.cancelled = true
		}
	})
]

/**
 * The director's pack (see the top of this file): its commands, what it keeps, and what keeps a unit it made
 * invulnerable so. `packs: [directorPack()]`, or `directorPack({ cinematics: ['intro'] })` for those alone
 *
 * @beta
 */
export function directorPack(options: DirectorOptions = {}): GamePack {
	return {
		id: DIRECTOR,
		options,
		commands: [cinematicPlayingCommand, directorCommand] as unknown as CommandDef[],
		components: [directing, directorInvulnerable],
		hooks: invulnerableHooks
	}
}
