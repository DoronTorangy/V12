import { defineEffect, effectFilter } from './abilities/effects'
import { areaReach, effectArea, inArea } from './abilities/shapes'
import { defineComponent } from './components'
import type { DamageType, UnitTypeDef } from './defs'
import { deposit, edgeDistance, type Entity, type EntityId } from './entity'
import { defineEvent } from './events'
import { cos, exp, sin } from './exactMath'
import { type FoliageFireRules, foliageFireOf } from './foliage'
import { type Cancellable, defineHook, defineHookType } from './hooks'
import type { MapEnvironment } from './map/look'
import { mapInfo } from './names'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Things that burn, an opt-in pack: trees by default, and any type a game names (a wooden wall, a
 * hut). Apart from the grass's fire (`foliage.ts`): what burns here is an entity, not a cell, and the pack works with
 * no foliage pack at all; where both are on, each may light the other (`FoliageFire.lights`, `lightsFoliage`), as fire
 * passes, not at once: both ways are tried at this pack's turn (its system), each try by a chance of its own, asked of
 * the game, what caught set alight at the end of the turn, and trying nothing before its own next turn. Nothing lights
 * within the call or the event that lit another, so a forest in a meadow burns over seconds, not in one call.
 *
 * What burns carries a component of its own (`onFire`: what kind of burning, from which tick to which, put out when),
 * told to everyone who sees it, which is what its look goes by on the screen; the world keeps the ids of what burns
 * now, in order (`fireList`). A tick looks at those alone: scenery that burns is not woken (`world.wake`), so a forest
 * of thousands of trees costs nothing while nothing burns, and what burns costs what this pack does with it and
 * nothing in every system that looks at every actor. Not a buff: a buff on a tree wakes it, and 2,000 trees woken cost
 * 0.42-0.48 ms a tick before anything of the fire was done (measured).
 */

/**
 * The burning pack's id (`burningPack`), for `hasPack`
 *
 * @beta
 */
export const BURNING = 'burning'

/**
 * How a thing burns (`UnitTypeDef.burns`, `BurningOptions`): for how long, what is left of it, whether its wood is kept,
 * and what kind of burning it is. What a type does not say is the pack's, then what each field says it is when left
 * out. Plain data: the editor writes it
 *
 * @beta
 */
export interface BurnsDef {
	/** Seconds it burns before it is burnt down: 20 when left out */
	seconds?: number
	/**
	 * What is left once it has burnt down: `felled` (it comes down, as a tree a blast brings down: the death's reason is
	 * `felled`), `nothing` (it burns away: the reason is `burnt`), or the id of a unit type put down where it stood (a
	 * charred stump, a heap of ash: the reason `burnt` too). `felled` when left out
	 */
	leaves?: 'felled' | 'nothing' | (string & {})
	/**
	 * Whether what it leaves keeps its wood: a resource left in its place (`leaves` a type with `resource`) holds what
	 * it had left of its own. No when left out, and what is left holds what its type says
	 */
	wood?: boolean
	/**
	 * What kind of burning it is, for the screen (the look's `burning.how`) and its death (`death.how`): `burnt` when
	 * left out. Another word for another kind: a blight that withers it, frost that shatters it
	 */
	how?: string
}

/**
 * How fire passes from a burning thing to what burns about it (`BurningOptions.spread`): how far, how likely, how much
 * the wind decides, how often it tries. It passes to what stands (trees, buildings, a wall): a unit that burns is set
 * alight by a call or an ability alone
 *
 * @beta
 */
export interface BurningSpread {
	/** How far it reaches, edge to edge, in cells: 1.5 when left out */
	reach?: number
	/** How likely a try is to light one thing within reach in still air, 0 to 1: 0.15 when left out */
	chance?: number
	/** How much the wind decides which way it goes (`MapEnvironment.wind`), 0 (not at all) and up: 1 when left out */
	wind?: number
	/** Seconds between a burning thing's tries: 1 when left out */
	every?: number
}

/**
 * What the burning pack is made with (`burningPack`): what burns, how (the defaults of `BurnsDef`, under what a type
 * says), whether fire passes from one thing to the next, what it does to those who stand by, and how much may burn
 *
 * @beta
 */
export interface BurningOptions extends BurnsDef {
	/**
	 * What burns, and how, in code: `true` (as its type and the pack say), a `BurnsDef` over those, or `false`. Where it
	 * says nothing, its type's `burns`; where that says nothing, what can be felled (`fellable`: trees)
	 */
	burns?: (world: World, entity: Entity) => boolean | BurnsDef | undefined
	/** Whether a burning thing lights what burns about it (`BurningSpread`): `true` for the defaults. Never when left out */
	spread?: BurningSpread | boolean
	/**
	 * Damage a second to units on the ground within `damageReach` of a burning thing, by whoever lit it (the first of
	 * those about it, in order of their ids): none when left out. Dealt twice a second, each unit on a turn of its own
	 */
	damage?: number
	/** How far its heat hurts, edge to edge, in cells: 1 when left out */
	damageReach?: number
	/** The type that damage is dealt as: magic when left out */
	damageType?: DamageType
	/** The most things that burn at once: past it, nothing more catches until something has burnt down. 2000 when left out */
	maxBurning?: number
	/**
	 * Whether a burning thing may set alight the grass about it, in a game with the foliage pack too (`foliagePack`):
	 * the cells under it and one cell round, of every layer of that pack, or of those named. No when left out. It
	 * passes as fire does, not at once: once a second while it burns, each cell by a chance of its own (0.2 for a style
	 * of `flammable` 1 in still, dry air, likelier downwind), asked of the game (`foliageIgnite`, `cause: 'burning'`),
	 * under the most that may burn there (`FoliageFire.maxBurning`). What caught is set alight at the end of this pack's
	 * turn, and tries nothing before its own next turn. The other way is that pack's to say (`FoliageFire.lights`)
	 */
	lightsFoliage?: boolean | readonly string[]
}

/**
 * What sets a thing alight: set alight by a call or an ability (`light`), caught from a burning thing about it
 * (`spread`), or from burning grass (`foliage`)
 *
 * @beta
 */
export type BurnCause = 'light' | 'spread' | 'foliage'

/**
 * A thing about to catch fire (the `burnStart` hook): `cancel()` keeps it from catching; `chance` is a handler's to
 * change (a wet grove, a building that does not burn while it is being built). Asked once a try
 *
 * @beta
 */
export interface BurnStart extends Cancellable {
	/** What is about to catch */
	readonly entity: Entity
	/** How it catches */
	readonly cause: BurnCause
	/** The burning thing it catches from, for a spread */
	readonly from?: Entity
	/** The layer of grass of the burning cell it catches from, for one caught from grass (`foliage`) */
	readonly layer?: string
	/** The burning cell it catches from, by its index in that layer, for one caught from grass (`foliage`) */
	readonly cell?: number
	/** Who set alight the fire it is of, where someone did */
	readonly by?: Entity
	/** What kind of burning it is (`BurnsDef.how`) */
	readonly how: string
	/**
	 * How likely it is to catch, 0 to 1: 1 for one set alight, the spread's chance in the wind for one caught from a
	 * burning thing, the grass's for one caught from grass (`FoliageFire.lights`). What a handler leaves it at is held
	 * to 0 to 1 (more than 1 is sure, less than 0 never)
	 */
	chance: number
}

/**
 * Asked before a thing catches fire (`BurnStart`): a handler refuses it or changes its chance. Once for every try:
 * of a call, a spread, or grass burning beside it; so a handler does little
 *
 * @beta
 */
export const burnStart = /* @__PURE__ */ defineHookType<BurnStart>({ id: 'burning.start' })

/**
 * Something caught fire: how, who lit the fire it is of, what kind of burning it is. What a game's rules and its computer
 * players hear; the screens are told by what burns (`onFire`)
 *
 * @beta
 */
export const burnStarted = defineEvent<{ entity: EntityId; cause: BurnCause; how: string; by?: EntityId }>({ id: 'burning.started' })

/**
 * Something burnt down: what kind of burning it was, who lit it, and what it left where it stood (`BurnsDef.leaves`), where
 * it left a thing
 *
 * @beta
 */
export const burnt = defineEvent<{ entity: EntityId; how: string; by?: EntityId; left?: EntityId }>({ id: 'burning.burnt' })

/**
 * Something that burnt was put out (`putOut`, an ability): it stands, charred as far as it burnt
 *
 * @beta
 */
export const burnPutOut = defineEvent<{ entity: EntityId }>({ id: 'burning.putOut' })

/**
 * What burns, as everyone who sees it is told (`onFire`): the kind of burning, the tick it started and the tick it burns
 * down at; `out`, the tick it was put out at, for one that burns no more (charred as far as it came: `(out - since) /
 * (ends - since)`). A screen draws how far it has burnt from these and its own tick, with nothing sent as it goes
 *
 * @beta
 */
export interface FireShown {
	/** What kind of burning it is (`BurnsDef.how`) */
	how: string
	/** The tick it started to burn at: as far back as it had burnt already, for one lit again */
	since: number
	/** The tick it burns down at */
	ends: number
	/** The tick it was put out at, for one that burns no more */
	out?: number
}

/**
 * What burns or burnt and was put out, on the thing itself (`FireShown`): told to everyone who sees it as it is (no
 * part of it one player's, so that what a team remembers of a tree is the same for each of them), kept by a save.
 * `snapshotOf(entity.state, onFire)` on a screen; `isBurning` and `burningOf` in the rules
 *
 * @beta
 */
export const onFire = /* @__PURE__ */ defineComponent<FireShown>({
	id: 'burning',
	replicate: 'everyone',
	same: (a, b) => a.how === b.how && a.since === b.since && a.ends === b.ends && a.out === b.out
})

/**
 * What burns in a world: the ids of the things that burn now, in order, who lit the fire each is of (0 for nobody),
 * and the tick each burns down at: what a tick goes by without looking the thing up, but on its turn
 */
interface FireList {
	ids: number[]
	by: number[]
	ends: number[]
}

/** What burns in a world (`FireList`), kept by a save */
const fireList = /* @__PURE__ */ defineComponent<FireList>({ id: 'burning.list', default: () => ({ ids: [], by: [], ends: [] }) })

/** What `BurnsDef` says, each as it is when left out */
type Burns = Required<Omit<BurnsDef, 'leaves'>> & { leaves: string }

/** The air over the map as its environment says (`MapEnvironment.wind`): the wind's way on the ground and strength */
interface Air {
	/** The environment it was worked out of: another (`world.setEnvironment`) works it out again */
	of: MapEnvironment | undefined
	/** How strong the wind is, 0 (still) to 1 (a gale) */
	strength: number
	/** Downwind on the ground, along x and z */
	x: number
	z: number
}

/** How much a gale makes a try downwind likelier (`BurningSpread.wind` 1, the wind's strength 1: e² ≈ 7.4 times), and upwind less */
const WIND = 2
/** How often a burning thing that tries nothing is looked at, to see it still stands, in seconds */
const LOOK_EVERY = 1
/** How often who stands by a burning thing is hurt (`BurningOptions.damage`), in seconds */
const SCORCH_EVERY = 0.5
/**
 * How likely a burning cell of grass is to light a thing that burns on it or beside it at one of its tries (four a
 * second, `FoliageFire.every`, `FoliageFire.lights`): of grass of `fuel` 1, in still air and dry. A tree a front
 * reaches, three or four cells about it burning, catches in a second or two, seldom in the first tick
 */
const FROM_GRASS = 0.05

/** Where the pack keeps its rules, on the pack, for the calls made on a world of its game */
const RULES = Symbol('burning rules')

/** The burning pack with its rules beside it */
type BurningPack = GamePack & { [RULES]?: BurningRules }

/**
 * The pack's rules: its settings, and what a tick and the calls do with a world's `fireList` and `onFire`. One a pack,
 * for every world of its game: what it keeps of a world is scratch, emptied as each call ends
 */
class BurningRules {
	/** What burns, as the pack was told, before its type is asked */
	readonly decides: BurningOptions['burns']
	/** The defaults of `BurnsDef` */
	readonly base: Burns
	/** Whether fire passes from one thing to the next, and how: none for never */
	readonly spread: Required<BurningSpread> | undefined
	/** Damage a second to who stands by */
	readonly damage: number
	/** How far that reaches */
	readonly damageReach: number
	/** The type it is dealt as */
	readonly damageType: DamageType
	/** The most that burns at once */
	readonly maxBurning: number
	/** Whether what burns tries the grass about it: the layers named, or every layer of the foliage pack (`true`) */
	readonly lightsFoliage: boolean | readonly string[]
	/** The system that runs it */
	readonly system: System
	/** The air as last worked out (`airOf`) */
	private air: Air | undefined
	/** How each type burns where the game decides nothing in code, by its definition: null for one that does not */
	private readonly typed = new WeakMap<UnitTypeDef, Burns | null>()
	/** Scratch of a call: what a search found */
	private readonly found: Entity[] = []
	/** Scratch of a call: what of it may catch, or be hurt, in order of their ids */
	private readonly near: Entity[] = []
	/** Scratch of a tick: what caught in it, how, and who lit the fire it caught from */
	private readonly fresh: { entity: Entity; by: number; cause: BurnCause }[] = []
	/** Scratch of a tick: the cells of grass that caught from what burns in it (`lightsFoliage`), by layer, cell and whose */
	private readonly grassCaught = { layers: [] as number[], cells: [] as number[], by: [] as number[], keys: new Set<number>() }
	/** The link to the grass of each game seen, by its packs: none where neither way is on, or the game has no grass that burns */
	private readonly links = new WeakMap<readonly GamePack[], GrassLink | null>()
	/** Scratch of a tick: who is hurt in it, and by whom */
	private readonly hurt: { unit: Entity; by: number }[] = []
	/** The thing being burnt down right now: its death is given its `how` (the `death` hook) */
	ending: { entity: Entity; how: string } | undefined

	constructor(options: BurningOptions) {
		this.decides = options.burns
		this.base = {
			seconds: Math.max(0, options.seconds ?? 20),
			leaves: options.leaves ?? 'felled',
			wood: options.wood ?? false,
			how: options.how ?? 'burnt'
		}
		const spread = options.spread === true ? {} : options.spread || undefined
		this.spread = spread && {
			reach: Math.max(0, spread.reach ?? 1.5),
			chance: Math.min(1, Math.max(0, spread.chance ?? 0.15)),
			wind: Math.max(0, spread.wind ?? 1),
			every: Math.max(0, spread.every ?? 1)
		}
		this.damage = Math.max(0, options.damage ?? 0)
		this.damageReach = Math.max(0, options.damageReach ?? 1)
		this.damageType = options.damageType ?? 'magic'
		this.maxBurning = Math.max(0, Math.floor(options.maxBurning ?? 2000))
		this.lightsFoliage = options.lightsFoliage ?? false
		this.system = {
			name: 'burning',
			phase: 'resolve',
			update: (world) => {
				// nothing was ever set alight, and no grass burns beside what may catch from it: nothing to look at
				const list = world.states.has(fireList) ? world.state(fireList) : undefined
				const grass = this.linkOf(world)
				if (list?.ids.length || (grass?.fromGrass && grass.fire.anyBurning(world))) this.tick(world, list, grass)
			}
		}
	}

	/** The link to the grass of a world's game (`GrassLink`): none where neither way is on or it has no grass that burns */
	linkOf(world: World): GrassLink | undefined {
		const packs = world.registry.assembly?.rules.packs
		if (!packs) return undefined
		let link = this.links.get(packs)
		if (link === undefined) {
			const fire = foliageFireOf(world)
			const lights = this.lightsFoliage
			const toGrass = !fire
				? []
				: fire.layers.flatMap((layer, l) => (lights === true || (Array.isArray(lights) && lights.includes(layer)) ? [l] : []))
			link = fire && (fire.lights || toGrass.length) ? { fire, toGrass, fromGrass: fire.lights } : null
			this.links.set(packs, link)
		}
		return link ?? undefined
	}

	/** How a thing burns (`Burns`): none for what does not */
	burnsOf(world: World, entity: Entity): Burns | undefined {
		const decided = this.decides?.(world, entity)
		// what its type says alone, worked out once a type: asked of every tree a fire tries
		if (decided === undefined) {
			let typed = this.typed.get(entity.def)
			if (typed === undefined) this.typed.set(entity.def, (typed = this.burnsBy(entity, undefined) ?? null))
			return typed ?? undefined
		}
		return this.burnsBy(entity, decided)
	}

	/** How a thing burns, as the game decided in code (`decided`) over its type, over the pack */
	private burnsBy(entity: Entity, decided: boolean | BurnsDef | undefined): Burns | undefined {
		const own = decided ?? entity.def.burns ?? (entity.def.fellable ? true : undefined)
		if (!own) return undefined
		const def = entity.def.burns
		const typed = typeof def === 'object' ? def : undefined
		const said = typeof own === 'object' ? own : undefined
		return {
			seconds: Math.max(0, said?.seconds ?? typed?.seconds ?? this.base.seconds),
			leaves: said?.leaves ?? typed?.leaves ?? this.base.leaves,
			wood: said?.wood ?? typed?.wood ?? this.base.wood,
			how: said?.how ?? typed?.how ?? this.base.how
		}
	}

	/** The air over the map now (`Air`), worked out again as the map's environment changes */
	airOf(world: World): Air {
		const environment = world.state(mapInfo).environment
		if (this.air && this.air.of === environment) return this.air
		// the client's fields (`MapWind`), which the engine does not name: read as the grass's fire reads them
		const wind = (environment as { wind?: { around?: number; strength?: number } } | undefined)?.wind
		const strength = Math.min(1, Math.max(0, wind?.strength ?? 0))
		const turn = (((wind?.around ?? 0) % 360) * Math.PI) / 180
		// downwind on the ground, as the screens have it: 0 north (towards -z), 90 east (+x)
		return (this.air = { of: environment, strength, x: strength ? sin(turn) : 0, z: strength ? -cos(turn) : 0 })
	}

	/** Whether something with a chance happens: by the world's numbers where it is neither sure nor never */
	happens(world: World, chance: number): boolean {
		return chance >= 1 || (chance > 0 && world.rng.next() < chance)
	}

	/** How many ticks a stretch of seconds is: at least one */
	ticks(world: World, seconds: number): number {
		return Math.max(1, Math.round(seconds / world.dt))
	}

	/**
	 * Sets a thing alight, as `setAlight` says: asked of the game (`burnStart`) at `chance`, once, rolled where it is not
	 * sure, under the most that may burn; started (`start`). Whether it caught
	 */
	light(world: World, entity: Entity, cause: BurnCause, by: number, from: Entity | undefined, chance: number, options: LightOptions = {}): boolean {
		if (!entity.alive || isBurning(entity)) return false
		const burns = this.burnsOf(world, entity)
		if (!burns) return false
		if (world.states.has(fireList) && world.state(fireList).ids.length >= this.maxBurning) return false
		if (world.hooks.has(burnStart)) {
			const asked = world.hooks.run(burnStart, {
				entity,
				cause,
				...(from ? { from } : {}),
				...(by ? { by: world.entities.get(by) } : {}),
				how: options.how ?? burns.how,
				chance,
				cancelled: false
			})
			if (asked.cancelled) return false
			chance = held(asked.chance)
		}
		if (!this.happens(world, chance)) return false
		return this.start(world, entity, cause, by, options)
	}

	/**
	 * A thing catches, asked and rolled already (by `light`, or at a try of a spread or of the grass): set burning for
	 * its time, under the most that may burn, and told (`burnStarted`). Into the list first, then marked (`onFire`):
	 * what is marked is never outside the list, whatever throws (one listed and not marked is dropped at its next
	 * turn). Whether it caught
	 */
	start(world: World, entity: Entity, cause: BurnCause, by: number, options: LightOptions = {}): boolean {
		if (!entity.alive || isBurning(entity)) return false
		const burns = this.burnsOf(world, entity)
		if (!burns) return false
		const list = world.state(fireList)
		if (list.ids.length >= this.maxBurning) return false
		const how = options.how ?? burns.how
		const { tick } = world
		const length = this.ticks(world, options.seconds ?? burns.seconds)
		// lit again where it was put out: on from as far as it had burnt
		const was = entity.get(onFire)
		const done = was?.out !== undefined && was.ends > was.since ? Math.min(1, (was.out - was.since) / (was.ends - was.since)) : 0
		const since = tick - Math.round(done * length)
		const ends = Math.max(tick + 1, since + length)
		insertId(list, entity.id, by, ends)
		entity.set(onFire, { how, since, ends })
		world.events.emit(burnStarted, { entity: entity.id, cause, how, ...(by ? { by } : {}) })
		return true
	}

	/** Puts out a thing that burns: it stands, charred as far as it burnt. Whether it burnt */
	putOut(world: World, entity: Entity): boolean {
		const state = entity.get(onFire)
		if (!state || state.out !== undefined) return false
		entity.set(onFire, { ...state, out: world.tick })
		if (world.states.has(fireList)) removeId(world.state(fireList), entity.id)
		world.events.emit(burnPutOut, { entity: entity.id })
		return true
	}

	/**
	 * A tick: what burns out burns down, what tries its neighbours this tick tries them (things, and the grass about it
	 * once a second where the pack says), burning grass whose turn it is tries what stands beside it
	 * (`FoliageFire.lights`), who stands by is hurt. What caught is set alight at the end, in order (things by their
	 * ids, cells by layer and index), and tries nothing this tick: nothing lights within what lit it
	 */
	tick(world: World, list: FireList | undefined, grass: GrassLink | undefined): void {
		const { tick } = world
		const spread = this.spread
		const stride = spread ? this.ticks(world, spread.every) : 1
		const look = this.ticks(world, LOOK_EVERY)
		const tries = !!spread && spread.chance > 0
		const scorch = this.ticks(world, SCORCH_EVERY)
		const toGrass = grass?.toGrass.length ? grass : undefined
		const fresh = this.fresh
		const hurt = this.hurt
		const caught = this.grassCaught
		fresh.length = 0
		hurt.length = 0
		caught.layers.length = caught.cells.length = caught.by.length = 0
		caught.keys.clear()
		let out: { entity: Entity; by: number }[] | undefined
		if (list?.ids.length) {
			const { ids, by, ends } = list
			let kept = 0
			for (let i = 0; i < ids.length; i++) {
				const id = ids[i]
				const whose = by[i]
				const end = ends[i]
				// looked up on its turns alone (to try those about it, and once a second to see it still stands and to try
				// the grass about it) and as it burns down: the rest of the ticks it is three numbers
				const trying = tries && turnOf(id, stride) === tick % stride
				const looking = turnOf(id, look) === tick % look
				if (end > tick && !trying && !looking) {
					ids[kept] = id
					by[kept] = whose
					ends[kept++] = end
					continue
				}
				const entity = world.entities.get(id)
				const state = entity?.get(onFire)
				// gone by other means (felled, killed, taken away), or put out: out of the list, as it is
				if (!entity || !entity.alive || !state || state.out !== undefined) continue
				if (end <= tick) {
					;(out ??= []).push({ entity, by: whose })
					continue
				}
				ids[kept] = id
				by[kept] = whose
				ends[kept++] = end
				if (trying && ids.length + fresh.length < this.maxBurning) this.tryAround(world, entity, whose, spread!)
				if (toGrass && looking) this.tryGrass(world, entity, whose, toGrass)
			}
			ids.length = kept
			by.length = kept
			ends.length = kept
			// who stands by what burns, each unit on its own turn
			if (this.damage && ids.length) this.scorch(world, list, scorch)
		}
		// the burning grass whose turn it is, at what stands beside it
		if (grass?.fromGrass) this.fromGrass(world, grass.fire, list?.ids.length ?? 0)
		// what caught this tick, in order of their ids, each once: set alight now, to try on from their next turn
		if (fresh.length) {
			fresh.sort((a, b) => a.entity.id - b.entity.id)
			let last = -1
			for (const each of fresh) {
				if (each.entity.id === last) continue
				last = each.entity.id
				this.start(world, each.entity, each.cause, each.by)
			}
			fresh.length = 0
		}
		// the grass that caught from what burns, by layer and cell: lit now, to try on from its next turn
		if (caught.cells.length) {
			grass!.fire.lightCaught(world, caught.layers, caught.cells, caught.by)
			caught.layers.length = caught.cells.length = caught.by.length = 0
			caught.keys.clear()
		}
		// who stood by, hurt once a turn whatever burns about them, in order of their ids
		if (hurt.length) {
			const amount = this.damage * scorch * world.dt
			hurt.sort((a, b) => a.unit.id - b.unit.id)
			let last = -1
			for (const each of hurt) {
				const { unit } = each
				if (unit.id === last || !unit.alive) continue
				last = unit.id
				world.damage(unit, amount, each.by ? world.entities.get(each.by) : undefined, { damageType: this.damageType, tags: ['fire'], how: 'burnt' })
			}
			hurt.length = 0
		}
		if (out) for (const each of out) this.burnDown(world, each.entity, each.by)
	}

	/**
	 * A burning thing's try at what burns within its reach (`BurningSpread`): each by the spread's chance, likelier
	 * downwind and less upwind, asked of the game (`burnStart`, once a try) and rolled in order of their ids. Into the
	 * tick's fresh
	 */
	tryAround(world: World, entity: Entity, by: number, spread: Required<BurningSpread>): void {
		const near = this.near
		near.length = 0
		const { x, z } = entity.pos
		for (const other of world.spatial.queryStatic(x, z, spread.reach + entity.def.radius, this.found)) {
			if (other !== entity && other.alive && !other.hidden && !isBurning(other)) near.push(other)
		}
		if (!near.length) return
		near.sort((a, b) => a.id - b.id)
		const air = this.airOf(world)
		const hooked = world.hooks.has(burnStart)
		for (const other of near) {
			if (edgeDistance(entity, other) > spread.reach) continue
			const burns = this.burnsOf(world, other)
			if (!burns) continue
			let chance = spread.chance
			if (air.strength && spread.wind) {
				const dx = other.pos.x - x
				const dz = other.pos.z - z
				const far = Math.sqrt(dx * dx + dz * dz)
				if (far > 0) chance *= exp((WIND * spread.wind * air.strength * (dx * air.x + dz * air.z)) / far)
			}
			chance = Math.min(1, chance)
			if (hooked) {
				const asked = world.hooks.run(burnStart, {
					entity: other,
					cause: 'spread',
					from: entity,
					...(by ? { by: world.entities.get(by) } : {}),
					how: burns.how,
					chance,
					cancelled: false
				})
				if (asked.cancelled) continue
				chance = held(asked.chance)
			}
			if (this.happens(world, chance)) this.fresh.push({ entity: other, by, cause: 'spread' })
		}
		near.length = 0
	}

	/**
	 * A burning thing's try at the grass under it and one cell round (`lightsFoliage`), once a second: each cell of the
	 * layers it lights that may catch, by the grass's chance (`FoliageFireRules.chanceFrom`: its style, the wet, the
	 * wind by this pack's `wind`), asked of the game (`foliageIgnite`, `burning`, once a try) and rolled, in order of
	 * the layers and the cells. Into the tick's grass caught, as many as the grass has room for
	 */
	tryGrass(world: World, entity: Entity, by: number, link: GrassLink): void {
		const { fire, toGrass } = link
		const caught = this.grassCaught
		let room = fire.room(world) - caught.cells.length
		if (room <= 0) return
		const { width, depth } = world.terrain
		const size = width * depth
		const { x, z, hw, hd } = entity.rect
		const weight = this.spread?.wind ?? 1
		for (const l of toGrass)
			for (let cz = Math.max(Math.floor(z - hd) - 1, 0); cz <= Math.min(Math.ceil(z + hd), depth - 1); cz++)
				for (let cx = Math.max(Math.floor(x - hw) - 1, 0); cx <= Math.min(Math.ceil(x + hw), width - 1); cx++) {
					const cell = cz * width + cx
					const key = l * size + cell
					if (caught.keys.has(key)) continue
					const chance = fire.chanceFrom(world, l, cell, entity.pos.x, entity.pos.z, weight)
					if (!(chance > 0) || !this.happens(world, fire.ask(world, l, cell, 'burning', undefined, by, chance, entity))) continue
					caught.keys.add(key)
					caught.layers.push(l)
					caught.cells.push(cell)
					caught.by.push(by)
					if (--room <= 0) return
				}
	}

	/**
	 * The burning grass whose turn it is this tick (`FoliageFire.every`), at what burns and stands on its cell or one
	 * next to it (`FoliageFire.lights`): each by `FROM_GRASS` and the cell's heat, likelier downwind (by the grass's
	 * `wind`), asked of the game (`burnStart`, `foliage`, once a try) and rolled, cell by cell in order and what stands
	 * by each in order of their ids. Into the tick's fresh, under the most that may burn
	 */
	fromGrass(world: World, fire: FoliageFireRules, burning: number): void {
		if (burning + this.fresh.length >= this.maxBurning) return
		const { width } = world.terrain
		const { grid } = world
		const air = this.airOf(world)
		const weight = fire.wind
		const hooked = world.hooks.has(burnStart)
		const near = this.near
		fire.eachTrying(world, (l, cell, by, heat) => {
			if (burning + this.fresh.length >= this.maxBurning) return
			const cx = cell % width
			const cz = (cell - cx) / width
			const x = cx + 0.5
			const z = cz + 0.5
			near.length = 0
			// what stands on the cell or on one next to it: whatever stands (all but what moves) holds the cells of its
			// footprint (`world.grid`), so the nine cells' holders, each once; nothing looked up where none is
			for (let dz = -1; dz <= 1; dz++)
				for (let dx = -1; dx <= 1; dx++) {
					const id = grid.occupantAt(cx + dx, cz + dz)
					if (id <= 0 || near.some((each) => each.id === id)) continue
					const other = world.entities.get(id)
					if (other && other.alive && !other.hidden && !isBurning(other)) near.push(other)
				}
			if (!near.length) return
			near.sort((a, b) => a.id - b.id)
			for (const other of near) {
				const burns = this.burnsOf(world, other)
				if (!burns) continue
				let chance = FROM_GRASS * heat
				if (air.strength && weight) {
					const dx = other.pos.x - x
					const dz = other.pos.z - z
					const far = Math.sqrt(dx * dx + dz * dz)
					if (far > 0) chance *= exp((WIND * weight * air.strength * (dx * air.x + dz * air.z)) / far)
				}
				chance = Math.min(1, chance)
				if (hooked) {
					const asked = world.hooks.run(burnStart, {
						entity: other,
						cause: 'foliage',
						layer: fire.layers[l],
						cell,
						...(by ? { by: world.entities.get(by) } : {}),
						how: burns.how,
						chance,
						cancelled: false
					})
					if (asked.cancelled) continue
					chance = held(asked.chance)
				}
				if (this.happens(world, chance)) this.fresh.push({ entity: other, by, cause: 'foliage' })
			}
			near.length = 0
		})
	}

	/**
	 * Who stands by what burns, into the tick's hurt: units on the ground, each on its turn (once in `stride` ticks, by a
	 * hash of its id), looked at for something burning within `damageReach` of it; hurt once, by whoever lit the first
	 * of those in order of their ids. Done from the units, of which there are fewer than trees in a forest fire
	 */
	scorch(world: World, list: FireList, stride: number): void {
		const turn = world.tick % stride
		const reach = this.damageReach
		for (const unit of world.units.values()) {
			if (turnOf(unit.id, stride) !== turn) continue
			if (!unit.alive || unit.hidden || unit.flying || unit.def.kind !== 'unit' || unit.def.footprint) continue
			let first: Entity | undefined
			for (const thing of world.spatial.queryStatic(unit.pos.x, unit.pos.z, reach + unit.def.radius, this.found)) {
				if (thing === unit || !isBurning(thing) || (first && first.id < thing.id) || edgeDistance(thing, unit) > reach) continue
				first = thing
			}
			if (!first) continue
			const at = placeOf(list.ids, first.id)
			this.hurt.push({ unit, by: list.ids[at] === first.id ? list.by[at] : 0 })
		}
	}

	/**
	 * A thing burnt down: told (`burnt`), killed as its `leaves` says (`felled`, or `burnt`, its death's `how` the kind of
	 * burning), and what it leaves put down where it stood, with its wood where it keeps it
	 */
	burnDown(world: World, entity: Entity, whose: number): void {
		const state = entity.get(onFire)
		if (!entity.alive || !state) return
		const burns = this.burnsOf(world, entity) ?? this.base
		const by = whose ? world.entities.get(whose) : undefined
		const at = { x: entity.pos.x, z: entity.pos.z }
		const { owner } = entity
		const wood = entity.get(deposit)?.amount
		const leaves = burns.leaves
		this.ending = { entity, how: state.how }
		try {
			world.kill(entity, by, false, leaves === 'felled' ? 'felled' : 'burnt')
		} finally {
			this.ending = undefined
		}
		let left: Entity | undefined
		if (leaves !== 'felled' && leaves !== 'nothing' && world.registry.units.has(leaves)) {
			left = world.spawn(leaves, owner, at)
			const holds = left.get(deposit)
			if (burns.wood && holds && wood !== undefined) holds.amount = wood
		}
		world.events.emit(burnt, { entity: entity.id, how: state.how, ...(whose ? { by: whose } : {}), ...(left ? { left: left.id } : {}) })
	}
}

/** What `setAlight` is told besides who lit it: another kind of burning, another time to burn */
interface LightOptions {
	/** What kind of burning it is (`BurnsDef.how`): its own when left out */
	how?: string
	/** Seconds it burns: its own when left out */
	seconds?: number
}

/** The link to the grass's fire of a game (`lightsFoliage`, `FoliageFire.lights`), where it has grass that burns */
interface GrassLink {
	/** The grass's fire */
	fire: FoliageFireRules
	/** The layers of it, by their index, that what burns lights (`lightsFoliage`): none for none */
	toGrass: number[]
	/** Whether burning grass lights what burns beside it (`FoliageFire.lights`) */
	fromGrass: boolean
}

/** A chance a handler of `burnStart` left, held to 0 to 1 */
const held = (chance: number): number => Math.min(1, Math.max(0, chance || 0))

/**
 * Which tick of every `stride` a burning thing tries those about it on: of a hash of its id, so that a forest's trees
 * take their turns spread over the ticks
 */
const turnOf = (id: number, stride: number): number => (Math.imul(id, 0x9e3779b1) >>> 16) % stride

/** Where an id is, or would go, in a list of ids in order */
function placeOf(ids: readonly number[], id: number): number {
	let low = 0
	let high = ids.length
	while (low < high) {
		const middle = (low + high) >> 1
		if (ids[middle] < id) low = middle + 1
		else high = middle
	}
	return low
}

/** A thing put into what burns, in order of the ids, once, with who lit it and when it burns down */
function insertId(list: FireList, id: number, by: number, ends: number): void {
	const at = placeOf(list.ids, id)
	if (list.ids[at] === id) return
	list.ids.splice(at, 0, id)
	list.by.splice(at, 0, by)
	list.ends.splice(at, 0, ends)
}

/** A thing taken out of what burns, where it is there */
function removeId(list: FireList, id: number): void {
	const at = placeOf(list.ids, id)
	if (list.ids[at] !== id) return
	list.ids.splice(at, 1)
	list.by.splice(at, 1)
	list.ends.splice(at, 1)
}

/** The pack's rules of a world's game: none where it has no burning pack. `what` names the call that asks, which throws then */
function rulesOf(world: World, what: string): BurningRules {
	const pack = world.registry.assembly?.rules.packs?.find((each) => each.id === BURNING) as BurningPack | undefined
	if (!pack) throw new Error(`${what}: the game has no burning pack (burningPack)`)
	return (pack[RULES] ??= new BurningRules(pack.options as BurningOptions))
}

/** The pack's rules of a world's game, where it has the pack */
function rulesIfAny(world: World): BurningRules | undefined {
	const pack = world.registry.assembly?.rules.packs?.find((each) => each.id === BURNING) as BurningPack | undefined
	return pack && (pack[RULES] ??= new BurningRules(pack.options as BurningOptions))
}

/**
 * Sets a thing alight: it burns for its time (`BurnsDef.seconds`), then burns down and leaves what it leaves
 * (`BurnsDef.leaves`). `by`: who lit it, whom its damage and its kill are by; `how`: another kind of burning than its
 * own; `seconds`: another time. The game is asked first (`burnStart`). One that burns already, does not burn, or is
 * past the most that may burn at once (`BurningOptions.maxBurning`) does not catch. One put out before goes on from
 * as far as it had burnt. Whether it caught
 *
 * @beta
 */
export function setAlight(world: World, entity: Entity, options: { by?: Entity; how?: string; seconds?: number } = {}): boolean {
	const { by, ...rest } = options
	return rulesOf(world, 'setAlight').light(world, entity, 'light', by?.id ?? 0, undefined, 1, rest)
}

/**
 * Puts out a thing that burns: it stands, charred as far as it burnt, and may be set alight again. Whether it burnt
 *
 * @beta
 */
export function putOut(world: World, entity: Entity): boolean {
	return rulesOf(world, 'putOut').putOut(world, entity)
}

/**
 * Whether a thing burns now: not one put out, nor one burnt down (or killed by other means while it burnt)
 *
 * @beta
 */
export function isBurning(entity: Entity): boolean {
	if (!entity.alive) return false
	const state = entity.get(onFire)
	return !!state && state.out === undefined
}

/**
 * What the rules know of a thing that burns, or burnt and was put out (`burningOf`)
 *
 * @beta
 */
export interface BurningInfo {
	/** Whether it burns now (`isBurning`): false for one put out, or burnt down */
	burning: boolean
	/** What kind of burning it is (`BurnsDef.how`) */
	how: string
	/** How far it has burnt, 0 (just caught) to 1 (about to burn down) */
	share: number
	/** Seconds it still burns: 0 for one put out, or burnt down */
	left: number
	/** Who set alight the fire it is of, where someone did */
	by?: EntityId
}

/**
 * What the rules know of a thing that burns or burnt (`BurningInfo`): none for one that never caught
 *
 * @beta
 */
export function burningOf(world: World, entity: Entity): BurningInfo | undefined {
	const state = entity.get(onFire)
	if (!state) return undefined
	const now = state.out ?? world.tick
	const length = Math.max(1, state.ends - state.since)
	const burning = isBurning(entity)
	const info: BurningInfo = {
		burning,
		how: state.how,
		share: Math.min(1, Math.max(0, (now - state.since) / length)),
		left: burning ? Math.max(0, state.ends - world.tick) * world.dt : 0
	}
	const list = world.states.has(fireList) ? world.state(fireList) : undefined
	const at = list && state.out === undefined ? placeOf(list.ids, entity.id) : -1
	if (list && at >= 0 && list.ids[at] === entity.id && list.by[at]) info.by = list.by[at]
	return info
}

/** What `burningThings` gives where nothing burns */
const NONE: readonly EntityId[] = Object.freeze([])

/**
 * The ids of what burns now, in order: for a game's rules and its computer players (one killed by other means, a
 * catapult's blast, is taken out within a second). Not to be kept or changed: the pack's own list
 *
 * @beta
 */
export function burningThings(world: World): readonly EntityId[] {
	rulesOf(world, 'burningThings')
	return world.states.has(fireList) ? world.state(fireList).ids : NONE
}

/**
 * Whether a thing burns at all in a world's game (`BurningOptions.burns`, `UnitTypeDef.burns`, trees): false in a game
 * without the burning pack
 *
 * @beta
 */
export function canBurn(world: World, entity: Entity): boolean {
	return !!rulesIfAny(world)?.burnsOf(world, entity)
}

/**
 * The `burn` effect (`EffectTypes.burn`): sets alight what burns where it lands, by the caster (`light`), or puts it
 * out (`putOut`). Over its area (`radius`, `shape`), else the unit it was cast on, else what stands where it landed;
 * of those, what its fields of whom say (`affects`, `kinds`, `tags`, `layers`, `ifBuff`, `only`, `where`, `sort`,
 * `limit`: everything that burns, trees and what is the neutral player's among it, when it says none), and what the
 * game lets it reach (`beforeEffect`)
 */
const burnEffect = /* @__PURE__ */ defineEffect({
	type: 'burn',
	run(context, effect) {
		const { world, caster, target, point } = context
		const rules = rulesOf(world, 'burn effect')
		const area = effectArea(context, effect)
		let things: Entity[]
		if (area) {
			const reach = areaReach(area)
			things = world.spatial
				.query(area.x, area.z, reach, [])
				.filter((thing) => thing.alive && !thing.hidden && inArea(area, thing.pos, thing.def.radius))
		} else if (target) things = [target]
		else
			things = world.spatial.queryStatic(point.x, point.z, 0.5, []).filter((thing) => {
				const { x, z, hw, hd } = thing.rect
				return thing.alive && Math.abs(point.x - x) < hw && Math.abs(point.z - z) < hd
			})
		// what it acts on at all (what burns, or burns now to be put out), then what its fields of whom say of them
		const putting = effect.act === 'putOut'
		things = things.filter((thing) => (putting ? isBurning(thing) : !!rules.burnsOf(world, thing)))
		things = effectFilter(context, effect, things, 'all').sort((a, b) => a.id - b.id)
		for (const thing of things) {
			if (putting) rules.putOut(world, thing)
			else
				rules.light(world, thing, 'light', caster.id, undefined, 1, {
					...(effect.how !== undefined ? { how: effect.how } : {}),
					...(effect.seconds !== undefined ? { seconds: effect.seconds } : {})
				})
		}
	},
	fields: [
		{ path: 'act', kind: 'choice', options: ['light', 'putOut'], hint: 'What it does to what burns where it lands: sets it alight, or puts it out' },
		{ path: 'how', kind: 'text', hint: 'What kind of burning it sets off, for the screen and the death: its own (burnt) when left out' },
		{ path: 'seconds', kind: 'number', min: 0, hint: 'Seconds what it sets alight burns: its own when left out' }
	]
})

/** A death of a thing burnt down given its kind of burning (`DeathEvent.how`): what its look's `death.how` goes by */
const burntDeath = /* @__PURE__ */ defineHook({
	hook: 'death',
	id: 'burning',
	run(world, death) {
		const ending = rulesIfAny(world)?.ending
		if (ending && ending.entity === death.entity) death.how = ending.how
	}
})

/**
 * Things that burn (`BurningOptions`): trees by default (what can be felled), any type that says `burns`
 * (`UnitTypeDef.burns`: a wooden wall, a hut), or what the game decides in code. Set alight by `setAlight`, an ability
 * (`{ type: 'burn', act: 'light' }`), the grass's fire (`FoliageFire.lights`) or one another (`spread`), a thing burns
 * for its seconds and burns down: felled, burnt away, or leaving a thing of its own (a charred stump), with or
 * without its wood. Put out with `putOut`. Its look says what plays on it while it burns (`UnitLook.burning`: fire
 * by default, or a game's own effect for its own kind of burning, `how`). Off unless a game turns it on:
 *
 *     export const rules = { ...myGame, packs: [burningPack({ spread: { chance: 0.2 }, damage: 10 })] }
 *
 * What burns is not woken (`world.wake`): a forest costs nothing a tick while nothing in it burns
 *
 * @beta
 */
export function burningPack(options: BurningOptions = {}): GamePack {
	const rules = new BurningRules(options)
	const pack: BurningPack = {
		id: BURNING,
		options,
		systems: [rules.system],
		hooks: [burntDeath],
		components: [onFire, fireList],
		events: [burnStarted, burnt, burnPutOut],
		effects: [burnEffect],
		[RULES]: rules
	}
	return pack
}
