/**
 * The melee player as it was before D3 (AI plan), kept here for the comparison the D3 gate asks for (`aiMelee.bench.ts`):
 * one class (`LegacyAi`) doing construction, heroes, production and the army's goals in one turn, seated as a brain of
 * the kit's modules round it (`legacyBrain`). A copy of `packages/engine/src/ai/legacy.ts` as it was deleted, written
 * over the public API, so that the bench can play the old against the new for as long as the comparison is wanted.
 * Nothing new goes here
 */
import { Team, type AiOptions } from '@v12-engine/engine/ai'
import { Micro } from '@v12-engine/engine/ai'
import { Waves } from '@v12-engine/engine/ai'
import { Scouting } from '@v12-engine/engine/ai'
import { Economy } from '@v12-engine/engine/ai'
import {
	availableToPlayer,
	type Cost,
	distSq,
	type EntityState,
	type GameSession,
	type ResourceId,
	type Snapshot,
	type UnitTypeDef,
	type Vec2,
	upgradeOf,
	upgradesOf,
	queueOf,
	heroOfState
} from '@v12-engine/engine'
import {
	type AiModuleDef,
	AiView,
	type Brain,
	type BrainDef,
	consider,
	curve,
	defence,
	defineBrain,
	defineGoal,
	economy,
	flagOf,
	type GoalDef,
	Knowledge,
	micro,
	scouting,
	type Squad,
	type SquadOptions,
	squads,
	team,
	UnitSet,
	waves
} from '@v12-engine/engine/ai'

/** What the old melee player remembered between turns (its memory as it was before it was modules on the kit) */
interface AiMemory {
	enabled: boolean
	waveSize: number
	nextAttack: number
	nextCreeping: number
	attacks: number
	nextDefence?: number
	saving?: number
	scouted?: number[]
	scout?: number
	scoutTo?: number
	focus?: number
	nextFocus?: number
	engaged?: Vec2
	engagedBy?: 'attack' | 'creep'
	saidRetreat?: number
	homeAt?: Vec2
	seen?: Record<string, number>
}

/** How much better a type must answer its rivals' armies than what it can train now, for the building it needs to be put up */
const COUNTER_MARGIN = 1.2

interface Roles {
	worker?: UnitTypeDef
	hall?: UnitTypeDef
	farm?: UnitTypeDef
	/** Buildings that train soldiers */
	barracks: UnitTypeDef[]
	/** Buildings that train heroes */
	altars: UnitTypeDef[]
	/** Buildings that research */
	workshops: UnitTypeDef[]
}

/** What fights: a worker that builds does not, one that only gathers (a ghoul) does */
const isFighter = (def: UnitTypeDef) => def.kind === 'unit' && !!def.attacks?.length && !(def.harvester && def.builds?.length)
const isSoldier = (def: UnitTypeDef) => isFighter(def) && !def.hero
/**
 * How important a hero's price is, held in the purse while it is short: the hall, supply, the barracks, the altar,
 * the answer to their army and another hall go before it (their wants are more important), a workshop, the next tier,
 * a second barracks and the soldiers wait for it
 */
const HERO_PRIORITY = 35

/**
 * A simple opponent: gathers, keeps up its supply, builds an army and sends it over in waves.
 *
 * It plays the way a person does. It sees what its session shows it and acts by sending commands,
 * so it cannot cheat and runs wherever the simulation runs. It finds out what units are for from
 * the game data (who gathers, who trains what), which lets it play any game module built like a melee.
 */
export class LegacyAi {
	/**
	 * Whether it plays: switched off, the whole brain sits still (`Brain.paused`, `world.computers.pause`), its economy
	 * and defence modules too
	 */
	get enabled(): boolean {
		return !this.ai.paused
	}

	set enabled(value: boolean) {
		this.ai.paused = !value
	}

	/** What its units are for, of the view's roles narrowed to what it can reach (`legacyRoles`): the whole game's until it has units */
	private roles: Roles
	/** The view's reach its roles were found for: found again when the view finds its reach anew (a type it could not make) */
	private reach: ReadonlySet<string>
	private readonly firstAttack: number
	private readonly attackEvery: number
	private readonly defendRadius: number
	private waveSize: number
	private nextAttack: number
	private nextCreeping = 30
	private attacks = 0
	private saidRetreat: number | undefined
	private homeAt: Vec2 | undefined
	/**
	 * What it remembers of its rivals and the map, with when (`Knowledge`): the most of each of their types seen at once
	 * (what it trains against), the places it has looked at (the rivals' bases it has seen). The brain's, unless the
	 * brain keeps none: its own then, brought up to date as it thinks
	 */
	readonly knowledge: Knowledge
	/** Whether the knowledge is its own, to bring up to date itself: not the brain's */
	private readonly ownKnowledge: boolean
	/** What it plays through: the commands it sends, the snapshots it sees */
	readonly session: GameSession
	private readonly options: AiOptions

	/** Its reading of the game, as of its last turn (`view`) */
	private reading: AiView
	/** The game's money, what most things cost (`Registry.currency`) */
	private readonly money: ResourceId

	/**
	 * What it remembers between turns, as plain data for a save: its plans for the next attack, the waves it sent,
	 * when it goes creeping, what it saves up for. The times are of the game, so they hold in a game loaded from it
	 */
	save(): AiMemory {
		const { enabled, waveSize, nextAttack, nextCreeping, attacks, saidRetreat, homeAt } = this
		return {
			enabled,
			waveSize,
			nextAttack,
			nextCreeping,
			attacks,
			...(saidRetreat !== undefined && { saidRetreat }),
			...(homeAt !== undefined && { homeAt: { x: homeAt.x, z: homeAt.z } })
		}
	}

	/**
	 * What it is thinking, for the debug tools, besides what the brain's report says (its goals and their scores, what it
	 * knows, its plans and its purse): how hard it plays, its next attack, its roles
	 */
	inspect(): Record<string, unknown> {
		const { roles } = this
		return {
			difficulty: this.ai.profile.difficulty ?? 'normal',
			personality: this.ai.profile.personality ?? 'balanced',
			nextAttack: Math.max(0, Math.round(this.nextAttack - this.time)),
			waveSize: this.waveSize,
			attacks: this.attacks,
			roles: {
				worker: roles.worker?.id,
				hall: roles.hall?.id,
				farm: roles.farm?.id,
				barracks: roles.barracks.map((def) => def.id),
				altars: roles.altars.map((def) => def.id)
			}
		}
	}

	/**
	 * Takes back what `save` gave. A save from before the knowledge has what was seen in it: taken into the knowledge,
	 * the bases seen as places looked at, the types as seen. One from before squads had the army's errand in it: it is
	 * let go of, and the wave or the party out comes to an end as its goal finds no squad out
	 */
	restore(memory: AiMemory): void {
		const {
			seen,
			scouted,
			scout,
			saving: _saving,
			nextDefence: _defence,
			scoutTo: _to,
			engaged: _engaged,
			engagedBy: _by,
			focus: _focus,
			nextFocus: _next,
			...rest
		} = memory
		Object.assign(this, rest)
		this.ai.area(Scouting).adopt(scout)
		for (const [type, count] of Object.entries(seen ?? {})) this.knowledge.enemy.sawType(type, count, 0)
		const bases = this.options.enemyBases ?? []
		for (const i of scouted ?? []) if (bases[i]) this.knowledge.map.look(bases[i], 0)
	}

	/** How much each goal was worth on its last turn, by id (`ai.goals.scores`): what a debug panel shows */
	get scores(): Record<string, number> {
		return this.ai.goals.scores
	}

	/** The goal that scored highest on its last turn (`ai.goals.best`): none when nothing was worth doing */
	get goal(): string | undefined {
		return this.ai.goals.best
	}

	/** What it sees, as of its last turn: its reading of the picture, as sets (`AiView`) */
	get view(): AiView {
		return this.reading
	}

	/** The picture itself, as of its last turn: the snapshot of its seat */
	get snapshot(): Snapshot {
		return this.reading.snapshot
	}

	/** Its units and buildings, as of its last turn */
	get units(): UnitSet {
		return this.reading.mine
	}

	private get mine(): UnitSet {
		return this.reading.mine
	}

	constructor(
		/**
		 * The brain it is the one module of (`legacy`): what it plays through (`session`), what it was seated with
		 * (`options`), its reading of the game, its knowledge, and its goals, which pick what its army does
		 */
		readonly ai: Brain
	) {
		const { session, options } = ai
		this.session = session
		this.options = options
		// its numbers are its settings' (D1, B2): the difficulty, the personality, the seat's own
		const { army = {}, defence = {} } = ai.settings
		this.firstAttack = army.firstAttack ?? 150
		this.attackEvery = army.attackEvery ?? 45
		this.defendRadius = defence.radius ?? 16
		this.waveSize = army.waveSize ?? 6
		this.nextAttack = this.firstAttack
		const { registry } = session
		this.money = registry.currency ?? registry.resources[0]?.id ?? ''
		this.reading = ai.view
		this.ownKnowledge = ai.def.knowledge === false
		this.knowledge = this.ownKnowledge ? new Knowledge({}, session.terrain) : ai.knowledge
		this.reach = this.reading.reachable
		this.roles = this.legacyRoles()
		// its goals (the game's the brain took in itself)
		ai.goals.add(...this.ownGoals)
	}

	/**
	 * Whether it may make a unit type (`key`: its id) or research an upgrade (`upgrade:<id>`) at all, as its race and the
	 * game's `available` hook say (`availableToPlayer`), from what it was last told
	 */
	private mayMake(def: { readonly race?: string }, key: string): boolean {
		const { me } = this.reading
		return availableToPlayer(def, { race: me.race, availability: me.availability }, key)
	}

	/**
	 * What its units are for, as this player has one of each kind: of the view's roles (`roles.ts`: declared by the
	 * game, or inferred), those it has or can reach (`AiView.typesOf`), the first of a kind in the game's own order.
	 * Two races of one game each play their own, not the first of the game's
	 */
	private legacyRoles(): Roles {
		const view = this.reading
		return {
			worker: view.typesOf('worker')[0],
			hall: view.typesOf('hall')[0],
			farm: [...view.typesOf('supply')].sort((a, b) => this.cost(a) - this.cost(b))[0],
			barracks: [...view.typesOf('barracks')],
			altars: [...view.typesOf('altar')],
			workshops: [...view.typesOf('workshop')]
		}
	}

	// ---- reading the snapshot

	private def(entity: EntityState): UnitTypeDef {
		return this.reading.def(entity)
	}

	private get time(): number {
		return this.reading.time
	}

	/** Its own of a type (a keep is a town hall as well), those that stand finished where asked */
	private owned(type: UnitTypeDef | undefined, finishedOnly = false): UnitSet {
		if (!type) return new UnitSet(this.reading)
		const all = this.mine.ofType(type.id)
		return finishedOnly ? all.finished() : all
	}

	/** Whether the player has the buildings something asks for */
	private has(requires: string[] | undefined): boolean {
		return this.reading.has(requires)
	}

	private nearest<T extends { x: number; z: number }>(from: Vec2, candidates: Iterable<T>): T | undefined {
		let best: T | undefined
		let bestDistance = Infinity
		for (const candidate of candidates) {
			const d = distSq(from, candidate)
			if (d < bestDistance) {
				bestDistance = d
				best = candidate
			}
		}
		return best
	}

	private home(): Vec2 | undefined {
		return this.reading.home()
	}

	// ---- acting

	/** What a unit type costs in the game's money */
	private cost(def: UnitTypeDef): number {
		return def.cost?.[this.money] ?? 0
	}

	/** Pays for something out of the brain's purse (`ai.purse`): commands land next tick, and the purse keeps what is promised */
	private spend(price: Cost | undefined): boolean {
		return this.ai.purse.spend(price)
	}

	/** Trains a unit at a building, when it is paid for and there is room: false when not. The production plan's (`ai.plans.production.train`) */
	train(building: EntityState, type: UnitTypeDef): boolean {
		return this.ai.plans.production.train(building, type)
	}

	/**
	 * Sends a worker to build a building near home, or near a place it says (another hall by a mine), no further from it
	 * than `within` (22 when left out), when it is paid for and there is a place: false when not. The brain's build plan
	 * does it (`ai.plans.build.build`): the spot by the type's placement, the builder, the purse
	 */
	build(type: UnitTypeDef, near?: Vec2, within?: number): boolean {
		return this.ai.plans.build.build(type, { ...(near && { near: { x: near.x, z: near.z } }), ...(within !== undefined && { within }), by: 'melee' })
	}

	/**
	 * What it builds, as wants on the brain's build plan (`ai.plans.build`), most important first: a hall where it has
	 * none, a barracks, an altar, the building its best answer to the rivals' armies needs, a workshop, a second barracks
	 * and the next tier of its hall with money to spare; supply is the production plan's, kept ahead of what it trains,
	 * another hall by a free mine the economy's (`ai.economy`, priority 40), towers at a base raided often the defence's. The
	 * plan works out the steps to each (a blacksmith needs a barracks), the spots, the builders and the purse, and
	 * builds anew what is lost. The wants stand (`keep`): they are set again each turn with what it has now in mind
	 */
	private runConstruction(): void {
		const { roles } = this
		const plan = this.ai.plans.build
		const by = 'melee'
		const { hall } = roles
		// where home first stood: a hall lost there is built again there, where it may not move home (Allow Home Changes off)
		const home = this.home()
		if (home && !this.homeAt) this.homeAt = { x: home.x, z: home.z }
		const stays = flagOf(this.ai, 'allowHomeChanges') === false && this.homeAt
		if (hall) plan.want({ id: 'melee.hall', type: hall.id, count: 1, priority: 100, keep: true, by, ...(stays && { near: this.homeAt }) })
		const barracks = roles.barracks[0]
		if (barracks) plan.want({ id: 'melee.barracks', type: barracks.id, count: 1, priority: 80, keep: true, by })
		const altar = roles.altars[0]
		if (altar) plan.want({ id: 'melee.altar', type: altar.id, count: 1, priority: 60, keep: true, by })
		// what answers the rivals' armies best, where it cannot be trained yet: the building it needs (a blacksmith for
		// riflemen against flyers), with a little to spare
		const wanted = this.counterNeeds()
		if (wanted) plan.want({ id: 'melee.counter', type: wanted.id, count: 1, priority: 50, spare: 100, keep: true, by: 'counters' })
		const workshop = roles.workshops[0]
		if (workshop) plan.want({ id: 'melee.workshop', type: workshop.id, count: 1, priority: 30, spare: 150, keep: true, by })
		// the next tier of a hall, once there is an army to speak of
		const tier = this.owned(hall, true).find((each) => upgradesOf(this.def(each)).length && !queueOf(each).length && !upgradeOf(each))
		const next = tier && upgradesOf(this.def(tier))[0]
		if (next)
			plan.want({
				id: 'melee.tier',
				type: next,
				count: () => this.mine.ofType(next).length + 1,
				priority: 20,
				spare: 150,
				keep: true,
				by: 'tier',
				when: () => !!barracks && this.owned(barracks).length > 0
			})
		if (barracks) plan.want({ id: 'melee.barracks2', type: barracks.id, count: 2, priority: 10, spare: 400, keep: true, by })
		plan.think()
	}

	/**
	 * What it trains and researches: the brain's production plan (`ai.plans.production`), which trains towards the
	 * composition (even shares of what it can train, what answers the rivals' armies pulling them about: riflemen
	 * against flyers), the units wanted outright, keeps supply ahead, and researches what its army uses most with
	 * money to spare
	 */
	private runProduction(): void {
		this.ai.plans.production.think()
	}

	/** Revives a fallen hero, and trains the next while it wants more: which, the micro says (`ai.micro.nextHero`); what each learns is the micro's too */
	private runHeroes(): void {
		const { registry } = this.session
		const { me } = this.reading
		const altars = this.roles.altars.flatMap((type) => this.owned(type, true).items)
		const idle = altars.find((altar) => !queueOf(altar).length)
		if (!idle) return
		// what a hero costs is held in the purse while it is short: nothing that can wait is bought meanwhile
		const fallen = me.heroes.find((hero) => !hero.alive && hero.reviving === undefined)
		if (fallen) {
			const price = fallen.reviveCost ?? {}
			if (this.spend(price)) {
				this.ai.send({ type: 'revive', building: idle.id, hero: fallen.id })
				this.ai.decide(`revives its ${fallen.type}`, { kind: 'hero' })
			} else this.ai.purse.reserve('melee.hero', price, HERO_PRIORITY)
			return
		}
		// the second hero can wait until there is an army
		const asked = this.ai.settings.heroes?.most ?? 2
		const most = typeof asked === 'function' ? asked(this.ai) : asked
		const wanted = this.time > 240 ? most : Math.min(1, most)
		if (me.heroes.length >= wanted) return
		const candidates = (this.def(idle).trains ?? []).map((id) => registry.unit(id)).filter((def) => def.hero && this.mayMake(def, def.id))
		const next = this.ai.area(Micro).nextHero(
			candidates,
			me.heroes.map((hero) => hero.type)
		)
		if (!next) return
		if (this.train(idle, next)) this.ai.decide(`trains ${an(next.id)}: hero ${me.heroes.length + 1} of ${wanted}`, { kind: 'hero' })
		else if (next.cost) this.ai.purse.reserve('melee.hero', next.cost, HERO_PRIORITY)
	}

	/**
	 * A building it would put up for a better answer to its rivals' armies: what the best of the soldiers its barracks
	 * train needs, where it answers them better than any it can train now, and its workers can build it. None otherwise
	 */
	private counterNeeds(): UnitTypeDef | undefined {
		const { registry } = this.session
		const builds = new Set(this.roles.worker?.builds ?? [])
		let best: { def: UnitTypeDef; score: number } | undefined
		let ready = 0
		for (const barracks of this.roles.barracks) {
			if (!this.owned(barracks).length) continue
			for (const id of barracks.trains ?? []) {
				const def = registry.unit(id)
				if (!isSoldier(def) || !this.mayMake(def, id)) continue
				const score = this.counters(def)
				if (this.has(def.requires)) ready = Math.max(ready, score)
				else if (score > (best?.score ?? 0)) best = { def, score }
			}
		}
		if (!best || best.score <= ready * COUNTER_MARGIN) return undefined
		// the first thing it lacks that its workers build: by its id, or what provides it
		for (const need of best.def.requires ?? []) {
			if (this.has([need])) continue
			const maker = registry.units.all().find((def) => builds.has(def.id) && (def.id === need || def.provides?.includes(need)))
			if (maker) return maker
		}
		return undefined
	}

	/**
	 * How well a type it can train answers what it has seen of its rivals (`Strength.counterFor`: its strength against
	 * them over its plain strength; one that hits the air against flyers, one whose damage gets through their armour).
	 * 0 where it has seen nothing to answer
	 */
	private counters(def: UnitTypeDef): number {
		const { registry } = this.session
		// the most of each of its rivals' unit types seen at once, as its knowledge keeps them (not creeps, not buildings)
		const seen: Record<string, number> = {}
		for (const [type, { most }] of Object.entries(this.knowledge.enemy.typesSeen())) {
			if (registry.units.has(type) && registry.unit(type).kind === 'unit') seen[type] = most
		}
		if (!Object.keys(seen).length) return 0
		return this.reading.strength.counterFor(seen, [def])[0].score
	}

	/** Its fighters: what is gathering (a ghoul at the trees) is at work, not in the army */
	private armyOf(units: UnitSet): UnitSet {
		return units.fighters().where((entity) => entity.own?.order !== 'harvest')
	}

	/** The fighters no goal holds and with nothing to do: what a wave or a creeping party is made of. Once a turn */
	private ready(): UnitSet {
		return this.ai.cache('legacy.ready', () => this.readyOf(this.ai.goals.pool()))
	}

	private readyOf(units: UnitSet): UnitSet {
		return this.armyOf(units).where((unit) => !unit.own?.order)
	}

	/** Whether its team asks it to join an attack together it has not answered, while its waves wait for the team's (`together`) */
	private invited(): boolean {
		const team = this.ai.area(Team)
		const plan = team.together ? team.plan : undefined
		return !!plan && plan.by !== this.ai.playerId && this.ai.tick < plan.at && !plan.declined.includes(this.ai.playerId)
	}

	/**
	 * Whether it has no mercy (No Mercy, a flag of its profile): the enemy's army as last seen (the last minute) weak
	 * against what it has ready, at the odds the flag says (0.75 for `true`), and it goes before its time
	 */
	private merciless(): boolean {
		const flag = flagOf(this.ai, 'noMercy')
		if (!flag) return false
		const odds = typeof flag === 'number' ? flag : 0.75
		const seen = this.knowledge.enemy.armySeen(60)
		const ready = this.ready()
		if (!ready.length) return false
		const theirs: Record<string, number> = {}
		for (const army of seen) for (const [type, count] of Object.entries(army.types)) theirs[type] = (theirs[type] ?? 0) + count
		return this.reading.strength.odds(ready, theirs) >= odds
	}

	/** Where a wave goes: the rival's building nearest it, in sight or remembered (not a creep's), else a base it was told of */
	private targetFor(wave: UnitSet): Vec2 | undefined {
		const from = wave.centre()
		const known = this.reading.enemies.known().buildings()
		const bases = this.options.enemyBases ?? []
		const near = from && this.nearest(from, known)
		return near ? { x: near.x, z: near.z } : bases.length ? bases[this.attacks % bases.length] : undefined
	}

	/**
	 * A way of its own for a wave (Random Paths, a flag of its profile): by the brain's numbers, straight, or by a place a
	 * third of the way's length to one side or the other of its middle. None for straight, or without the flag
	 */
	private wayOf(squad: Squad, target: Vec2): Vec2 | undefined {
		if (!flagOf(this.ai, 'randomPaths')) return undefined
		const from = squad.centre()
		if (!from) return undefined
		const side = this.ai.rng.int(-1, 1)
		if (side === 0) return undefined
		const dx = target.x - from.x
		const dz = target.z - from.z
		const { width, depth } = this.session.terrain
		const x = (from.x + target.x) / 2 - (dz / 3) * side
		const z = (from.z + target.z) / 2 + (dx / 3) * side
		return { x: Math.min(width - 2, Math.max(2, x)), z: Math.min(depth - 2, Math.max(2, z)) }
	}

	/** Sends a wave: its squad to attack the target, the next wave set, said where it says things */
	private launch(squad: Squad, target: Vec2, together: boolean): void {
		const known = this.reading.enemies.known().buildings()
		const size = squad.length
		const via = this.wayOf(squad, target)
		squad.attack(target, via ? { via } : {})
		this.knowledge.own.attackSent(target, size)
		this.attacks++
		this.waveSize = Math.min(this.waveSize + 2, 24)
		// a slip (its profile's `mistakes`): the next wave sooner than it should, by up to its share of the wait
		const mistakes = this.ai.profile.mistakes ?? 0
		this.nextAttack = this.time + this.attackEvery * (mistakes > 0 ? 1 - mistakes * this.ai.rng.next() : 1)
		this.ai.area(Team).say('attacking')
		this.ai.decide(
			`sends wave ${this.attacks} of ${size} at ${where(target)}${together ? ', together with its team' : known.length ? ', a building of theirs it knows' : ', a base it was told of'}; the next is ${this.waveSize} strong at ${Math.round(this.nextAttack)} s`,
			{ kind: 'army', goal: 'attack' }
		)
	}

	/** The camp its ready units and hero can take near home, when it is time to go creeping */
	private campToTake(ready: Iterable<EntityState>) {
		if (this.time < this.nextCreeping || this.nextAttack - this.time < 40) return undefined
		const party = [...ready]
		const hero = party.find((unit) => heroOfState(unit)?.level)
		const home = this.home()
		if (!hero || !home || party.length < 3) return undefined
		// what the group can take on grows with its size and with the hero
		const strength = party.length * 1.2 + (heroOfState(hero)?.level ?? 1)
		const camps = this.reading.camps().filter((camp) => !camp.cleared && camp.level <= strength && distSq(camp, home) < 70 * 70)
		return this.nearest(home, camps)
	}

	/**
	 * The squad a goal of its sent out (`wave`, `creep`), while it is on its errand: on its way, fighting, or falling back.
	 * None once its task is over, or before it was sent
	 */
	private out(name: 'wave' | 'creep'): Squad | undefined {
		const squad = this.ai.squads.named(name)
		return squad && !squad.idle ? squad : undefined
	}

	/**
	 * How the squads it sends out behave: they fall back from a fight away from home at the odds a wave used to
	 * (the profile's `retreatOdds`, or Groups Flee), and fight on to the last near home; the seat's or the brain's say goes over it
	 */
	private get outward(): SquadOptions {
		return { retreatAt: 0.3, home: this.defendRadius + 6, ...this.ai.squads.defaults }
	}

	/**
	 * The engine's goals for the army (`defineGoal`, picked by `ai.goals`): each scores itself from its considerations
	 * and claims the units it needs, so that several run at once: the wave, the creeping party, and beside them the
	 * defence's (`defend`, C4: `ai.defence`) on the fighters nearest each raid and the scouting's (`scout`, C3:
	 * `ai.scouting`) on one unit. The old constants (defend 1, attack 0.8, creep 0.5, scout 0.3) are the weights. Each
	 * sends what it holds out as a squad (`ai.squads`: `wave`, `creep`; the defence's `defence`, the scouting's `scout`),
	 * whose task
	 * the squads module sees done: orders sent once and watched, regroups on the way, and the fall back home from a fight
	 * that is lost, which was a goal of its own (`retreat`) before squads
	 */
	private readonly ownGoals: GoalDef[] = [
		defineGoal({
			id: 'attack',
			weight: 0.8,
			considerations: [
				// seconds past the time set for the next wave; and once the wave is out, as long as it is. Asked to join an
				// attack together by its team, its time has come too
				consider(
					'its time has come',
					// with waves given (D2), the waves module sends them: this goal stands aside
					() => (this.ai.area(Waves).active ? -1 : this.out('wave') ? 1 : this.invited() || this.merciless() ? 0 : this.time - this.nextAttack),
					curve.step(0)
				),
				consider('the wave is ready', () => (this.out('wave') ? 1 : this.ready().length / this.waveSize), curve.step(1))
			],
			claims: { units: (_ai, available) => this.readyOf(available) },
			run: (_ai, claimed) => {
				const team = this.ai.area(Team)
				// a wave that falls back from a lost fight puts the next one off, as from when it turned
				const out = this.ai.squads.named('wave')
				if (!claimed.first && out?.current?.kind === 'retreat') {
					this.nextAttack = Math.max(this.nextAttack, out.current.since / this.session.tickRate + this.attackEvery)
					if (this.saidRetreat !== out.current.since) {
						this.saidRetreat = out.current.since
						team.say('retreating')
					}
				}
				// a wave waiting for the team's attack together goes at its time, or on its own once the plan is gone
				if (!claimed.first && out?.current?.kind === 'defend' && out.current.data.waiting) {
					const plan = team.plan
					if (plan && plan.joined.includes(this.ai.playerId) && this.ai.tick < plan.at) return
					const target = plan?.target ?? this.targetFor(out.units())
					if (target) this.launch(out, target, !!plan)
					return
				}
				if (!claimed.first) return
				const wave = claimed.units
				const target = this.targetFor(wave)
				if (!target) return
				const squad = this.ai.squads.make('wave', wave, this.outward)
				if (team.together) {
					// the team's plan: proposed where there is none, joined where there is; the wave holds home till its time
					const plan = team.plan && this.ai.tick < team.plan.at ? team.plan : undefined
					if (plan) team.join()
					else team.propose(target)
					squad.defend(wave.centre() ?? target, 12)
					squad.current!.data.waiting = true
					const at = (team.plan?.at ?? this.ai.tick) / this.session.tickRate
					this.ai.decide(`wave ${this.attacks + 1} of ${wave.length} waits to attack together at ${Math.round(at)} s`, {
						kind: 'army',
						goal: 'attack'
					})
					return
				}
				this.launch(squad, target, false)
			}
		}),
		defineGoal({
			id: 'creep',
			weight: 0.5,
			considerations: [consider('a camp to take', () => (this.out('creep') ? 1 : this.campToTake(this.ready()) ? 1 : 0), curve.step(1))],
			claims: { units: (_ai, available) => this.readyOf(available) },
			run: (_ai, claimed) => {
				if (!claimed.first) return
				const camp = this.campToTake(claimed.units)
				if (!camp) return
				this.nextCreeping = this.time + 40
				this.ai.squads.make('creep', claimed.units, this.outward).creep(camp)
				this.ai.decide(`goes creeping at ${where(camp)} with ${claimed.units.length}`, { kind: 'army', goal: 'creep' })
			}
		})
	]

	/**
	 * What the army does: the goals picked (`ai.goals.think`: the engine's and the game's, scored, weighed as the game
	 * says, each given what it claims, each sending a squad). What each squad does once in a fight is the micro's
	 * (`ai.micro`, C2): whom it hits, who steps back, who flees
	 */
	private runArmy(): void {
		this.ai.goals.think()
	}

	/**
	 * Looks at the game and decides what to do. Meant to be called about once a second. `seen` is the view of the picture
	 * to decide on, where the caller has one already (a brain does, once a think: F1 found the melee player taking a
	 * second picture); read from the session's own when left out
	 */
	think(seen?: AiView): void {
		if (!this.enabled) return
		const view = seen ?? new AiView(this.session.snapshot(), this.session, { before: this.reading, roles: this.options.roles })
		if (view.snapshot.outcome !== 'playing') return
		if (!view.player(this.session.playerId)?.own) return
		// what it remembers, brought up to date where it is its own: a brain's is, before its modules think
		if (this.ownKnowledge) this.knowledge.update(view, this.reading)
		this.reading = view
		// the brain's purse is the think's ledger (what builders on their way will pay, what the goals hold, taken off);
		// a picture of its own taking needs the ledger begun for it
		if (seen === undefined) this.ai.purse.begin(view)
		if (this.mine.length === 0) return
		// its roles from what it has: found again when the view found its reach anew (a type it could not make: given
		// one, a race of two)
		if (view.reachable !== this.reach) {
			this.reach = view.reachable
			this.roles = this.legacyRoles()
		}

		// the workers: the economy's (C4), as a step of this turn still (a game that replaced or left it out keeps it so)
		this.step('economy', () => this.ai.area(Economy).think())
		this.ai.area(Economy).done()
		// what the game says to make first holds back what the computer would make of itself, heroes too: the plans
		// follow the order (`ai.plans.follow`), and build and train its items as wants before all others
		let following = false
		this.step('buildOrder', () => (following = this.ai.plans.following))
		// nothing is made before what the money is gathered at, where it needs building first
		if (!this.ai.area(Economy).waiting) {
			if (!following) this.step('heroes', () => this.runHeroes())
			this.step('construction', () => this.runConstruction())
			this.step('production', () => this.runProduction())
		}
		this.step('army', () => this.runArmy())
		// the micro's parts, as steps of this turn still (a game that replaced or left out one keeps it so): done here, or
		// as the game did them, they are not done again when the module's turn comes
		this.step('spells', () => this.ai.area(Micro).spells())
		this.ai.area(Micro).done('spells')
		this.step('items', () => this.ai.area(Micro).items())
		this.ai.area(Micro).done('items')
	}

	/** A part of the turn (the old player's turns were named parts, which a game could once leave out) */
	private step(_name: string, run: () => void): void {
		run()
	}
}

/** A thing as a decision writes it, with its article: `a farm`, `an altar` */
const an = (thing: string) => `${/^[aeiou]/i.test(thing) ? 'an' : 'a'} ${thing}`

/** A point as a decision writes it: `(40, 60)` */
const where = (point: Vec2) => `(${Math.round(point.x)}, ${Math.round(point.z)})`

/**
 * The melee player as a module of a brain (`meleeBrain`): everything `BasicAi` does, as one part of a think. The AI
 * plan takes it apart into the kit's modules (A2–D3); a brain of a game's own can have it beside modules of its own
 * until then. `basic` is the player itself
 *
 * @beta
 */
export const legacy = (): AiModuleDef => (ai) => {
	const basic = new LegacyAi(ai)
	return {
		id: 'legacy',
		version: 1,
		// where it ran among the kit's modules: after the raids were counted and the team's board read, before the rest
		after: ['defence', 'team'],
		before: ['scouting', 'economy', 'waves', 'squads', 'micro'],
		basic,
		// the brain's reading of the game: one picture a think, not two
		think: () => basic.think(ai.view),
		save: () => basic.save(),
		restore: (memory) => basic.restore(memory as AiMemory),
		inspect: () => basic.inspect()
	}
}

/**
 * The engine's melee computer player as a brain: what `seatComputer` seats where a game gives no computer player of its
 * own, and `world.computers.seat` with no brain. It thinks as its profile says (the difficulty's `every`), unless the
 * seat's options say how often
 *
 * @beta
 */
export const legacyBrain: BrainDef = defineBrain({
	id: 'core.meleeLegacy',
	// the raids counted (its goal on the picker before the melee player's), its team's board (the help goal), the melee
	// player, its scouting (a goal), its workers, its waves where given, then its
	// squads seen to (what its goals sent out this think and before), then their fights
	// it thinks as its profile says (the difficulty's `every`), unless the seat says how often
	modules: [defence(), team(), legacy(), scouting(), economy(), waves(), squads(), micro()]
})
