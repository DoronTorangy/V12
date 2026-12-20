import { baseStats } from '#engine/defs'
import type { MeleeSurrenderOptions } from './surrender'
import { Defence } from '../defence'
import { Team } from '../team'
import { Waves } from '../waves'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { type Brain } from '#engine/ai/brain'
import { type AiModule, type AiModuleDef, defineModule, moduleKey } from '#engine/ai/module'
import { consider, curve, defineGoal, type Claimed, type GoalDef } from '#engine/ai/goals'
import type { EnemyBase } from '#engine/ai/knowledge'
import { flagOf } from '#engine/ai/profiles'
import type { Squad, SquadOptions } from '#engine/ai/squads'
import type { Base, UnitSet } from '#engine/ai/view'
import { heroOfState } from '#engine/hero'
import { where } from '../geometry'

/*
 * The melee player's army (AI plan, D3): what its fighters do when nothing is raiding home, as goals on the brain's
 * picker (B1), each scoring itself from what it sees and claiming the units it needs, so that several run at once
 * on different units. Beside them on the picker are the kit's: `defend` (the defence's, C4), `help` (the team's,
 * C5) and `scout` (the scouting's, C3); the fall back home from a lost fight is the squads' (C1), and with waves given
 * as data (D2) the waves module sends those and `attack` stands aside. The goals here:
 *
 * - **attack** (0.8): the wave of its own. Its time comes `firstAttack` seconds in and every `attackEvery` after, or
 *   sooner when their army as last seen is weak against what it has ready (No Mercy) or its team asks it to come
 *   along; it goes once enough fighters stand idle (`waveSize`, two more each wave) **and it is worth going**: a
 *   wave that would lose against their army as last seen (`goOdds`) waits and trains on, up to `waitAtMost`. The
 *   wave is a squad (`wave`) sent at the nearest of their buildings it knows, held while it is out; idle fighters at
 *   home make up what it lost (`reinforce`); once it razed what it went for, it goes on to the next while it is strong
 *   enough (`pressOn`), rather than walking home to wait for the clock; not strong enough, it walks home rather than
 *   stand idle where it razed it. A wave that falls back puts the next one off.
 * - **creep** (0.5): a camp of creeps near home taken by the hero and a few, between waves, for the hero's levels.
 * - **raid** (0.6): their workers hit where their army is not. Their workers as last seen are clustered by their
 *   bases; a base with workers and no army seen near it lately gets a small, fast party (`size`) sent round their
 *   army (`avoid`), which goes for the workers first and falls back early (`retreatAt`). The economy is what a
 *   raid hurts: a mine with no workers brings in nothing.
 * - **harass** (0.5): before the first wave, the hero and a few at their main, for the same reason, while their army
 *   is not seen there.
 * - **expand** (0.7): a few guards at a base past home that has no tower yet, so that a raid on it is met where it
 *   lands and not from across the map; only fighters to spare past a wave go.
 *
 * The weights are what each is worth at its best against the others; a personality's `weights` scale them
 * (`harasser` raids and harasses more, `turtle` less). Every number is an option (`MeleeArmyOptions`, data: the seat's
 * `AiOptions.army` goes over the brain's), every goal can be left out (`false`). What the army remembers (the next
 * wave's time and size, how many went, the last raid) is plain data in the brain's memory, under `melee.army`
 */

/**
 * How the melee player's army goes about its own waves and the goals beside them (`AiSettings.army` over the melee
 * brain's `army(options)`). Data: a save keeps the seat's
 *
 * @beta
 */
export interface MeleeArmyOptions {
	/** Seconds before its first wave: 150 when left out */
	firstAttack?: number
	/** Seconds between two waves: 45 when left out */
	attackEvery?: number
	/** Units in its first wave, each after bringing two more: 6 when left out */
	waveSize?: number
	/**
	 * The odds (`Strength.odds`) of what it has ready against their army as last seen (the last minute) under which a
	 * wave whose time has come waits and trains on rather than go: 0.4 when left out; `false` never waits
	 */
	goOdds?: number | false
	/**
	 * Seconds a wave waits past its time at the most, outmatched or short of its size: then it goes with what it has,
	 * half the wave at the least, where that would hold against what is remembered to reach the target. Twice
	 * `attackEvery` when left out. A wave that could never reach its size (the supply capped) still comes
	 */
	waitAtMost?: number
	/** Whether a wave that razed what it went for goes on to the next of their buildings it knows, while it is strong enough: yes when left out */
	pressOn?: boolean
	/**
	 * Where a wave of its own goes among their buildings it knows of: the `nearest`, or the `weakest` (the one the least
	 * of their strength is remembered to reach: an expansion before a main with towers; the nearest among those alike).
	 * `weakest` when left out
	 */
	target?: 'nearest' | 'weakest'
	/**
	 * Whether a wave of theirs that died at its gate is answered at once with what is ready (half a wave at the least),
	 * their base being empty of it: yes when left out. `counterAfter` is how many of their fighters must have fallen
	 * near its bases in the last twenty seconds (3 when left out)
	 */
	counter?: boolean
	/** How many of their fighters must have fallen near its bases in the last twenty seconds for the counter: 3 when left out */
	counterAfter?: number
	/** The odds against their army as last seen a wave needs to go on: 0.5 when left out */
	pressOdds?: number
	/** Whether idle fighters at home join a wave that is out, making up what it lost: yes when left out */
	reinforce?: boolean
	/**
	 * A strike while their army is away (FJ1): every sighting of their army within `awayFor` seconds (60) stands far
	 * from what a wave would go for (their base, out raiding or creeping or at a base of mine), and what is ready (half
	 * a wave at the least) would hold against what is remembered to reach it at these odds (`odds`, 0.6): the wave goes
	 * before its time. `false` for none
	 */
	strike?: false | { awayFor?: number; odds?: number }
	/** Units more in each wave than the one before: 2 when left out */
	waveGrowth?: number
	/** The most units a wave of its own asks for: 24 when left out */
	waveMax?: number
	/**
	 * Raids on their workers where their army is not (the `raid` goal): how many go (`size`, 3, the fastest), the odds
	 * against what is remembered at the base they need (`odds`, 0.6), seconds between raids (`every`, 60), seconds
	 * their army must not have been seen near the base (`armyAwayFor`, 45), how long ago their workers were seen at
	 * the most (`workersSeenFor`, 120), the odds the raiders fall back at (`retreatAt`, 0.5). `false` for no raids
	 */
	raid?: false | { size?: number; odds?: number; every?: number; armyAwayFor?: number; workersSeenFor?: number; retreatAt?: number }
	/**
	 * Harassing their main before the first wave (the `harass` goal): the party (`size`, 3: the hero and the fastest),
	 * the odds it needs at their base (`odds`, 0.6), seconds between (`every`, 90), the odds it falls back at
	 * (`retreatAt`, 0.5). `false` for none
	 */
	harass?: false | { size?: number; odds?: number; every?: number; retreatAt?: number }
	/**
	 * Guards at a base past home that has no tower yet (the `expand` goal): how many (`guards`, 2), and how many
	 * fighters past a wave must stand idle for any to go (`spare`, 0). `false` for none
	 */
	expand?: false | { guards?: number; spare?: number }
	/**
	 * Creeping (the `creep` goal): seconds between camps (`every`, 40), seconds into the game before the first
	 * (`from`, 30), how far from home a camp may be (`reach`, 70), the fewest in a party (`party`, 3). `false` for none
	 */
	creep?: false | { every?: number; from?: number; reach?: number; party?: number }
	/**
	 * When it gives up (the `melee.surrender` module, `MeleeSurrenderOptions`): once it has no hall, no worker and no
	 * army that could win the game back, for half a minute, when left out; a condition of the game's own (`when`), and
	 * how long it holds first (`after`). `false` plays to the last
	 */
	surrender?: false | MeleeSurrenderOptions
}

/**
 * What the army module remembers between thinks, as a save keeps it (`BrainMemory.modules['melee.army']`)
 *
 * @beta
 */
export interface MeleeArmyMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** Units the next wave of its own asks for */
	waveSize: number
	/** Seconds into the game the next wave's time comes */
	nextAttack: number
	/** Seconds into the game it may go creeping again */
	nextCreeping: number
	/** Waves sent */
	attacks: number
	/** The tick the wave it last said it falls back with turned at: said once a retreat */
	saidRetreat?: number
	/** Seconds into the game the wave began waiting past its time, short of its size or outmatched (`goOdds`): none while it is not */
	waiting?: number
	/** The tick the last raid was sent at */
	raided?: number
	/** The tick the last harassing party was sent at */
	harassed?: number
}

/**
 * The army module, with the army it runs (`MeleeArmy`): what the tests and the debug tools reach (`meleeArmyOf`)
 *
 * @beta
 */
export interface MeleeArmyModule extends AiModule {
	/** The army the module runs */
	army: MeleeArmy
}

/**
 * What finds the melee army's module with its shape (`ai.module(MELEE_ARMY)`)
 *
 * @beta
 */
export const MELEE_ARMY = moduleKey<MeleeArmyModule>('melee.army')

/**
 * The melee brain's army (`MeleeArmy`) of a brain: its waves, numbers and memory, for the tests and the debug tools.
 * Throws for a brain without the `melee.army` module
 *
 * @beta
 */
export function meleeArmyOf(ai: Brain): MeleeArmy {
	const module = ai.module(MELEE_ARMY)
	if (!module?.army) throw new Error(`The brain "${ai.def.id}" has no melee.army module`)
	return module.army
}

/** How near a base what is at it is: their workers at one of their bases, my fighters at one of mine */
const AT_BASE = 30
/** How near a base their army seen counts as there */
const ARMY_NEAR = 36
/** How near a base a guard stands to guard it */
const GUARDING = 16
/** The fewest raiders or harassers a party is sent with */
const PARTY_LEAST = 2
/** Why a wave that razed what it went for and does not go on walks home (its `retreat`'s `why`) */
const RAZED = 'razed'

/**
 * The melee player's army: its waves of its own and the goals beside them (the file's comment), its numbers from its
 * options (`firstAttack`, `attackEvery`, `waveSize`) and the defence's radius, its memory. Made for a brain by
 * the `army()` module; reached as `ai.module(MELEE_ARMY)?.army` (`meleeArmyOf(ai)`)
 *
 * @beta
 */
export class MeleeArmy {
	/** What the army remembers between thinks: wave size, next times and counts */
	readonly memory: MeleeArmyMemory
	/** Seconds into the game the first wave is due */
	readonly firstAttack: number
	/** Seconds between one wave's time and the next */
	readonly attackEvery: number
	/** How far from a base, in cells, the army defends */
	readonly defendRadius: number

	constructor(
		/** The brain it is the army of */
		readonly ai: Brain,
		/** How it goes: the module's options, the brain's settings over them (`ai.settings.army`) */
		readonly options: MeleeArmyOptions
	) {
		// its numbers are its settings' (D1, B2): the difficulty, the personality, the seat's own
		this.firstAttack = options.firstAttack ?? 150
		this.attackEvery = options.attackEvery ?? 45
		this.defendRadius = ai.area(Defence).radius
		this.memory = {
			v: 1,
			waveSize: options.waveSize ?? 6,
			nextAttack: this.firstAttack,
			nextCreeping: (options.creep && options.creep.from) || 30,
			attacks: 0
		}
	}

	private get time(): number {
		return this.ai.time
	}

	/** Its fighters: what is gathering (a ghoul at the trees) is at work, not in the army */
	private armyOf(units: UnitSet): UnitSet {
		return units.fighters().where((entity) => entity.own?.order !== 'harvest')
	}

	/** The fighters no goal holds and with nothing to do: what a wave or a party is made of. Once a think */
	ready(): UnitSet {
		return this.ai.cache('melee.ready', () => this.readyOf(this.ai.goals.pool()))
	}

	private readyOf(units: UnitSet): UnitSet {
		return this.armyOf(units).where((unit) => !unit.own?.order)
	}

	/** Their army as last seen within so many seconds, summed by type: a force to weigh odds against */
	private theirs(seconds: number): Record<string, number> {
		return this.ai.cache(`melee.theirs.${seconds}`, () => {
			const theirs: Record<string, number> = {}
			for (const army of this.ai.knowledge.enemy.armySeen(seconds))
				for (const [type, count] of Object.entries(army.types)) theirs[type] = (theirs[type] ?? 0) + count
			return theirs
		})
	}

	/** The odds of a force of mine against their army as last seen within so many seconds: 1 where none was seen */
	private oddsAgainstTheirs(mine: UnitSet, seconds: number): number {
		if (!mine.length) return 0
		const theirs = this.theirs(seconds)
		if (!Object.keys(theirs).length) return 1
		return this.ai.view.strength.odds(mine, theirs)
	}

	/** The odds of a force of mine against what is remembered to reach a place (towers, their army seen near it), by the square law */
	private oddsAt(mine: Iterable<EntityState>, at: Vec2): number {
		const { view } = this.ai
		const strength = view.strength.sum([...mine])
		if (strength <= 0) return 0
		const theirs = view.threat.at(at, { remembered: true }).enemy
		if (theirs <= 0) return 1
		return (strength * strength) / (strength * strength + theirs * theirs)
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
		const ready = this.ready()
		if (!ready.length) return false
		return this.oddsAgainstTheirs(ready, 60) >= odds
	}

	/**
	 * Whether the wave is worth sending now: what is ready would not lose outright against their army as last seen
	 * (`goOdds`), or it has waited long enough (`waitAtMost`). Nothing seen of their army: worth it
	 */
	private worthGoing(): boolean {
		const goOdds = this.options.goOdds ?? 0.4
		if (goOdds === false) return true
		if (this.oddsAgainstTheirs(this.ready(), 60) >= goOdds) return true
		return this.waitedEnough()
	}

	/**
	 * Whether a wave of theirs just died at its gate (so many of their fighters fallen near its bases in the last twenty
	 * seconds): their base is empty of it, and what is ready goes at once
	 */
	private counterAttack(): boolean {
		if (this.options.counter === false) return false
		return this.ai.cache('melee.counter', () => {
			const { view, knowledge, registry } = this.ai
			const bases = view.bases()
			let fallen = 0
			for (const death of knowledge.events.deaths(20)) {
				if (view.player(death.owner)?.relation !== 'enemy' || !registry.units.has(death.type)) continue
				const def = registry.unit(death.type)
				if (def.kind !== 'unit' || !def.attacks?.length || def.harvester) continue
				if (bases.some((base) => distSq(base.at, death.at) < AT_BASE * AT_BASE)) fallen++
			}
			return fallen >= (this.options.counterAfter ?? 3)
		})
	}

	/**
	 * Whether their army is away from what a wave would go for (`strike`): at least one sighting of it within `awayFor`
	 * seconds (nothing seen says nothing of where it is), every one far from the target and from every base of mine and
	 * every building of my allies' (an army at my gate is the defence's, at an ally's the team's: not a reason to trade
	 * bases), and what is ready (half a wave at the least) would hold against what is remembered to reach the target
	 * (its towers). Once a think
	 */
	private armyAway(): boolean {
		const strike = this.options.strike
		if (strike === false) return false
		return this.ai.cache('melee.strike', () => {
			const { view, knowledge } = this.ai
			if (this.ai.area(Waves).active || this.out('wave')) return false
			const ready = this.ready()
			if (ready.length < Math.max(PARTY_LEAST, Math.ceil(this.memory.waveSize / 2))) return false
			const sightings = knowledge.enemy.armySeen(strike?.awayFor ?? 60).filter((army) => view.player(army.owner)?.relation === 'enemy')
			if (!sightings.length) return false
			const target = this.targetFor(ready.centre())
			if (!target) return false
			const far = ARMY_NEAR * 2
			if (sightings.some((army) => distSq(army.at, target) < far * far)) return false
			// an army at my gate is the defence's, at an ally's the team's: not a reason to trade bases
			const home = this.defendRadius + ARMY_NEAR
			const ours = [...view.bases().map((base) => base.at), ...view.allies.buildings()]
			if (sightings.some((army) => ours.some((at) => distSq(army.at, at) < home * home))) return false
			return this.oddsAt(ready, target) >= (strike?.odds ?? 0.6)
		})
	}

	/** Whether the wave has waited past its time as long as it will (`waitAtMost`): it goes with what it has then */
	private waitedEnough(): boolean {
		const { waiting } = this.memory
		return waiting !== undefined && this.time - waiting >= (this.options.waitAtMost ?? this.attackEvery * 2)
	}

	/**
	 * Whether the wave is ready: as many as it asks for stand idle; or half of them, once it has waited long enough and
	 * they would hold against what is remembered to reach the target (half a wave is not fed to the towers)
	 */
	private waveReady(): boolean {
		const ready = this.ready()
		const { waveSize } = this.memory
		if (ready.length >= waveSize) return true
		if (!(this.waitedEnough() || this.counterAttack() || this.armyAway()) || ready.length < Math.max(PARTY_LEAST, Math.ceil(waveSize / 2)))
			return false
		const goOdds = this.options.goOdds ?? 0.4
		if (goOdds === false) return true
		const target = this.targetFor(ready.centre())
		return !!target && this.oddsAt(ready, target) >= goOdds
	}

	/**
	 * Where a wave goes: of the rival's buildings it knows of (in sight or remembered, not a creep's), the nearest, or
	 * (`target: 'weakest'`) the one the least of their strength is remembered to reach (an expansion before a main with
	 * towers), the nearest among those alike; else a base it was told of
	 */
	private targetFor(from: Vec2 | undefined): Vec2 | undefined {
		const { view } = this.ai
		const known = view.enemies.known().buildings()
		const bases = this.ai.options.enemyBases ?? []
		if (!known.length || !from) return bases.length ? bases[this.memory.attacks % bases.length] : undefined
		if ((this.options.target ?? 'weakest') === 'nearest') {
			const near = known.nearest(from)!
			return { x: near.x, z: near.z }
		}
		let best: { at: Vec2; threat: number; distance: number } | undefined
		for (const building of known) {
			const threat = view.threat.at(building, { remembered: true }).enemy
			const distance = distSq(from, building)
			// alike within a tenth: the nearer; else the least threatened
			const alike = best && Math.abs(threat - best.threat) <= Math.max(threat, best.threat) * 0.1
			if (!best || (alike ? distance < best.distance : threat < best.threat)) best = { at: { x: building.x, z: building.z }, threat, distance }
		}
		return best!.at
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
		const { width, depth } = this.ai.session.terrain
		const x = (from.x + target.x) / 2 - (dz / 3) * side
		const z = (from.z + target.z) / 2 + (dx / 3) * side
		return { x: Math.min(width - 2, Math.max(2, x)), z: Math.min(depth - 2, Math.max(2, z)) }
	}

	/**
	 * How the squads it sends out behave: they fall back from a fight away from home at the odds a wave used to (the
	 * profile's `retreatOdds`, or Groups Flee), fight on to the last near home, and a wave is made up from home
	 * (`reinforce`); the seat's say goes over it
	 */
	private get outward(): SquadOptions {
		return {
			retreatAt: 0.3,
			home: this.defendRadius + 6,
			reinforce: this.options.reinforce ?? true,
			...this.ai.squads.defaults
		}
	}

	/** A party's options: as a wave's, but it falls back sooner and nobody comes after it */
	private party(retreatAt: number): SquadOptions {
		return { ...this.outward, retreatAt, reinforce: false }
	}

	/** Sends a wave: its squad to attack the target, the next wave set, said where it says things */
	private launch(squad: Squad, target: Vec2, together: boolean): void {
		const { ai, memory } = this
		const known = ai.view.enemies.known().buildings()
		const size = squad.length
		const early = this.time < memory.nextAttack
		const counter = early && this.counterAttack()
		const struck = early && !counter && this.armyAway()
		const via = this.wayOf(squad, target)
		squad.attack(target, via ? { via } : {})
		ai.knowledge.own.attackSent(target, size)
		memory.attacks++
		memory.waveSize = Math.min(memory.waveSize + (this.options.waveGrowth ?? 2), this.options.waveMax ?? 24)
		memory.waiting = undefined
		// a slip (its profile's `mistakes`): the next wave sooner than it should, by up to its share of the wait
		const mistakes = ai.profile.mistakes ?? 0
		memory.nextAttack = this.time + this.attackEvery * (mistakes > 0 ? 1 - mistakes * ai.rng.next() : 1)
		ai.area(Team).say('attacking')
		ai.decide(
			`sends wave ${memory.attacks} of ${size} at ${where(target)}${together ? ', together with its team' : known.length ? ', a building of theirs it knows' : ', a base it was told of'}${counter ? ', answering their wave that fell at its gate' : struck ? ', their army away' : ''}; the next is ${memory.waveSize} strong at ${Math.round(memory.nextAttack)} s`,
			{ kind: 'army', goal: 'attack' }
		)
	}

	/**
	 * The squad a goal of its sent out (`wave`, `creep`, `raid`, `harass`, `expand`), while it is on its errand: on its
	 * way, fighting, falling back, or (a wave) done with its target, to go on or to be sent home. None once its task is
	 * over, or before it was sent
	 */
	private out(name: string): Squad | undefined {
		const squad = this.ai.squads.named(name)
		if (!squad) return undefined
		if (!squad.idle) return squad
		return name === 'wave' && squad.done === 'cleared' ? squad : undefined
	}

	/**
	 * Whether a wave that razed what it went for goes on: it may, it is still a few, it is strong enough against their
	 * army as last seen and against what is remembered to reach the next target (its towers), and it knows of more of theirs
	 */
	private mayPressOn(squad: Squad): boolean {
		if (!(this.options.pressOn ?? true) || squad.length < PARTY_LEAST) return false
		const odds = this.options.pressOdds ?? 0.5
		if (this.oddsAgainstTheirs(squad.units(), 60) < odds) return false
		if (!this.ai.view.enemies.known().buildings().length) return false
		const target = this.targetFor(squad.centre())
		return !!target && this.oddsAt(squad.units(), target) >= odds
	}

	/** The camp its ready units and hero can take near home, when it is time to go creeping */
	private campToTake(ready: Iterable<EntityState>) {
		const creep = this.options.creep
		if (creep === false) return undefined
		if (this.time < this.memory.nextCreeping || this.memory.nextAttack - this.time < 40) return undefined
		const party = [...ready]
		const hero = party.find((unit) => heroOfState(unit))
		const home = this.ai.view.home()
		if (!hero || !home || party.length < (creep?.party ?? 3)) return undefined
		// what the group can take on grows with its size and with the hero
		const strength = party.length * 1.2 + (heroOfState(hero)?.level ?? 1)
		const reach = creep?.reach ?? 70
		const camps = this.ai.view.camps().filter((camp) => !camp.cleared && camp.level <= strength && distSq(camp, home) < reach * reach)
		let best: (typeof camps)[number] | undefined
		let bestDistance = Infinity
		for (const camp of camps) {
			const d = distSq(home, camp)
			if (d < bestDistance) {
				bestDistance = d
				best = camp
			}
		}
		return best
	}

	// ---- the raid

	/** Where a raid would go: the base of theirs with the most workers seen lately and no army seen near it, with how many */
	private raidTarget(): { at: Vec2; workers: number } | undefined {
		return this.ai.cache('melee.raid', () => {
			const raid = this.options.raid
			// with waves given (D2), the fighters are the waves': no party of its own is sent
			if (raid === false || this.ai.area(Waves).active) return undefined
			const { enemy } = this.ai.knowledge
			const workers = enemy.workersSeen(raid?.workersSeenFor ?? 120).filter((worker) => worker.died === undefined)
			if (!workers.length) return undefined
			const armies = enemy.armySeen(raid?.armyAwayFor ?? 45)
			const home = this.ai.view.home()
			let best: { at: Vec2; workers: number; distance: number } | undefined
			for (const base of enemy.bases()) {
				if (base.gone || armies.some((army) => distSq(army.at, base.at) < ARMY_NEAR * ARMY_NEAR)) continue
				const count = workers.filter((worker) => distSq(worker.at, base.at) < AT_BASE * AT_BASE).length
				if (!count) continue
				const distance = home ? distSq(home, base.at) : 0
				if (!best || count > best.workers || (count === best.workers && distance < best.distance))
					best = { at: { x: base.at.x, z: base.at.z }, workers: count, distance }
			}
			return best && { at: best.at, workers: best.workers }
		})
	}

	/** The fastest fighters of some, no heroes among them, up to so many: a party; none where fewer than two */
	private fastest(units: UnitSet, count: number): EntityState[] {
		const { registry, view } = this.ai
		const speed = (unit: EntityState) => baseStats(view.def(unit), registry).moveSpeed
		const chosen = units
			.filter((unit) => !heroOfState(unit))
			.sort((a, b) => speed(b) - speed(a) || a.id - b.id)
			.slice(0, count)
		return chosen.length >= Math.min(count, PARTY_LEAST) ? chosen : []
	}

	/** The raiders of what may go: the fastest few, where a raid is on and they would not die at the base */
	private raiders(available: UnitSet): EntityState[] {
		const raid = this.options.raid
		if (raid === false) return []
		const target = this.raidTarget()
		if (!target) return []
		const chosen = this.fastest(this.readyOf(available), raid?.size ?? 3)
		return chosen.length && this.oddsAt(chosen, target.at) >= (raid?.odds ?? 0.6) ? chosen : []
	}

	// ---- harassing

	/** Their main as known: the first base of theirs with a hall, nearest home */
	private theirMain(): EnemyBase | undefined {
		return this.ai.cache('melee.theirMain', () => {
			if (this.ai.area(Waves).active) return undefined
			const home = this.ai.view.home()
			const mains = this.ai.knowledge.enemy.bases().filter((base) => base.hall && !base.gone && !base.expansion)
			let best: EnemyBase | undefined
			let bestDistance = Infinity
			for (const base of mains) {
				const d = home ? distSq(home, base.at) : 0
				if (d < bestDistance) {
					bestDistance = d
					best = base
				}
			}
			return best
		})
	}

	/** The party that harasses: the hero and the fastest few, where their army was not seen at their main lately and the party would hold */
	private harassers(available: UnitSet): EntityState[] {
		const harass = this.options.harass
		if (harass === false) return []
		const main = this.theirMain()
		if (!main) return []
		if (this.ai.knowledge.enemy.armySeen(60).some((army) => distSq(army.at, main.at) < ARMY_NEAR * ARMY_NEAR)) return []
		const ready = this.readyOf(available)
		const heroes = ready.filter((unit) => !!heroOfState(unit))
		const size = harass?.size ?? 3
		const chosen = [...heroes.slice(0, 1), ...this.fastest(ready, Math.max(0, size - Math.min(1, heroes.length)))]
		if (!chosen.length || (!heroes.length && chosen.length < Math.min(size, PARTY_LEAST))) return []
		return this.oddsAt(chosen, main.at) >= (harass?.odds ?? 0.6) ? chosen : []
	}

	// ---- the expansion's guards

	/** Whether a base of mine still wants guards: past home, with no finished tower among its buildings */
	private wantsGuards(base: Base): boolean {
		return !base.buildings.withRole('tower').finished().length
	}

	/** The bases past home that want guards and have none: no fighters of mine standing by them. Once a think */
	private unguarded(): Base[] {
		return this.ai.cache('melee.unguarded', () => {
			if (this.ai.area(Waves).active) return []
			const { view } = this.ai
			const fighters = this.armyOf(view.mine)
			return view
				.bases()
				.slice(1)
				.filter((base) => this.wantsGuards(base) && !fighters.near(base.at, GUARDING).length)
		})
	}

	/** The base the expand squad guards, where it still wants guards */
	private guarded(): Base | undefined {
		const squad = this.ai.squads.named('expand')
		const at = squad?.current?.kind === 'defend' ? (squad.current.data.at as Vec2 | undefined) : undefined
		if (!at) return undefined
		const base = this.ai.view.bases().find((each) => distSq(each.at, at) < GUARDING * GUARDING)
		return base && this.wantsGuards(base) ? base : undefined
	}

	/** The guards for the first base wanting them: the fighters nearest it, so many, from what stands idle past a wave */
	private guards(available: UnitSet): EntityState[] {
		const expand = this.options.expand
		if (expand === false) return []
		const base = this.unguarded()[0]
		if (!base) return []
		const ready = this.readyOf(available)
		const guards = expand?.guards ?? 2
		if (ready.length < guards + this.memory.waveSize + (expand?.spare ?? 0)) return []
		return ready.items
			.slice()
			.sort((a, b) => distSq(a, base.at) - distSq(b, base.at) || a.id - b.id)
			.slice(0, guards)
	}

	// ---- the goals

	/** The goals, for the picker: attack, creep, raid, harass, expand (each unless left out) */
	goals(): GoalDef[] {
		const { options } = this
		const goals: GoalDef[] = [this.attackGoal()]
		if (options.creep !== false) goals.push(this.creepGoal())
		if (options.raid !== false) goals.push(this.raidGoal())
		if (options.harass !== false) goals.push(this.harassGoal())
		if (options.expand !== false) goals.push(this.expandGoal())
		return goals
	}

	private attackGoal(): GoalDef {
		return defineGoal({
			id: 'attack',
			weight: 0.8,
			considerations: [
				// seconds past the time set for the next wave; and once the wave is out, as long as it is. Asked to join an
				// attack together by its team, or merciless, its time has come too
				consider(
					'its time has come',
					// with waves given (D2), the waves module sends them: this goal stands aside
					() =>
						this.ai.area(Waves).active
							? -1
							: this.out('wave')
								? 1
								: this.invited() || this.merciless() || this.counterAttack() || this.armyAway()
									? 0
									: this.time - this.memory.nextAttack,
					curve.step(0)
				),
				// as many as it asks for; or half of them, once it has waited long enough (the supply may cap the army)
				consider('the wave is ready', () => (this.out('wave') || this.waveReady() ? 1 : this.ready().length / this.memory.waveSize), curve.step(1)),
				// outmatched by their army as last seen, it waits and trains on, for a while
				consider('worth going', () => (this.out('wave') ? 1 : this.worthGoing() ? 1 : 0), curve.step(1))
			],
			claims: { units: (_ai, available) => this.readyOf(available) },
			run: (_ai, claimed) => this.attack(claimed)
		})
	}

	/** The attack goal's turn: the wave out watched (its fall back, its wait for the team, its next target), or sent */
	private attack(claimed: Claimed): void {
		const { ai, memory } = this
		const team = ai.area(Team)
		const out = ai.squads.named('wave')
		if (!claimed.first && out) {
			// a wave that falls back from a lost fight puts the next one off, as from when it turned; one walking home from
			// what it razed does not
			if (out.current?.kind === 'retreat' && out.current.data.why === RAZED) return
			if (out.current?.kind === 'retreat') {
				memory.nextAttack = Math.max(memory.nextAttack, out.current.since / ai.session.tickRate + this.attackEvery)
				if (memory.saidRetreat !== out.current.since) {
					memory.saidRetreat = out.current.since
					team.say('retreating')
				}
				return
			}
			// a wave waiting for the team's attack together goes at its time, or on its own once the plan is gone
			if (out.current?.kind === 'defend' && out.current.data.waiting) {
				const plan = team.plan
				if (plan && plan.joined.includes(ai.playerId) && ai.tick < plan.at) return
				const target = plan?.target ?? this.targetFor(out.centre())
				if (target) this.launch(out, target, !!plan)
				return
			}
			// a wave that razed what it went for goes on to the next of theirs it knows, while it is strong enough; else it
			// walks home, rather than stand idle where it razed it
			if (out.idle && out.done === 'cleared') {
				const target = this.mayPressOn(out) && this.targetFor(out.centre())
				if (target) {
					out.attack(target)
					ai.knowledge.own.attackSent(target, out.length)
					ai.decide(`wave ${memory.attacks} of ${out.length} goes on to ${where(target)}: what it went for is razed`, {
						kind: 'army',
						goal: 'attack'
					})
				} else {
					out.retreat(undefined, RAZED)
					ai.decide(`wave ${memory.attacks} of ${out.length} goes home: what it went for is razed`, { kind: 'army', goal: 'attack' })
				}
			}
			return
		}
		if (!claimed.first) return
		const wave = claimed.units
		const target = this.targetFor(wave.centre())
		if (!target) return
		const squad = claimed.squad('wave', wave, this.outward)
		if (team.together) {
			// the team's plan: proposed where there is none, joined where there is; the wave holds home till its time
			const plan = team.plan && ai.tick < team.plan.at ? team.plan : undefined
			if (plan) team.join()
			else team.propose(target)
			squad.defend(wave.centre() ?? target, 12)
			squad.current!.data.waiting = true
			const at = (team.plan?.at ?? ai.tick) / ai.session.tickRate
			ai.decide(`wave ${memory.attacks + 1} of ${wave.length} waits to attack together at ${Math.round(at)} s`, { kind: 'army', goal: 'attack' })
			return
		}
		this.launch(squad, target, false)
	}

	private creepGoal(): GoalDef {
		return defineGoal({
			id: 'creep',
			weight: 0.5,
			considerations: [consider('a camp to take', () => (this.out('creep') ? 1 : this.campToTake(this.ready()) ? 1 : 0), curve.step(1))],
			claims: { units: (_ai, available) => this.readyOf(available) },
			run: (ai, claimed) => {
				if (!claimed.first) return
				const camp = this.campToTake(claimed.units)
				if (!camp) return
				this.memory.nextCreeping = this.time + ((this.options.creep && this.options.creep.every) || 40)
				claimed.squad('creep', claimed.units, this.outward).creep(camp)
				ai.decide(`goes creeping at ${where(camp)} with ${claimed.units.length}`, { kind: 'army', goal: 'creep' })
			}
		})
	}

	private raidGoal(): GoalDef {
		const raid = this.options.raid || {}
		const every = raid.every ?? 60
		return defineGoal({
			id: 'raid',
			weight: 0.6,
			commitment: 20,
			cooldown: every,
			considerations: [
				consider('their workers seen where their army is not', () => (this.out('raid') ? 1 : (this.raidTarget()?.workers ?? 0)), curve.step(1)),
				consider(
					'seconds since the last raid',
					() => (this.out('raid') || this.memory.raided === undefined ? every : (this.ai.tick - this.memory.raided) / this.ai.session.tickRate),
					curve.step(every)
				),
				consider('raiders to spare', () => (this.out('raid') ? 1 : this.raiders(this.ai.goals.pool()).length), curve.step(1))
			],
			claims: { units: (_ai, available) => this.raiders(available) },
			run: (ai, claimed) => {
				if (!claimed.first) return
				const target = this.raidTarget()
				if (!target) return
				this.memory.raided = ai.tick
				claimed.squad('raid', claimed.units, this.party(raid.retreatAt ?? 0.5)).harass(target.at)
				ai.decide(`raids their workers at ${where(target.at)} with ${claimed.units.length}: ${target.workers} seen there, their army elsewhere`, {
					kind: 'army',
					goal: 'raid'
				})
			}
		})
	}

	private harassGoal(): GoalDef {
		const harass = this.options.harass || {}
		const every = harass.every ?? 90
		return defineGoal({
			id: 'harass',
			weight: 0.5,
			commitment: 30,
			cooldown: every,
			considerations: [
				consider(
					'before the first wave',
					() => (this.out('harass') ? 1 : this.memory.attacks === 0 && this.time < this.memory.nextAttack ? 1 : 0),
					curve.step(1)
				),
				consider('their main known', () => (this.out('harass') ? 1 : this.theirMain() ? 1 : 0), curve.step(1)),
				consider(
					'seconds since the last',
					() => (this.out('harass') || this.memory.harassed === undefined ? every : (this.ai.tick - this.memory.harassed) / this.ai.session.tickRate),
					curve.step(every)
				),
				consider('a party to send', () => (this.out('harass') ? 1 : this.harassers(this.ai.goals.pool()).length), curve.step(1))
			],
			claims: { units: (_ai, available) => this.harassers(available) },
			run: (ai, claimed) => {
				if (!claimed.first) return
				const main = this.theirMain()
				if (!main) return
				this.memory.harassed = ai.tick
				claimed.squad('harass', claimed.units, this.party(harass.retreatAt ?? 0.5)).harass(main.at)
				ai.decide(`harasses their main at ${where(main.at)} with ${claimed.units.length} before its first wave`, { kind: 'army', goal: 'harass' })
			}
		})
	}

	private expandGoal(): GoalDef {
		return defineGoal({
			id: 'expand',
			weight: 0.7,
			commitment: 30,
			considerations: [
				consider('a new base to hold', () => (this.guarded() ? 1 : this.unguarded().length), curve.step(1)),
				consider('guards to spare', () => (this.guarded() ? 1 : this.guards(this.ai.goals.pool()).length), curve.step(1))
			],
			claims: { units: (_ai, available) => this.guards(available) },
			run: (ai, claimed) => {
				if (!claimed.first) return
				const base = this.unguarded()[0]
				if (!base) return
				claimed.squad('expand', claimed.units, { ...this.outward, reinforce: false }).defend(base.at, GUARDING)
				ai.decide(`leaves ${claimed.units.length} to guard its base at ${where(base.at)}: no tower there yet`, { kind: 'army', goal: 'expand' })
			}
		})
	}

	// ---- the think, the memory, the report

	/** Once a think, before the picker: whether the wave began waiting past its time, short of its size or outmatched */
	think(): void {
		const { memory } = this
		if (this.ai.area(Waves).active || this.out('wave')) return
		if (this.time < memory.nextAttack) {
			memory.waiting = undefined
			return
		}
		if (memory.waiting !== undefined) return
		const ready = this.ready().length
		const short = ready < memory.waveSize
		if (!short && this.worthGoing()) return
		memory.waiting = this.time
		this.ai.decide(
			`wave ${memory.attacks + 1} waits: ${short ? `${ready} of ${memory.waveSize} ready` : `outmatched by their army as last seen (odds ${this.oddsAgainstTheirs(this.ready(), 60).toFixed(2)})`}`,
			{ kind: 'army', goal: 'attack' }
		)
	}

	/** What it remembers, for a save: a copy */
	save(): MeleeArmyMemory {
		return { ...this.memory }
	}

	/** Takes back what `save` gave */
	restore(data: unknown): void {
		const given = (data ?? {}) as Partial<MeleeArmyMemory>
		const { memory } = this
		// into the same object: what reads the memory (the goals) holds on to it
		memory.waveSize = given.waveSize ?? memory.waveSize
		memory.nextAttack = given.nextAttack ?? memory.nextAttack
		memory.nextCreeping = given.nextCreeping ?? memory.nextCreeping
		memory.attacks = given.attacks ?? memory.attacks
		for (const key of ['saidRetreat', 'waiting', 'raided', 'harassed'] as const) {
			if (given[key] !== undefined) memory[key] = given[key]
			else delete memory[key]
		}
	}

	/** What it is thinking, for the debug tools: how hard it plays, its next wave, its roles */
	inspect(): Record<string, unknown> {
		const { ai, memory } = this
		const { view } = ai
		const first = (role: string) => view.typesOf(role)[0]?.id
		return {
			difficulty: ai.profile.difficulty ?? 'normal',
			personality: ai.profile.personality ?? 'balanced',
			nextAttack: Math.max(0, Math.round(memory.nextAttack - this.time)),
			waveSize: memory.waveSize,
			attacks: memory.attacks,
			...(memory.waiting !== undefined && { waiting: Math.round(this.time - memory.waiting) }),
			roles: {
				worker: first('worker'),
				hall: first('hall'),
				farm: [...view.typesOf('supply')].sort((a, b) => (a.cost?.[ai.purse.money] ?? 0) - (b.cost?.[ai.purse.money] ?? 0))[0]?.id,
				barracks: view.typesOf('barracks').map((def) => def.id),
				altars: view.typesOf('altar').map((def) => def.id)
			}
		}
	}
}

/**
 * The melee brain's army module: the goals of the army put on the picker (attack, creep, raid, harass, expand), the
 * wave's wait counted. Before the picker (`goals`), after the building and the production, as the old turn had it. With how the army goes where the seat says nothing (`MeleeArmyOptions`)
 *
 * @beta
 */
export const army = (options: MeleeArmyOptions = {}): AiModuleDef =>
	defineModule({ id: 'melee.army', make: (ai: Brain): MeleeArmyModule => {
		const army = new MeleeArmy(ai, { ...options, ...ai.settings.army })
		ai.goals.add(...army.goals())
		return {
			id: 'melee.army',
			version: 1,
			phase: 'decide',
			army,
			think: () => army.think(),
			save: () => army.save(),
			restore: (data) => army.restore(data),
			inspect: () => army.inspect()
		}
	} })
