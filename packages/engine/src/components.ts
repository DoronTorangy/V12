import type { Entity, PlayerId } from './entity'
import type { MapFieldDef } from './mapFields'
import type { Registry } from './registry'
import type { World } from './world'

/*
 * How one of the engine's own parts becomes a component (master plan FD1, done for the shop; OB1 for the inventory
 * (`inventorySlots`) and the harvester (`gathering`); OB2 for a site (`constructionSite`) and what a building makes
 * (`productionQueue`); OB3 for the hero (`heroState`, filed by owner); OB4 follows for the hero rules, a pack):
 *
 * 1. Define it where its rules live (`shopStock` in `items.ts`): `defineComponent<State, Sent>({ id: 'core.<part>', replicate,
 *    snapshot, same, index })`, the snapshot shaped for the screen (`StockInfo[]`, `InventoryInfo`), `same` comparing it
 *    field by field, `index: 'owner'` where a player's own are asked for (heroes), `true` where every one is (shops).
 * 2. The entity's field goes (`Entity.shop`); `spawn` sets the component (`entity.set`); every reader is
 *    `entity.get(component)` (or a reader of the part's: `slotsOf`, `harvesterOf`), every walk `world.index.with(component)`.
 * 3. The snapshot's typed fields go; readers use `snapshotOf(state, component)` (the client's entity a getter over it:
 *    `inventory`, `carries`, `load`). Nothing is kept for the old shape: no alias, no deprecated field.
 * 4. Saves need nothing: an entity's components are saved with it. `checkSave`'s walk of ids reads the component. No
 *    format step for saves made before: the engine and its games are still being made.
 * 5. The index's own set for the part goes (`shopSet`).
 * 6. The HUD and the computer player read the snapshot through `snapshotOf`; the inspector's parts list loses the field.
 * 7. `npm run api -- --local`, the report read; `tick.bench.ts`, `client-frame.bench.ts`, `hud.bench.ts` flat.
 */

/**
 * Components are typed state a game module or a mod keeps where the engine has no field for it: on an entity
 * (`entity.get(key)`), for the whole world (`world.state(key)`) or for each player (`player.state(key)`). The engine's
 * own parts are components too (`core.`: what a shop sells, an illusion's source), so that a game pays for what it uses
 * and nothing else.
 *
 * A component is plain data, so that it goes into a save with the rest of the world (see `saveWorld`): numbers,
 * text, lists and plain objects, with other entities by id. One kept otherwise while the game runs (a `Map`, bytes)
 * says how it is saved and loaded (`save`, `load`), wherever it is held.
 *
 * `T` is what the component holds; `S` is what a player's snapshot carries of it (`snapshot`), `T` itself when it is
 * sent as it is
 *
 * @beta
 */
export interface Component<T, S = T> {
	/** The component's id, which saves and snapshots keep it under */
	readonly id: string
	/**
	 * Where an entity keeps it (`Entity.get`): a number of its own, given as it is defined, the same for every
	 * definition of one id
	 *
	 * @internal
	 */
	readonly slot: number
	/** What it starts as. Needed for world and player state, which is there from the moment it is asked for */
	readonly default?: () => T
	/**
	 * Who gets an entity's component in their snapshot (`EntityState.components`), for a game's view to show:
	 * the player it belongs to, their allies too, or everyone who sees the entity. Nobody when left out
	 */
	readonly replicate?: Audience
	/**
	 * `false` for what is the app's, not the game's rules (where the screen is played from, a tool's own): kept in the
	 * app's saves, but left out of a scenario (`scenarioOfWorld`), which is loaded where only the game is (a test)
	 */
	readonly portable?: boolean
	/**
	 * What a player's snapshot carries of it, worked out for each player told (`replicate`): a part of it, rounded,
	 * or shaped for the screen (a shop's stock with how far the next one is, not the seconds left). A copy of the whole
	 * value when left out. What it returns is plain data; `undefined` sends nothing to that player
	 *
	 * @beta
	 */
	snapshot?(value: T, entity: Entity, view: SnapshotView): S | undefined
	/**
	 * Whether two snapshots of it say the same, for the delta a player is sent (`same`): field by field, as the
	 * component knows its shape. Compared as text (`JSON.stringify`) when left out, which costs with a big value
	 *
	 * @beta
	 */
	same?(a: S, b: S): boolean
	/**
	 * Filed in the world's index (`world.index.with(key)`, always kept), and by owner too (`'owner'`:
	 * `world.index.with(key, player)`) for what a player asks for often (their heroes), so a system goes through what
	 * has the component and nothing else
	 *
	 * @beta
	 */
	readonly index?: boolean | 'owner'
	/**
	 * A field of the map editor's for it: what is placed on a map starts with the component set to what the field says
	 * (`MapObject.data[id]`, under the component's own id), the editor's Inspector shows it for what `for` names, and
	 * the game has it from the moment the world is made, with nothing to copy over in a `mapObject` hook
	 *
	 * @beta
	 */
	readonly field?: ComponentFieldDef
	/**
	 * What an entity starts with of it, as it is made (`World.spawn`), by its type: a building that makes things gets
	 * its queue, a unit that carries its slots. Run for every entity made, the engine's parts first and in their order,
	 * before the `made` hook; what it does not want of an entity, it leaves alone
	 *
	 * @beta
	 */
	readonly onSpawn?: (entity: Entity, world: World) => void
	/**
	 * What is called off of it as the entity leaves its owner: it dies (before the `death` hook), or is given to
	 * another (`World.setOwner`). Run for an entity that has it
	 *
	 * @beta
	 */
	readonly onLeave?: (entity: Entity, world: World) => void
	/**
	 * Whether a structure that has it stands open now, in nobody's way (a gate opened): what puts the world back from a
	 * save leaves it out of the ways as it was. The part that opens and shuts it takes it out and puts it back as it
	 * goes (`World.nav`). Run for an entity that has it
	 *
	 * @beta
	 */
	passable?(value: T, entity: Entity): boolean
	/**
	 * What a save keeps of it, where that is not its value as it is (plain data: numbers, text, lists, plain objects): a
	 * `Map` as its entries, an effect as where it is in its ability, bytes kept for speed as the record a save has always
	 * had. Its value as it is when left out, which has to be plain data then. For each of its holders: an entity, the
	 * world (`world.state`) and a player (`player.state`)
	 *
	 * @beta
	 */
	save?(value: T, world: World): unknown
	/**
	 * It again, of what `save` gave, as a save is loaded: the save's value as it is when left out. Given a copy of the
	 * save's, its own to keep or change
	 *
	 * @beta
	 */
	load?(saved: unknown, registry: Registry): T
	/**
	 * The ids of the game's definitions a save of it names (of what `save` gave, or its value): what a save is checked
	 * for before a world is made of it, so that one naming what the game no longer has is refused all at once, saying
	 * what (`SaveMissing`)
	 *
	 * @beta
	 */
	refs?(saved: unknown): SavedRefs
}

/**
 * The ids of the game's definitions a component's saved value names, by kind (`Component.refs`)
 *
 * @beta
 */
export interface SavedRefs {
	/** Ids of unit types the saved value names */
	units?: readonly string[]
	/** Ids of abilities the saved value names */
	abilities?: readonly string[]
	/** Ids of buffs the saved value names */
	buffs?: readonly string[]
	/** Ids of items the saved value names */
	items?: readonly string[]
	/** Ids of upgrades the saved value names */
	upgrades?: readonly string[]
}

/**
 * Who a part of a snapshot is for: the owner alone, the owner and allies, or everyone
 *
 * @beta
 */
export type Audience = 'owner' | 'allies' | 'everyone'

/**
 * A map field of a component's: as a game's own field on a map (`MapFieldDef`), its id the component's
 *
 * @beta
 */
export type ComponentFieldDef = Omit<MapFieldDef, 'id'>

/**
 * Who a snapshot is being made for, as a component shapes its part of it
 *
 * @beta
 */
export interface SnapshotView {
	/** The world the snapshot is made from */
	readonly world: World
	/** The player it is made for; `undefined` for an observer */
	readonly player: PlayerId | undefined
	/** Whether the entity is the player's own */
	readonly own: boolean
	/** Whether the entity's owner is the player, or an ally of theirs (an observer is everyone's) */
	readonly ally: boolean
	/** Whether the snapshot is for an observer, who has no player */
	readonly observer: boolean
	/** Whether the player's team can see another entity right now (`SessionView.knows`): what else of it the part may name */
	readonly knows: (entity: Entity) => boolean
	/** Whether an owner is the player or an ally of theirs (`SessionView.isAlly`) */
	readonly isAlly: (owner: PlayerId) => boolean
	/** Whether the player's team sees a spot of the map right now (`SessionView.sees`) */
	readonly sees: (x: number, z: number) => boolean
}

/**
 * What `defineComponent` takes: everything of a component but its id
 *
 * @beta
 */
export type ComponentOptions<T, S = T> = Omit<Component<T, S>, 'id' | 'slot'>

/**
 * Each component's number by its id (`slot`): the code's, one id one number in a process, so that a module loaded
 * again (a dev server's) reads what its world holds of it, and `entity.get` is one load. Numbers and nothing else: a
 * world finds its game's components in its registry (`Registry.component`), which lists the engine's own and the
 * game's (`Rules.components`), and nothing of another game of the process
 */
const slots = new Map<string, number>()

/**
 * A typed key for state of a game's own: `const wave = defineComponent<WaveState>({ id: 'td.waves', default: () => ... })`.
 * Give it a prefix of the game's or the mod's: the engine's own are `core.`. A game lists its own
 * (`Rules.components`), and its world finds them by id in its registry: another game of the process may have one
 * of the same id, and a module loaded again (as a dev server does) defines it again.
 *
 * With `snapshot` and `same` the component shapes what players are sent of it and how a change is found; with `index`
 * it is filed for systems to go through; with `field` the map editor sets it
 *
 * @public
 */
export function defineComponent<T, S = T>(def: { id: string } & ComponentOptions<T, S>): Component<T, S> {
	const { id, ...options } = def
	// every field there, in one order, whatever the options say: every component one shape, so that reading its id (as
	// `entity.get` does, many times a tick, with every kind of component) is one load and not a search through shapes
	let slot = slots.get(id)
	if (slot === undefined) slots.set(id, (slot = slots.size))
	const component: Component<T, S> = {
		id,
		slot,
		default: undefined,
		replicate: undefined,
		portable: undefined,
		snapshot: undefined,
		same: undefined,
		index: undefined,
		field: undefined,
		save: undefined,
		load: undefined,
		refs: undefined,
		passable: undefined,
		...options
	}
	return component
}

/**
 * What a snapshot carries of a component, typed: `snapshotOf(entity.state, shopStock)` on a screen, or in a computer
 * player's view. `undefined` when the player was not told it
 *
 * @beta
 */
export function snapshotOf<T, S>(state: { components?: Record<string, unknown> }, component: Component<T, S>): S | undefined {
	return state.components?.[component.id] as S | undefined
}

/**
 * State kept by component, for the world or a player. Asking for one that is not there yet makes it from the
 * component's default
 */
export class StateStore {
	/** By component id. Plain data, or what its component's `save` writes as plain data (`Component.save`) */
	readonly values: Record<string, unknown> = {}

	get<T>(key: Component<T, unknown>): T {
		if (!(key.id in this.values)) {
			if (!key.default) throw new Error(`State "${key.id}" has no default: give it one in defineComponent, or set it first`)
			this.values[key.id] = key.default()
		}
		return this.values[key.id] as T
	}

	set<T>(key: Component<T, unknown>, value: T): void {
		this.values[key.id] = value
	}

	has(key: Component<unknown, unknown>): boolean {
		return key.id in this.values
	}
}
