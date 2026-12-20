import type { UnitTypeDef } from '#engine/defs'
import { Team } from './team'
import type { AiArea } from './area'
import type { AiReport } from './report'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { type AiCondition, evaluate } from './rules'
import type { Squad } from './squads'
import { pair, point, where } from './geometry'

/*
 * Attack groups and waves (AI plan, D2): the classic RTS attack data, made general. The melee player's waves were "the
 * ready units, two more each time": no say in what a wave is made of, when it goes, or where. A game, a map or a
 * mission says it here, as data:
 *
 * - **An attack group** (`AttackGroup`) is what a wave is made of: so many of each unit type or role (`{ footman: 4,
 *   rifleman: 2 }`, `{ caster: 1 }`).
 * - **A wave** (`AttackWave`) names its group (or gives one in place), and says when it goes (`after` seconds from the
 *   last wave, or from the start for the first; and `when`, a condition: a wave whose condition does not hold when its
 *   turn comes is skipped), how much of the group is enough (`minForces`, a share), how long it gathers at the rally
 *   before it goes (`gatherFor`), whether it goes again (`repeat`: for ever, or so many times), whether it waits for
 *   its team to go together (`together`, C5), and where it goes (`target`: their nearest base, their weakest, an
 *   expansion of theirs, their army as last seen, a place, or a function).
 * - **The waves module** (`waves()`) works on the wave whose turn it is: its group becomes **wants** of the production
 *   plan (B3: the units are trained, and the buildings they need put up, as wants are), and nothing else of the army is
 *   trained meanwhile (the composition left aside: a wave of four footmen and two riflemen trains exactly that); once
 *   enough of it stands idle in the pool and its time has come, it is made a squad (`wave 1`, `wave 2`, …) that
 *   **gathers** at the rally and then **attacks** (C1's tasks), and the next wave's turn begins.
 * - **Without waves** the melee player makes its own, as it always did (`waveSize` growing by two, the nearest base):
 *   the module is there, and idle.
 *
 * The data forms are JSON (a map's file, `MapPlayer.data.ai.waves`; a seat's `AiOptions.waves` and `groups`); the waves
 * as a function (`(ai, index) => wave`) make them as the game goes. What the module remembers (whose turn it is, how many
 * times it went, the waves sent) is plain data in the brain's memory (`BrainMemory.waves`). `{ wave: … }` in a condition
 * (B2) is the index of the wave whose turn it is.
 */

/**
 * What a wave is made of: so many of each unit type (by id) or role (`caster`, a game's own), by name, under a condition
 *
 * @beta
 */
export interface AttackGroup {
	/** Its name: what a wave names it by */
	id: string
	/** So many of each unit type or role: `{ footman: 4, rifleman: 2 }` */
	units: Record<string, number>
	/** Only while this holds: a wave of a group whose condition fails is skipped as its own would be */
	when?: AiCondition
}

/**
 * Where a wave goes: their base nearest home, their weakest (the fewest towers and army seen there), an expansion of
 * theirs, their army as last seen, a place, or a function of the brain
 *
 * @beta
 */
export type WaveTarget = 'nearestBase' | 'weakestBase' | 'expansion' | 'army' | Vec2 | ((ai: Brain) => Vec2 | undefined)

/**
 * One wave (the classic attack wave): its group, when it goes, how much of it is enough, how long it gathers, whether it
 * goes again, together or not, and where to
 *
 * @beta
 */
export interface AttackWave {
	/** Its group: a group's name (`WavesOptions.groups`), or the units in place (`{ footman: 4 }`) */
	group: string | Record<string, number>
	/** Seconds after the wave before it (after the start, for the first) before it may go: 0 when left out */
	after?: number
	/** The share of its group that is enough to go with, 0 to 1: all of it when left out */
	minForces?: number
	/** Seconds it gathers at the rally before it goes, whoever is late: 15 when left out */
	gatherFor?: number
	/** Whether it goes again once sent: `true` for ever, a number for so many times in all. Once when left out */
	repeat?: boolean | number
	/** Only when this holds as its turn comes: a wave whose condition fails is skipped */
	when?: AiCondition
	/** Whether it waits for its team's attack together (`TeamOptions.together`, C5) */
	together?: boolean
	/** Where it goes: their base nearest home when left out */
	target?: WaveTarget
	/** Where it gathers: a place, or a name the map or the rules gave. A little out of home towards the target when left out */
	rally?: Vec2 | string
}

/**
 * How a brain sends its waves (`BrainDef.waves`; the seat's `AiOptions.waves` and `groups`, the data of it, go over)
 *
 * @beta
 */
export interface WavesOptions {
	/** The groups waves are made of, by name */
	groups?: AttackGroup[]
	/** The waves, in order, or a function giving the wave whose turn it is (by its index), none for no more */
	waves?: AttackWave[] | ((ai: Brain, index: number) => AttackWave | undefined)
	/** Whether a wave's group is trained (wants of the production plan): yes when left out. No for units that are given (a lanes game) */
	train?: boolean
	/** How important a wave's units are to the purse, as wants: 30 when left out (under a hall, a barracks, a hero) */
	priority?: number
}

/**
 * What the waves module remembers between thinks, as a save keeps it
 *
 * @beta
 */
export interface WavesMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** The index of the wave whose turn it is: the waves sent and skipped before it */
	index: number
	/** Where in the list it is (for a list), and how many times the wave there went */
	entry: number
	/** How many times the wave at the entry has gone */
	went: number
	/** The tick the last wave went at (or was skipped at): what the next one's `after` counts from */
	last: number
	/** The waves sent, the last ten: index, squad, size, target, tick */
	sent: { index: number; squad: string; size: number; at: Vec2; tick: number }[]
	/** How many were skipped, their condition failing */
	skipped: number
}

/**
 * The waves as the report shows them (`AiReport.waves`): the wave whose turn it is, its group as it stands, when it may go;
 * the waves sent
 *
 * @beta
 */
export interface WavesReport {
	/** The index of the wave whose turn it is */
	index: number
	/** The wave whose turn it is: its units as free and wanted by type, seconds until it may go, whether it is ready and a status in words */
	current?: { units: Record<string, [free: number, wanted: number]>; in: number; ready: boolean; status: string }
	/** The waves sent, each with its index, squad, size, target and tick */
	sent: { index: number; squad: string; size: number; at: [number, number]; tick: number }[]
	/** How many waves were skipped for a failing condition */
	skipped: number
}

/** How far out of home towards the target a wave gathers, where it is not told */
const RALLY_OUT = 12
/** How many sent waves the memory keeps */
const SENT_KEPT = 10
/** The prefix of the wants of a wave's units, on the build plan */
const WANT = 'waves.'
/** Whose the waves' squads are: their units held by the module until the wave is over */
const OWNER = 'waves'

/**
 * A brain's waves (`ai.waves`): the wave whose turn it is (`current`), what it is made of and how far along, the waves
 * sent. Run by the `waves()` module each think; idle without waves given
 *
 * @internal
 */
export class Waves implements AiArea {
	/** What finds it on a brain (`ai.area(Waves)`): made the first time a module asks for it */
	static readonly id = 'waves'
	/** Makes the waves of a brain; what `ai.area(Waves)` calls the first time a module asks for it */
	static make(ai: Brain): Waves {
		return new Waves(ai)
	}
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'waves'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers the computer player’s waves in a shape this brain does not read: they start afresh'

	/** Whether a `waves()` module is in the brain */
	enabled = false
	private memory: WavesMemory = { v: 1, index: 0, entry: 0, went: 0, last: 0, sent: [], skipped: 0 }
	private moduleOptions: WavesOptions = {}
	private thoughtAt = -1
	private status = 'no waves'

	constructor(
		/** The brain it sends waves for */
		readonly ai: Brain
	) {}

	/**
	 * Puts the `waves()` module's options under the brain's settings; and while it has waves to send, the production
	 * plan's composition is left aside (what is trained is the waves' groups, wanted outright)
	 */
	configure(options: WavesOptions): void {
		this.moduleOptions = options
		this.enabled = true
		const { production } = this.ai.plans
		const before = production.settings.composition
		production.configure({
			composition: ((brain: Brain) => {
				if (brain.area(Waves).active) return {}
				return typeof before === 'function' ? before(brain) : before
			}) as (ai: Brain) => Record<string, number>
		})
	}

	/** How it sends waves: the module's options, the brain's settings over them (`ai.settings.waves`), the groups of both */
	get options(): WavesOptions {
		const settings = this.ai.settings.waves
		const groups = settings?.groups && this.moduleOptions.groups ? [...this.moduleOptions.groups, ...settings.groups] : undefined
		return { ...this.moduleOptions, ...settings, ...(groups && { groups }) }
	}

	/** Whether it was given waves: the module is in the brain, and waves were given it (all sent, or some to go) */
	get given(): boolean {
		return this.enabled && this.options.waves !== undefined
	}

	/** Whether it has waves to send: given waves, and one whose turn it is. The melee player makes its own otherwise */
	get active(): boolean {
		return this.given && this.current() !== undefined
	}

	/** The index of the wave whose turn it is: the waves sent and skipped before it (`{ wave }` in a condition) */
	get index(): number {
		return this.memory.index
	}

	/** The wave whose turn it is: none when there are no (more) waves */
	current(): AttackWave | undefined {
		const { waves } = this.options
		if (!waves) return undefined
		if (typeof waves === 'function') return waves(this.ai, this.memory.index)
		return waves[this.memory.entry]
	}

	/** A wave's group as units by type or role: the group named, or the units given in place. None for a name not given */
	groupOf(wave: AttackWave): AttackGroup | undefined {
		if (typeof wave.group !== 'string') return { id: `wave ${this.memory.index + 1}`, units: wave.group }
		return this.options.groups?.find((group) => group.id === wave.group)
	}

	/**
	 * Whether a unit counts as one of a key of a group: of the type by id where a type has the id, else of the role. A
	 * key that is both (the fixture's `soldier`) is the type: an archer, a soldier by role, is not one of `soldier: 4`
	 */
	private matches(unit: EntityState, key: string): boolean {
		if (this.ai.registry.units.has(key)) return unit.type === key
		return this.ai.view.hasRole(unit, key)
	}

	/** The type trained for a key of a group: the type of that id, or the first of the role it can make */
	private typeFor(key: string): UnitTypeDef | undefined {
		const { registry, view } = this.ai
		if (registry.units.has(key)) return registry.unit(key)
		return view.typesOf(key).find((def) => def.kind === 'unit')
	}

	/** The units free for a wave: in the pool (nothing holds them), idle or on their way to nothing, fighters */
	private free(): EntityState[] {
		return this.ai.squads
			.pool()
			.fighters()
			.where((unit) => unit.own?.order !== 'harvest').items as EntityState[]
	}

	/** For each key of the group, the free units that count as it, at most as many as wanted, each unit once */
	private chosen(group: AttackGroup): Map<string, EntityState[]> {
		const taken = new Set<number>()
		const by = new Map<string, EntityState[]>()
		const free = this.free()
		for (const [key, count] of Object.entries(group.units)) {
			const units: EntityState[] = []
			for (const unit of free) {
				if (units.length >= count) break
				if (taken.has(unit.id) || !this.matches(unit, key)) continue
				taken.add(unit.id)
				units.push(unit)
			}
			by.set(key, units)
		}
		return by
	}

	/** Where a wave goes, as its target says: their base nearest home when it says nothing. None where nothing is known */
	targetOf(wave: AttackWave): Vec2 | undefined {
		const { ai } = this
		const target = wave.target ?? 'nearestBase'
		if (typeof target === 'function') return target(ai)
		if (typeof target === 'object') return point(target)
		const home = ai.view.home()
		const from = home ? point(home) : { x: 0, z: 0 }
		const knows = ai.def.knowledge !== false
		const bases = knows ? ai.knowledge.enemy.bases().filter((base) => !base.gone) : []
		const told = ai.options.enemyBases ?? []
		const nearest = (places: readonly Vec2[]) =>
			places.reduce<Vec2 | undefined>((best, each) => (!best || distSq(each, from) < distSq(best, from) ? each : best), undefined)
		switch (target) {
			case 'army': {
				const army = knows ? ai.knowledge.enemy.armySeen()[0] : undefined
				if (army) return point(army.at)
				break
			}
			case 'expansion': {
				const expansion = nearest(bases.filter((base) => base.expansion).map((base) => base.at))
				if (expansion) return point(expansion)
				break
			}
			case 'weakestBase': {
				// the fewest of their buildings that shoot remembered there, and the least of their strength seen near it
				const threat = ai.view.threat
				let best: { at: Vec2; score: number } | undefined
				for (const base of bases) {
					const score = threat.at(base.at, { remembered: true }).enemy
					if (!best || score < best.score) best = { at: base.at, score }
				}
				if (best) return point(best.at)
				break
			}
		}
		const known = nearest(bases.map((base) => base.at))
		if (known) return point(known)
		return told.length ? point(told[this.memory.index % told.length]) : undefined
	}

	/** Where a wave gathers: the place given (by name or as a point), or a little out of home towards its target */
	rallyOf(wave: AttackWave, target: Vec2 | undefined): Vec2 | undefined {
		const { ai } = this
		if (typeof wave.rally === 'string') {
			const named = ai.view.named(wave.rally)
			return named ? point(named) : undefined
		}
		if (wave.rally) return point(wave.rally)
		const home = ai.view.home()
		if (!home) return undefined
		if (!target) return point(home)
		const dx = target.x - home.x
		const dz = target.z - home.z
		const length = Math.sqrt(dx * dx + dz * dz) || 1
		return { x: home.x + (dx / length) * RALLY_OUT, z: home.z + (dz / length) * RALLY_OUT }
	}

	/**
	 * The think, once a think: the wave whose turn it is skipped where its condition fails; its group wanted of the
	 * production plan; once enough of it is free and its time has come, sent (a squad that gathers, then attacks), the
	 * next wave's turn begun. Without waves, nothing
	 */
	think(): void {
		const { ai } = this
		if (this.thoughtAt === ai.tick) return
		this.thoughtAt = ai.tick
		// the waves that are done (cleared, fallen back, or wiped) let go of: their units back to the pool for the next
		for (const squad of ai.squads.of(OWNER).squads) if (squad.idle) ai.squads.disband(squad, `wave over: ${squad.done ?? 'idle'}`)
		const wave = this.current()
		if (!wave) {
			this.dropWants()
			this.status = this.options.waves ? 'no more waves' : 'no waves'
			return
		}
		const group = this.groupOf(wave)
		if (!group) {
			this.status = `no group "${String(wave.group)}"`
			if (!this.warned) {
				this.warned = true
				ai.log.warn('ai', `a wave names the group "${String(wave.group)}", which no group is: it is skipped`)
			}
			this.next(true)
			return
		}
		if ((wave.when && !evaluate(wave.when, ai)) || (group.when && !evaluate(group.when, ai))) {
			ai.decide(`skips wave ${this.memory.index + 1}: its condition does not hold`, { kind: 'waves' })
			this.next(true)
			return
		}
		const chosen = this.chosen(group)
		if (this.options.train ?? true) this.want(group, chosen)
		const total = Object.values(group.units).reduce((sum, count) => sum + count, 0)
		const have = [...chosen.values()].reduce((sum, units) => sum + units.length, 0)
		const enough = Math.max(1, Math.ceil(total * Math.min(1, Math.max(0, wave.minForces ?? 1))))
		const due = this.memory.last + Math.round((wave.after ?? 0) * ai.session.tickRate)
		if (ai.tick < due) {
			this.status = `waits ${Math.ceil((due - ai.tick) / ai.session.tickRate)} s more (${have} of ${total})`
			return
		}
		if (have < enough) {
			this.status = `builds up: ${have} of ${total}, ${enough} enough`
			return
		}
		const target = this.targetOf(wave)
		if (!target) {
			this.status = 'nowhere to go'
			return
		}
		// with its team, at the time the team's plan says (C5): the plan standing joined (one whose time went by unjoined
		// is too late to join), or a plan proposed; the wave waits for its time
		let plan = wave.together && ai.area(Team).enabled ? ai.area(Team).plan : undefined
		if (wave.together && ai.area(Team).enabled) {
			if (plan && !plan.joined.includes(ai.playerId) && ai.tick >= plan.at) plan = undefined
			if (!plan) plan = ai.area(Team).propose(target)
			else if (!plan.joined.includes(ai.playerId)) ai.area(Team).join()
			if (ai.tick < plan.at) {
				this.status = `waits for its team: goes in ${Math.ceil((plan.at - ai.tick) / ai.session.tickRate)} s`
				return
			}
		}
		this.send(wave, chosen, plan?.target ?? target)
		this.next(false)
	}

	private warned = false

	/** The group's units wanted of the production plan: as many more of each type as the free ones fall short of */
	private want(group: AttackGroup, chosen: Map<string, EntityState[]>): void {
		const { ai } = this
		const keys = new Set<string>()
		for (const [key, count] of Object.entries(group.units)) {
			const type = this.typeFor(key)
			if (!type) continue
			const id = `${WANT}${key}`
			keys.add(id)
			const free = chosen.get(key)?.length ?? 0
			// those it has of the type, less the free ones counted, and the group's: what is out or busy stays out of it. A
			// number, worked out each think: plain data, so that a save keeps the want and a loaded game trains alike
			ai.plans.want({
				id,
				type: type.id,
				count: ai.view.mine.ofType(type.id).length - free + count,
				priority: this.options.priority ?? 30,
				by: `wave ${this.memory.index + 1}`
			})
		}
		for (const want of ai.plans.build.list()) if (want.id?.startsWith(WANT) && !keys.has(want.id)) ai.plans.drop(want.id)
	}

	/** The wants of a wave's units let go of */
	private dropWants(): void {
		const { ai } = this
		for (const want of ai.plans.build.list()) if (want.id?.startsWith(WANT)) ai.plans.drop(want.id)
	}

	/** A wave sent: its units a squad that gathers at the rally, then attacks; said, noted, written down */
	private send(wave: AttackWave, chosen: Map<string, EntityState[]>, target: Vec2): Squad {
		const { ai } = this
		const units = [...chosen.values()].flat()
		const index = this.memory.index + 1
		const name = `wave ${index}`
		const rally = this.rallyOf(wave, target) ?? target
		const squad = ai.squads.make(name, units, { owner: OWNER })
		squad.gather(rally, { minForces: wave.minForces ?? 1, seconds: wave.gatherFor ?? 15, then: { kind: 'attack', data: { at: point(target) } } })
		ai.knowledge.own.attackSent(target, units.length)
		ai.area(Team).say('attacking')
		const sent = { index: this.memory.index, squad: name, size: units.length, at: point(target), tick: ai.tick }
		this.memory.sent.push(sent)
		if (this.memory.sent.length > SENT_KEPT) this.memory.sent.splice(0, this.memory.sent.length - SENT_KEPT)
		const made = [...chosen.entries()].filter(([, each]) => each.length).map(([key, each]) => `${each.length} ${key}`)
		ai.decide(`sends wave ${index}: ${made.join(', ')}, gathering at ${where(rally)} for ${wave.gatherFor ?? 15} s, then at ${where(target)}`, {
			kind: 'waves'
		})
		this.status = `sent ${name}`
		return squad
	}

	/** On to the next wave's turn: the same again where it repeats, else the next of the list */
	private next(skipped: boolean): void {
		const { memory } = this
		const wave = this.current()
		memory.index++
		memory.last = this.ai.tick
		if (skipped) memory.skipped++
		const repeat = skipped ? false : wave?.repeat
		memory.went++
		if (repeat === true || (typeof repeat === 'number' && memory.went < repeat)) return
		memory.entry++
		memory.went = 0
	}

	/** The waves as the report shows them */
	report(): WavesReport {
		const { ai } = this
		const wave = this.enabled ? this.current() : undefined
		const group = wave && this.groupOf(wave)
		const chosen = group ? this.chosen(group) : undefined
		const due = wave ? this.memory.last + Math.round((wave.after ?? 0) * ai.session.tickRate) : 0
		return {
			index: this.memory.index,
			...(wave &&
				group &&
				chosen && {
					current: {
						units: Object.fromEntries(Object.entries(group.units).map(([key, count]) => [key, [chosen.get(key)?.length ?? 0, count]])) as Record<
							string,
							[number, number]
						>,
						in: Math.max(0, Math.ceil((due - ai.tick) / ai.session.tickRate)),
						ready: this.status.startsWith('sent'),
						status: this.status
					}
				}),
			sent: this.memory.sent.map((each) => ({ index: each.index, squad: each.squad, size: each.size, at: pair(each.at), tick: each.tick })),
			skipped: this.memory.skipped
		}
	}

	/** What it remembers, for a save: a copy */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.enabled
	}

	/** Its part of the brain's report */
	reportTo(report: AiReport): void {
		if (this.enabled) report.waves = this.report()
	}

	/** Gives a copy of the waves' memory, for a save of the brain */
	save(): WavesMemory {
		return structuredClone(this.memory)
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as WavesMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		this.memory = {
			v: 1,
			index: given.index ?? 0,
			entry: given.entry ?? 0,
			went: given.went ?? 0,
			last: given.last ?? 0,
			sent: structuredClone(given.sent ?? []),
			skipped: given.skipped ?? 0
		}
		return true
	}
}

/**
 * The waves module: the wave whose turn it is, each think (`ai.waves.think`): its group wanted, sent once enough of it is
 * free and its time has come, gathering at the rally, then attacking. Idle without waves given. With how it sends waves
 * where the brain's definition and the seat's options say nothing (`WavesOptions`)
 *
 * @beta
 */
export const waves = (options: WavesOptions = {}): AiModuleDef =>
	defineModule({ id: 'waves', make: (ai: Brain): AiModule => {
		ai.area(Waves).configure(options)
		return {
			id: 'waves',
			phase: 'act',
			after: ['goals'],
			before: ['squads'],
			think: () => ai.area(Waves).think()
		}
	} })

declare module './area' {
	interface AreaMemories {
		waves?: WavesMemory
	}
}
