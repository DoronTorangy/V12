import type { EffectType } from '#engine/abilities/effects'
import type { CommandDef } from '#engine/commands'
import type { Component } from '#engine/components'
import type { ListenerDef } from '#engine/events'
import type { HookDef } from '#engine/hooks'
import type { OrderBehavior, SystemDef } from '#engine/registry'
import type { StatField } from '#engine/stats'
import type { StatDef } from '#engine/defs'
import type { EventKey } from '#engine/events'
import type { ReplicatedEvent, SnapshotField } from '#engine/replication'
import type { PlayerId } from '#engine/entity'
import type { GameMap } from '#engine/map'
import type { MapProblem } from '#engine/mapFields'
import type { Registry } from '#engine/registry'
import type { RuleSettings, RuleSettingsInit } from '#engine/rules'
import type { World } from '#engine/world'
import type { TimerDef } from '#engine/timers'

/**
 * A part of the rules a game opts into (`Rules.packs`): commands, orders, systems, hooks and the state it keeps,
 * which a game without it pays nothing for. The engine's heroes, camps and shops are one (`heroesPack`). A game's
 * own lists come after a pack's, so a command, an order, a hook or a system of the same id or name takes its place;
 * `withoutCommands`, `withoutOrders`, `withoutSystems` and `withoutHooks` take one of a pack's out as they do the
 * engine's
 *
 * @beta
 */
export interface GamePack {
	/** Unique among a game's packs: how a game, a mod or the editor asks whether it is on (`hasPack`) */
	id: string
	/** Commands it takes, beside the engine's (`defineCommand`) */
	commands?: CommandDef[]
	/** Orders its units can be given, beside the engine's */
	orders?: OrderBehavior[]
	/** Systems, run with the engine's in the phase each says (see `System`) */
	systems?: SystemDef[]
	/** Its handlers of hooks, after the engine's and before the game's (`defineHook`) */
	hooks?: HookDef[]
	/** Kinds of ability effects it brings (`defineEffect`), beside the engine's: one of the game's of the same type takes its place */
	effects?: EffectType[]
	/** How it reacts to events (`defineListener`) */
	listeners?: ListenerDef[]
	/** The state it keeps on entities, players and the world (`defineComponent`) */
	components?: Component<any>[]
	/** What it sets to go off later (`defineTimer`): listed, so that a save finds them by id */
	timers?: TimerDef[]
	/** The stats it brings, next to the engine's and the game's own (`StatDef`, as `Rules.stats`) */
	stats?: StatDef[]
	/** What it adds to a unit's stats, kept up to date as the engine keeps the rest (`StatField`) */
	statFields?: StatField[]
	/** The events it tells of (`defineEvent`), listed as a game's are */
	events?: EventKey<any>[]
	/** How events of the world of its own are told to the players (`replicateEvent`), after the engine's */
	replications?: ReplicatedEvent[]
	/** Parts of the players' snapshots of its own (`SnapshotField`), after the engine's */
	snapshotFields?: SnapshotField[]
	/** What it adds to the game's report of a player at the end (`Rules.report`), beside the game's own */
	report?(world: World, player: PlayerId): Record<string, unknown>
	/** How a game with it is won, where the game says nothing of its own (`Rules.victory`): the last pack's that says */
	victory?: SystemDef | null
	/**
	 * The rules it changes: handed the game's as they come out (the engine's, the game's over them, the packs' before it),
	 * it gives what it lays over them. A function of them, so that what it says can be made of what was there (the lanes'
	 * supply: none for a minion, the game's own for the rest)
	 */
	settings?(settings: Readonly<RuleSettings>): RuleSettingsInit
	/** What it finds wrong with a map in the editor, beside what the game finds (`MapEditorDef.check`) */
	check?(map: GameMap, registry: Registry): MapProblem[]
	/** The packs it is made to go with, by id: a game with it and without one of them is refused */
	requires?: string[]
	/**
	 * What it was made with, as plain data: what a game's hash names it by, beside its id (`gameHash`), so that one pack
	 * made two ways is two games
	 */
	options?: unknown
}

/**
 * Whether a game has a pack on, by its id: `hasPack(game, HEROES)`, what the editor asks before it shows a hero's
 * fields
 *
 * @beta
 */
export function hasPack(game: { packs?: readonly GamePack[] } | null | undefined, id: string): boolean {
	return !!game?.packs?.some((pack) => pack.id === id)
}
