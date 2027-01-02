/**
 * One computer at one seat: looks every few ticks, decides what its hero is about, and gives the orders a player would. What comes first: staying alive,
 * then a fight worth having, then going home, then what the side does together, and under all of it the work of its place, its lane or the jungle
 */
import { canLearn, type Entity, fighting, heroOf, isStunned, type PlayerId, Rng, statsOf, type Vec2, type World } from '@v12-engine/engine'
import { bonesSoon, type Errand, errandOf } from './bones'
import { carriedBy, nextBuy, roadBuy } from './buying'
import { type Ganking, jungle } from './jungle'
import { holdLane } from './laning'
import { copy, far, Lane, laneOfSeat, placeOfSeat, towards, within } from './lanes'
import { planOf } from './plan'
import { aimsAt, shareOf, type Sight } from './sight'
import type { Skill } from './skill'
import { atTheWheel, burst, useSomething } from './spells'
import { barrelOf } from '../heroes/harrow'
import { heroOfPlayer } from '../match'
import { HOME } from '../numbers'

/** Until then everybody holds their lane, but for an Oathbone */
export const LANES_HOLD = 13 * 60
/** What a tower reaches, from middle to middle, and a step more */
export const TOWER_REACH = 9.2
/** With gold for a thing of this price it goes home for it, where nobody is near */
const WORTH_IT = 1000

/** What of it a save keeps */
export interface Kept {
	rng: number
	resting: boolean
	ready: number
}

export class Mind {
	readonly rng: Rng
	/** What it is about, in a word: for the tools */
	doing = 'nothing'
	hero!: Entity
	level = 1
	/** From its middle to somebody's it strikes */
	reach = 1
	/** The odds where it stands */
	odds = 1
	/** Heroes of theirs near whom it has had time to notice, the nearest first */
	noticed: Entity[] = []
	/** What else of theirs is near, and the beasts */
	hostile: Entity[] = []
	camped: Entity[] = []
	/** Standing still and waiting for somebody: what hides, hides now */
	lurks = false
	gank: Ganking | undefined
	/** From when it looks for a gank again */
	ready = 0
	camp: number | undefined

	private resting = false
	private target: { id: number; from: Vec2; since: number } | undefined
	private rolled = new Map<number, boolean>()
	private paced = { at: -Infinity, beside: 0, along: 0 }
	private stoodSince = 0
	/** Until when it goes on running once it has turned away */
	private runsUntil = 0
	readonly place: number
	readonly lane: Lane | undefined

	constructor(
		readonly world: World,
		readonly player: PlayerId,
		readonly sight: Sight,
		readonly skill: Skill
	) {
		this.rng = new Rng((Math.imul(world.seed ^ 0x5bd1e995, 1664525) + player * 1013904223) >>> 0)
		this.place = placeOfSeat(player)
		this.lane = laneOfSeat(sight.lanes, player)
	}

	// ---- its hands

	private issue(command: object): void {
		this.world.issue({ ...command, player: this.player } as Parameters<World['issue']>[0])
	}
	private order(order: object): void {
		this.issue({ type: 'order', entities: [this.hero.id], order })
	}
	/** Walks there, unless it is there or on its way */
	walk(to: Vec2, near = 0.7): void {
		const { hero } = this
		const now = hero.orders[0]
		if (within(hero.pos, to, near)) return
		if (now?.type === 'move' && now.init.point && within(now.init.point, to, 0.6)) return
		this.order({ type: 'move', point: copy(to) })
	}
	strike(target: Entity): void {
		const now = this.hero.orders[0]
		if (now?.type === 'attack' && now.init.target === target.id) return
		this.order({ type: 'attack', target: target.id })
	}
	stay(): void {
		if (this.hero.orders.length) this.issue({ type: 'stop', entities: [this.hero.id] })
	}
	/** `to`: where a line drawn on the ground goes to, from the point */
	cast(ability: string, point: Vec2, target?: number, to?: Vec2): void {
		this.issue({
			type: 'cast',
			entities: [this.hero.id],
			ability,
			point: copy(point),
			...(target !== undefined && { target }),
			...(to && { to: copy(to) })
		})
	}
	/** Turns what of its own flies and is steered */
	steer(ability: string, point: Vec2): void {
		this.issue({ type: 'steer', ability, point: copy(point) })
	}
	/** Turns what it holds and aims as it goes */
	aim(ability: string, point: Vec2): void {
		this.issue({ type: 'aim', ability, point: copy(point) })
	}
	useItem(item: number, point: Vec2, target?: number): void {
		this.order({ type: 'cast', item, point: copy(point), ...(target !== undefined && { target }) })
	}

	// ---- what it makes of the land

	/** The nearest tower of its own with nobody of theirs at it, or home: where it runs to */
	safety(): Vec2 {
		const { hero, sight } = this
		let best: Vec2 = sight.home
		let nearest = far(hero.pos, sight.home)
		const [foe] = this.noticed
		for (const { pos } of sight.ourTowers) {
			const there = far(hero.pos, pos)
			if (there < 3 || there > nearest) continue
			// not past who is after it
			if (foe && far(foe.pos, pos) < there) continue
			if (sight.foesNear(pos, 7).length > 1) continue
			nearest = there
			best = towards(pos, sight.home, 2.5)
		}
		return best
	}
	/** Whether their tower would be on it there, with too little of its own side to take the shots */
	underTower(at: Vec2, pad = 0): boolean {
		const { sight } = this
		return sight.theirTowers.some((tower) => {
			if (!within(tower.pos, at, TOWER_REACH + pad)) return false
			const shield = sight.on.reduce((sum, { ours }) => sum + ours.filter(({ pos }) => within(pos, tower.pos, 8.3)).length, 0)
			return shield < 2 || aimsAt(tower) === this.hero.id
		})
	}
	/** Whether it may go after somebody to there */
	mayEnter(at: Vec2): boolean {
		return !this.underTower(at) && !within(at, this.sight.theirHome, 24)
	}
	/** A chance taken once for a thing, and remembered */
	roll(id: number, chance: number): boolean {
		const was = this.rolled.get(id)
		if (was !== undefined) return was
		if (this.rolled.size > 300) this.rolled.clear()
		const now = this.rng.next() < chance
		this.rolled.set(id, now)
		return now
	}
	/** A little to this side and that, changed every few seconds: nobody stands on one spot */
	pace(): { beside: number; along: number } {
		if (this.world.time > this.paced.at)
			this.paced = { at: this.world.time + this.rng.range(1.2, 3.2), beside: this.rng.range(-2, 2), along: this.rng.range(-0.9, 0.9) }
		return this.paced
	}
	/** Where a trap does most: a little before it, toward whoever comes along the lane */
	trapAt(): Vec2 {
		return towards(this.hero.pos, this.sight.theirHome, 4)
	}
	/** Where it would like to see */
	darkPlace(): Vec2 {
		return bonesSoon(this.world) ?? towards(this.hero.pos, this.sight.theirHome, 20)
	}
	/** An ally far from it who is in no danger */
	faceToWear(): { target: number; point: Vec2 } | undefined {
		const { hero, sight } = this
		const ally = sight.ours.find((one) => one !== hero && !within(one.pos, hero.pos, 15) && !sight.foesNear(one.pos, 12).length)
		return ally && { target: ally.id, point: ally.pos }
	}
	get lanesHold(): boolean {
		return this.world.time < LANES_HOLD || this.sight.lanes.length === 1
	}
	get gold(): number {
		return this.world.player(this.player).resources.gold ?? 0
	}

	// ---- a look

	think(): void {
		const { world, sight, skill } = this
		sight.look()
		const hero = heroOfPlayer(world, this.player)
		if (!hero) return
		this.hero = hero
		if (!hero.alive) return this.fallen()
		if (hero.hidden) return
		this.level = heroOf(hero)?.level ?? 1
		this.learn()
		if (isStunned(world, hero)) return
		this.reach = statsOf(world, hero).attackRange + hero.def.radius + 0.4
		this.noticed = sight.theirs
			.filter(({ owner, pos }) => within(pos, hero.pos, 15) && world.time - (sight.seen.get(owner)?.since ?? 0) >= skill.reaction)
			.sort((a, b) => far(a.pos, hero.pos) - far(b.pos, hero.pos))
		this.hostile = [...sight.others, ...sight.on.flatMap(({ theirs }) => theirs)].filter(({ pos }) => within(pos, hero.pos, 12))
		this.camped = []
		this.lurks = false
		this.odds = this.noticed.length || sight.foesNear(hero.pos, 12).length ? sight.oddsAt(hero.pos) : 1
		if (atTheWheel(this)) return

		const order = hero.orders[0]
		if (order?.type === 'cast') {
			// on its way home: only somebody near calls it off
			const goesHome = order.init.ability === 'recall'
			if (!goesHome || (!this.noticed.some(({ pos }) => within(pos, hero.pos, 10)) && world.time - hero.hurtAt > 0.6)) return
		}
		if (this.stepsOff()) return
		if (this.getsAway()) return
		const combat = hero.get(fighting)
		if (combat && combat.swing > 0) return
		if (this.fights()) return
		if (!this.noticed.length) {
			const wares = roadBuy(world, hero, this.gold)
			if (wares) this.issue({ type: 'buy', shop: wares.shop.id, item: wares.item, hero: hero.id })
		}
		if (this.restsAtHome() || this.goesHome()) return
		const errand = errandOf(this)
		if (errand) return this.runs(errand)
		if (jungle.joins(this)) return
		const plan = planOf(this)
		if (plan) {
			this.doing = `${plan.what} ${plan.lane.name}`
			return holdLane(this, plan.lane, { push: true, until: plan.what === 'defend' ? plan.at : undefined })
		}
		if (this.lane) {
			this.doing = `lane ${this.lane.name}`
			return holdLane(this, this.lane, { push: !this.lanesHold })
		}
		jungle.works(this)
	}

	/** The first of each ability, then the first one of the hero's all the way, the great one whenever it may */
	private learn(): void {
		const { hero } = this
		if (!heroOf(hero)?.points) return
		const learns = hero.def.hero!.learns
		const level = (id: string) => hero.abilities.find((state) => state.id === id)?.level ?? 0
		const [great, first] = [learns[3], learns.slice(0, 3)]
		const next = [great, ...first.filter((id) => !level(id)), ...first].find((id) => id && canLearn(this.world, hero, id))
		if (next) this.issue({ type: 'learn', entity: hero.id, ability: next })
	}

	/** Down: back at once for gold when its core is being broken */
	private fallen(): void {
		this.doing = 'fallen'
		this.target = this.gank = undefined
		this.resting = true
		const { world, sight, hero } = this
		if (!sight.core || sight.foesNear(sight.core.pos, 16).length < 2 || this.rng.next() > 0.1) return
		const cost = world.settings.heroes.buybackCost(world, hero)?.gold
		if (cost !== undefined && this.gold >= cost) this.issue({ type: 'buyback', hero: hero.id })
	}

	/** Off ground that burns, or is about to: now and then not in time */
	private stepsOff(): boolean {
		const { hero, sight, skill, world } = this
		for (const hazard of sight.hazards) {
			const reach = hazard.reach + hero.def.radius + 0.2
			if (!within(hazard, hero.pos, reach) || world.time - hazard.since < skill.reaction || !this.roll(hazard.id, skill.dodges)) continue
			const out = within(hazard, hero.pos, 0.3) ? towards(hero.pos, this.safety(), reach + 0.5) : towards(hazard, hero.pos, reach + 0.8)
			this.doing = 'steps off'
			this.walk(out, 0.2)
			return true
		}
		return false
	}

	/** Out from under a tower that is on it, or away from a fight it is losing */
	private getsAway(): boolean {
		const { hero, sight, skill, world } = this
		const share = shareOf(hero)
		const finishing = this.target && world.entities.get(this.target.id)
		const nearly = finishing?.alive && within(finishing.pos, hero.pos, this.reach + 1.5) && burst(this, finishing) > finishing.health * 1.3
		const tower = sight.theirTowers.find((one) => aimsAt(one) === hero.id && within(one.pos, hero.pos, TOWER_REACH + 0.6))
		if (tower && !(nearly && share > 0.4)) {
			this.doing = 'out of their tower'
			this.target = undefined
			this.walk(towards(hero.pos, this.safety(), 7))
			return true
		}
		const chased = this.noticed.filter(({ pos }) => within(pos, hero.pos, world.time < this.runsUntil ? 13 : 10))
		if (!chased.length) return false
		const hurtNow = world.time - hero.hurtAt < 2.5
		const losing =
			share < skill.careful
				? this.odds < 0.85 && (hurtNow || within(chased[0].pos, hero.pos, 7.5))
				: this.odds < skill.courage - (this.target ? 0.24 : 0.17)
		if ((!losing && world.time >= this.runsUntil) || nearly) return false
		if (losing) this.runsUntil = world.time + 2.5
		// at home there is nowhere to run to, and under its own tower it stands its ground against one
		if (within(hero.pos, sight.home, 9) && share > 0.25) return false
		this.doing = 'gets away'
		this.target = undefined
		if (!useSomething(this, 'flee', chased[0])) this.walk(this.safety())
		return true
	}

	/** Picks whom of theirs to go for, and goes */
	private fights(): boolean {
		const { hero, sight, skill, world } = this
		const ganked = jungle.called(this)
		if (this.target) {
			const was = world.entities.get(this.target.id)
			const tooFar = !within(hero.pos, this.target.from, this.lanesHold ? 15 : 24) && !ganked
			if (!was?.alive || !this.noticed.includes(was) || tooFar || !this.mayChase(was)) this.target = undefined
		}
		let best: { one: Entity; score: number; falls: boolean } | undefined
		for (const one of this.noticed) {
			const gap = far(one.pos, hero.pos)
			if (gap > (one.id === ganked ? 15 : this.reach + 5)) continue
			const mates = sight.ours.filter((ally) => ally !== hero && within(ally.pos, one.pos, 7)).length
			const falls = burst(this, one) * (1 + 0.7 * mates) > one.health * 1.05
			const score =
				(falls ? 1 : 0) +
				(1 - shareOf(one)) -
				gap / 9 +
				(one.id === this.target?.id ? 0.35 : 0) +
				(one.id === ganked ? 1 : 0) +
				(one.maxHealth < 1200 ? 0.15 : 0)
			if (!best || score > best.score) best = { one, score, falls }
		}
		if (!best) return false
		const { one, falls } = best
		const bold = this.target ? 0.14 : 0
		// while the lanes hold it goes all in only on who would fall, or for a gank; after, whenever the odds are good
		const allIn =
			(one.id === ganked || !this.lanesHold || falls || !!this.target) &&
			this.odds >= skill.courage - bold - (falls ? 0.1 : 0) &&
			shareOf(hero) > skill.careful
		if (allIn && this.mayChase(one)) {
			this.target ??= { id: one.id, from: copy(hero.pos), since: world.time }
			if (this.target.id !== one.id) this.target = { ...this.target, id: one.id }
			this.doing = `fights ${one.def.id}`
			if (useSomething(this, 'kill', one)) return true
			this.shoots(one)
			return true
		}
		return this.trades(one)
	}

	private mayChase(one: Entity): boolean {
		if (this.mayEnter(one.pos)) return true
		// into their tower's reach only for the last blow
		return burst(this, one) > one.health * 1.6 && shareOf(this.hero) > 0.55 && within(one.pos, this.hero.pos, this.reach + 2)
	}

	/** Shot after shot, and a step back between them from who would be upon it */
	private shoots(one: Entity): void {
		const { hero, skill } = this
		const combat = hero.get(fighting)
		const waits = (combat?.cooldown ?? 0) > 0.3
		const upon = this.noticed.find(({ pos }) => within(pos, hero.pos, Math.min(4, this.reach * 0.6)))
		if (skill.kites && waits && this.reach > 4 && upon) return this.walk(towards(hero.pos, upon.pos, -2), 0.1)
		// (who drags a barrel out of reach is hit through it)
		const barrel = within(one.pos, hero.pos, this.reach + 0.5) ? undefined : barrelOf(this.world, one)
		this.strike(barrel && within(barrel.pos, hero.pos, this.reach + 0.3) ? barrel : one)
	}

	/** What it can do to somebody without going after them: an ability, a blow when they are in reach */
	private trades(one: Entity): boolean {
		const { hero } = this
		if (this.odds < 0.42 || this.underTower(hero.pos)) return false
		if (useSomething(this, 'trade', one)) {
			this.doing = `hits ${one.def.id}`
			return true
		}
		const combat = hero.get(fighting)
		if ((combat?.cooldown ?? 0) > 0.05 || !within(one.pos, hero.pos, this.reach + (this.reach > 4 ? 0.3 : 0.9))) return false
		// their wave turns on who strikes their hero: not in the middle of it
		const around = this.hostile.filter(({ pos }) => within(pos, hero.pos, 5)).length
		if (around > (this.reach > 4 ? 5 : 3) || !this.mayEnter(one.pos)) return false
		this.doing = `hits ${one.def.id}`
		this.strike(one)
		return true
	}

	// ---- home

	/** At home: buys, and stays until it is whole */
	private restsAtHome(): boolean {
		const { world, hero, sight } = this
		if (sight.shop && within(hero.pos, sight.home, HOME.reach + 1)) {
			const next = nextBuy(world, hero, this.gold)
			if (next) {
				this.issue({ type: 'buy', shop: sight.shop.id, item: next.item, hero: hero.id })
				if (!within(hero.pos, sight.shop.pos, 6)) this.walk(towards(sight.shop.pos, hero.pos, 3.5))
			}
			if (shareOf(hero) > 0.94 && (hero.maxMana <= 0 || hero.mana > hero.maxMana * 0.85)) {
				const back = this.resting && this.fetched()
				this.resting = false
				if (back) return true
				if (next && !within(hero.pos, sight.shop.pos, 6)) return true
				return false
			}
			if (!this.resting && world.time < 60) return false
			this.resting = true
			this.doing = 'rests'
			if (!next) this.walk(sight.home, 3)
			return true
		}
		return false
	}
	/** Back to its lane by the vow, where it has it and the way is long */
	private fetched(): boolean {
		const { hero, lane, sight } = this
		const vow = hero.abilities.find(({ id }) => id === 'rc.fetch')
		if (!lane || !vow || vow.cooldown > 0 || !this.lanesHold || this.world.time < 120) return false
		const tower = sight.laneNow(lane).ourWalls.find(({ shoots }) => shoots)
		if (!tower || tower.at < 30) return false
		this.cast('rc.fetch', tower.one.pos, tower.one.id)
		return true
	}

	private goesHome(): boolean {
		const { world, hero, sight, skill } = this
		const share = shareOf(hero)
		if (!this.resting) {
			const near = sight.foesNear(hero.pos, 13).length > 0
			const dry = hero.maxMana > 0 && hero.mana < hero.maxMana * 0.1 && share < 0.6
			const gold = this.gold
			const rich =
				gold >= WORTH_IT &&
				!near &&
				!this.gank &&
				!bonesSoon(world) &&
				carriedBy(hero).length < 6 &&
				(() => {
					const next = nextBuy(world, hero, gold)
					return !!next && (next.price >= WORTH_IT || gold >= WORTH_IT * 1.5)
				})()
			// with bread in hand it eats first
			const eats = share > 0.22 && carriedBy(hero).includes('rc.bloodbread') && !near && !this.lanesHold
			// a beast that falls before it does is seen through to the end
			const hunted = this.camp && !near ? sight.camps[this.camp - 1] : undefined
			const beasts = hunted && within(hunted.at, hero.pos, 9) ? sight.membersOf(hunted) : []
			const hunts = beasts.length > 0 && share > 0.12 && share > beasts.reduce((sum, one) => sum + shareOf(one), 0) / hunted!.members.length - 0.1
			if (!(share < skill.home && !eats && !hunts) && !dry && !rich) return false
			this.resting = true
		}
		this.doing = 'goes home'
		const foes = sight.foesNear(hero.pos, 12, 3)
		if (foes.length || world.time - hero.hurtAt < 1.5 || this.hostile.some(({ pos }) => within(pos, hero.pos, 8)) || this.underTower(hero.pos)) {
			this.walk(this.safety())
			return true
		}
		if (within(hero.pos, sight.home, 30)) this.walk(sight.home)
		else if (hero.orders[0]?.init.ability !== 'recall') this.cast('recall', hero.pos)
		return true
	}

	// ---- what the side does together

	private runs({ to, hit, walks, what }: Errand): void {
		this.doing = what
		const { hero, world } = this
		const target = hit === undefined ? undefined : world.entities.get(hit)
		if (target?.alive) {
			this.camped = [target]
			if (within(target.pos, hero.pos, 12) && useSomething(this, 'camp', target)) return
			this.strike(target)
			return
		}
		if (walks) return this.walk(to, 0.4)
		const near = this.hostile.find(({ pos }) => within(pos, hero.pos, this.reach + 1))
		if (near && within(hero.pos, to, 8)) this.strike(near)
		else this.walk(to, 1.5)
	}

	/** Walks to where it stands, and says so once it stands there: what lies in wait does it then */
	stands(at: Vec2, near = 0.6): boolean {
		const { hero, world } = this
		if (!within(hero.pos, at, near)) {
			this.stoodSince = world.time
			this.walk(at, near * 0.6)
			return false
		}
		if (hero.orders[0]?.type === 'attack') this.stay()
		this.lurks = world.time - this.stoodSince > 1.2
		return true
	}

	save(): Kept {
		return { rng: this.rng.save(), resting: this.resting, ready: this.ready }
	}
	restore(kept: Kept): void {
		this.rng.restore(kept.rng)
		this.resting = kept.resting
		this.ready = kept.ready
	}
}
