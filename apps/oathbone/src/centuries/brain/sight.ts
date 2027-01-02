/**
 * What a side sees of the match, worked out once for all its computers: who is where, how the lanes stand, which camps are full, what is about to burn.
 * The only part of the brain that looks at the world itself, and it keeps to what a player of that side could see: who stands in the fog, in the grass or
 * unseen is not in it, but for where they were last
 */
import { campsOf, type Entity, type EntityId, fighting, heroOf, heroState, statsOf, type Vec2, type World } from '@v12-engine/engine'
import { heroOfPlayer } from '../match'
import { CLOCK, type Side, SIDES } from '../numbers'
import { sheltered } from '../standing'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'
import { far, Lane, lanesOf, within } from './lanes'

/** How far from a lane's middle somebody is on it */
const ON_LANE = 8
/** How much a minion counts for in a fight of heroes: its blows are soft on them */
const MINION = 0.3

/** A lane as it stands, every length from the side's own end */
export interface LaneNow {
	lane: Lane
	ours: Entity[]
	theirs: Entity[]
	/** How far along our furthest minion is, and their nearest */
	front?: number
	theirFront?: number
	/** What stands on it, nearest to its owner's enemy first */
	ourWalls: Wall[]
	theirWalls: Wall[]
}

export interface Wall {
	one: Entity
	at: number
	shoots: boolean
	/** Something else has to fall first */
	sheltered: boolean
}

/** Where a hero of theirs was last seen */
export interface Seen {
	hero: Entity
	at: Vec2
	time: number
	/** Since when they have been in sight without a break */
	since: number
}

export interface CampNow {
	id: number
	at: Vec2
	kinds: readonly string[]
	ours: boolean
	/** When it was found empty: nothing while it is taken to be full */
	empty?: number
	members: EntityId[]
}

/** Ground that hurts, or is about to */
export interface Hazard {
	x: number
	z: number
	reach: number
	/** When it was first seen */
	since: number
	id: number
}

/** How much somebody is worth in a fight, by what is left of them and what they deal: twice as much is twice as hard to beat */
export function might(world: World, one: Entity): number {
	const stats = statsOf(world, one)
	const tough = Math.max(1, one.health) * (1 + (stats.armor + stats.magicResist) / 200)
	const blows = stats.attackDamage * stats.attackSpeed * (1 + stats.critChance)
	const level = one.has(heroState) ? (heroOf(one)?.level ?? 1) : 0
	const spells = level ? 14 + 8 * level + 0.25 * stats.abilityPower + 0.12 * stats.attackDamage : 0
	return Math.sqrt(tough * (blows + spells))
}

export const shareOf = (one: Entity): number => one.health / Math.max(1, one.maxHealth)
/** What the swing of a tower, or anybody, is for */
export const aimsAt = (one: Entity): EntityId => one.get(fighting)?.engaged ?? 0

/** What the lanes' structures are of a side, in the order they fall */
const ORDER = [TOWER, GATEHOUSE, CORE_TOWER, CORE]

export class Sight {
	readonly lanes: Lane[]
	/** Our heroes who are up, people's and computers', and theirs in sight */
	ours: Entity[] = []
	theirs: Entity[] = []
	/** Units of theirs that are neither heroes nor of a wave: the called, the dead on their march */
	others: Entity[] = []
	beasts: Entity[] = []
	on: LaneNow[] = []
	/** Everything of theirs that stands, and ours */
	theirTowers: Entity[] = []
	ourTowers: Entity[] = []
	core: Entity | undefined
	theirCore: Entity | undefined
	shop: Entity | undefined
	readonly seen = new Map<number, Seen>()
	camps: CampNow[] = []
	hazards: Hazard[] = []
	readonly home: Vec2
	readonly theirHome: Vec2
	/** What the side's computers have agreed on, by what it is about: written and read by them alone */
	readonly agreed: { gank?: Gank; plan?: Plan; thought: number } = { thought: -Infinity }

	private at = -Infinity
	private walked = -Infinity

	constructor(
		readonly world: World,
		readonly side: Side
	) {
		this.lanes = lanesOf(world, side)
		const homeOfTeam = (team: number) => {
			const point = world.map.points.find(({ name }) => name === `home.${team}`)
			return point ? { x: point.x, z: point.z } : { x: 0, z: 0 }
		}
		this.home = homeOfTeam(this.team)
		this.theirHome = homeOfTeam(SIDES[this.foe].team)
	}

	get team(): number {
		return SIDES[this.side].team
	}
	get foe(): Side {
		return this.side === 'sworn' ? 'forsworn' : 'sworn'
	}

	/** Brings it up to date, at most every few ticks: whoever of the side thinks first has it done for the rest */
	look(): void {
		const { world } = this
		if (world.tick - this.at < 3 && world.tick >= this.at) return
		this.at = world.tick
		const { team } = this
		this.ours = []
		this.theirs = []
		this.others = []
		this.beasts = []
		this.on = this.lanes.map((lane, i) => ({
			lane,
			ours: [],
			theirs: [],
			ourWalls: this.on[i]?.ourWalls ?? [],
			theirWalls: this.on[i]?.theirWalls ?? []
		}))
		if (world.tick - this.walked >= 15 || world.tick < this.walked) this.lookAtWalls()
		for (const one of world.units.values()) {
			if (!one.alive || one.hidden || !one.isUnit) continue
			const owner = world.player(one.owner)
			const ours = owner.team === team && !owner.neutral
			if (!ours && !world.isVisibleTo(one, team)) continue
			const { tags } = one.def
			if (one.def.hero && one.has(heroState)) (ours ? this.ours : this.theirs).push(one)
			else if (tags?.includes('minion')) this.line(one, ours)
			else if (tags?.includes('beast')) this.beasts.push(one)
			else if (!ours && !one.def.ignored && one.def.attacks?.length && !owner.neutral) this.others.push(one)
		}
		for (const hero of this.theirs) {
			const was = this.seen.get(hero.owner)
			const since = was && world.time - was.time < 0.6 ? was.since : world.time
			this.seen.set(hero.owner, { hero, at: { x: hero.pos.x, z: hero.pos.z }, time: world.time, since })
		}
		for (const [player, { hero }] of this.seen) if (!hero.alive) this.seen.delete(player)
		this.lookAtCamps()
		this.lookAtGround()
	}

	private line(one: Entity, ours: boolean): void {
		let best: LaneNow | undefined
		let [nearest, along] = [ON_LANE, 0]
		for (const now of this.on) {
			const measured = now.lane.measure(one.pos)
			if (measured.off < nearest) [best, nearest, along] = [now, measured.off, measured.along]
		}
		if (!best) return
		if (ours) {
			best.ours.push(one)
			best.front = Math.max(best.front ?? 0, along)
		} else {
			best.theirs.push(one)
			best.theirFront = Math.min(best.theirFront ?? Infinity, along)
		}
	}

	/** What stands is known to both sides: a tower's fall is told to everybody */
	private lookAtWalls(): void {
		const { world } = this
		this.walked = world.tick
		this.ourTowers = []
		this.theirTowers = []
		this.core = this.theirCore = undefined
		const walls = this.on.map(() => ({ ours: [] as Wall[], theirs: [] as Wall[] }))
		for (const keeper of [SIDES[this.side].keeper, SIDES[this.foe].keeper]) {
			const ours = keeper === SIDES[this.side].keeper
			for (const one of world.index.ownedBy(keeper)) {
				if (!one.alive) continue
				if (one.def.id === SHOP && ours) this.shop = one
				if (!ORDER.includes(one.def.id)) continue
				if (one.def.id === CORE) ours ? (this.core = one) : (this.theirCore = one)
				const shoots = !!one.def.attacks?.length
				if (shoots) (ours ? this.ourTowers : this.theirTowers).push(one)
				const wall = { one, at: 0, shoots, sheltered: sheltered(world, one) }
				const name = world.nameOf(one)?.split('.')[1]
				for (const [i, { lane }] of this.on.entries())
					if (!name || name === lane.name || this.on.length === 1)
						walls[i][ours ? 'ours' : 'theirs'].push({ ...wall, at: lane.measure(one.pos).along })
			}
		}
		for (const [i, now] of this.on.entries()) {
			now.ourWalls = walls[i].ours.sort((a, b) => b.at - a.at)
			now.theirWalls = walls[i].theirs.sort((a, b) => a.at - b.at)
		}
	}

	private lookAtCamps(): void {
		const { world } = this
		const camps = campsOf(world)
		if (this.camps.length !== camps.length)
			this.camps = camps.map(({ id, x, z, types }) => ({
				id,
				at: { x, z },
				kinds: types ?? [],
				ours: far({ x, z }, this.home) < far({ x, z }, this.theirHome) - 1,
				// (full from when they first wake)
				empty: world.time < CLOCK.camps ? CLOCK.camps - CLOCK.campsBack : undefined,
				members: []
			}))
		for (const camp of this.camps) {
			camp.members = camps[camp.id - 1]?.members ?? []
			if (world.fog.isVisible(this.team, camp.at.x, camp.at.z)) {
				const full = camp.members.some((id) => world.entities.get(id)?.alive)
				if (full) camp.empty = undefined
				else camp.empty ??= world.time
			} else if (camp.empty !== undefined && world.time >= camp.empty + CLOCK.campsBack) camp.empty = undefined
		}
	}

	private lookAtGround(): void {
		const { world, team } = this
		const before = this.hazards
		this.hazards = []
		const add = (id: number, x: number, z: number, reach: number) => {
			if (!world.fog.isVisible(team, x, z)) return
			this.hazards.push({ id, x, z, reach, since: before.find((one) => one.id === id)?.since ?? world.time })
		}
		const theirs = (caster: Entity) => world.player(caster.owner).team === SIDES[this.foe].team
		const size = (reach: unknown, level: number): number =>
			Array.isArray(reach) ? (reach[level - 1] ?? reach.at(-1)) : typeof reach === 'number' ? reach : 2
		for (const zone of world.zones) if (theirs(zone.caster)) add(zone.id, zone.x, zone.z, size(zone.effect.radius, zone.level))
		for (const late of world.delayed)
			if (theirs(late.caster)) {
				const reach = Math.max(0, ...late.effects.map((effect) => size((effect as { radius?: unknown }).radius ?? 0, late.level)))
				if (reach > 0) add(Math.round(late.point.x * 97 + late.point.z * 9973) * 8 + 1, late.point.x, late.point.z, reach)
			}
	}

	/** The camp's beasts that are up and in sight */
	membersOf(camp: CampNow): Entity[] {
		return camp.members.flatMap((id) => this.beasts.find((beast) => beast.id === id) ?? [])
	}

	/** Those of theirs near a place: in sight, or seen there a moment ago */
	foesNear(at: Vec2, cells: number, ago = 4): Entity[] {
		const found: Entity[] = []
		for (const { hero, at: last, time } of this.seen.values()) if (this.world.time - time <= ago && within(last, at, cells)) found.push(hero)
		return found
	}
	oursNear(at: Vec2, cells: number): Entity[] {
		return this.ours.filter((hero) => within(hero.pos, at, cells))
	}

	/** The odds of a fight at a place, 0 to 1: the heroes of both sides, what of the waves is by, and the towers that reach there */
	oddsAt(at: Vec2, cells = 11, with_?: Entity): number {
		const { world } = this
		let ours = 0
		let theirs = 0
		for (const hero of this.ours) if (within(hero.pos, at, cells) || hero === with_) ours += might(world, hero)
		const foes = this.foesNear(at, cells + 1)
		if (!foes.length) return 1
		for (const hero of foes) theirs += might(world, hero)
		for (const now of this.on) {
			for (const one of now.ours) if (within(one.pos, at, 7)) ours += MINION * might(world, one)
			for (const one of now.theirs) if (within(one.pos, at, 7)) theirs += MINION * might(world, one)
		}
		for (const one of this.others) if (within(one.pos, at, 7)) theirs += 0.5 * might(world, one)
		for (const tower of this.ourTowers) if (within(tower.pos, at, 8.5)) ours += 0.45 * might(world, tower)
		for (const tower of this.theirTowers) if (within(tower.pos, at, 8.5)) theirs += 0.45 * might(world, tower)
		return (ours * ours) / Math.max(1, ours * ours + theirs * theirs)
	}

	/** Whether a hero is up, of either side: a fall is told to everybody */
	standing(player: number): boolean {
		return !!heroOfPlayer(this.world, player)?.alive
	}

	laneNow(lane: Lane): LaneNow {
		return this.on.find((now) => now.lane === lane)!
	}
}

/** A gank as the side's computers know of it: the laner whose enemy it is joins in once it is on */
export interface Gank {
	by: number
	target: number
	lane: Lane
	on: boolean
	until: number
}

/** What a side does together once the lanes are broken */
export interface Plan {
	what: 'push' | 'defend'
	lane: Lane
	at: Vec2
	who: ReadonlySet<number>
	until: number
}

/** A side's sight of a world: one for all its computers */
const sights = new WeakMap<World, Partial<Record<Side, Sight>>>()
export function sightOf(world: World, side: Side): Sight {
	const both = sights.get(world) ?? {}
	sights.set(world, both)
	return (both[side] ??= new Sight(world, side))
}
