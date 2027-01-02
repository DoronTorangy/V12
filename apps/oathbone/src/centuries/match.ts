/** A match as it goes: who plays which hero, what is paid by itself, home, and holds that do not add up to forever */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type Entity,
	grantAbility,
	heroState,
	homeOf,
	type SystemDef,
	type World
} from '@v12-engine/engine'
import { isHeroId, PLACES } from './heroes/index'
import { CLOCK, GOLD, HOME, LAST_HIT, LONG_NIGHT, MINION_BLOWS, MINION_GROWTH, SIDE_IDS, SIDES } from './numbers'
import { VOW_IDS } from './vows'

/** What a player picked before the match */
export interface Pick {
	hero: string
	vow: string
}

export const SEATS: readonly number[] = SIDE_IDS.flatMap((side) => [...SIDES[side].seats])

/** In a room, what stands for no hero in particular: one is drawn as the match begins */
export const DRAWN = 'drawn'

/** The hero a player plays, fallen or not */
export function heroOfPlayer(world: World, player: number): Entity | undefined {
	for (const hero of world.index.with(heroState, player)) return hero
	return undefined
}

/** Puts the hero of every seat (or of these only) down at home, with what they start with; who has one already keeps it */
export function begin(world: World, picks: Partial<Record<number, Partial<Pick>>> = {}, seats: readonly number[] = SEATS): void {
	for (const player of world.players.values()) {
		if (!seats.includes(player.id) || heroOfPlayer(world, player.id)) continue
		const home = homeOf(world, player.id)
		if (!home) continue
		const pick = picks[player.id]
		const team = SIDE_IDS.map((side) => SIDES[side]).find(({ team }) => team === player.team)!
		const place = (team.seats as readonly number[]).indexOf(player.id)
		// (who picked nobody gets one of those made for their place: drawn, so that no two matches are between the same ten)
		// (nor one whom somebody of their side has picked, from whatever place)
		const taken = team.seats.map((seat) => seat !== player.id && picks[seat]?.hero)
		const made = Object.values(PLACES)[place].filter(({ unit }) => !taken.includes(unit.id))
		const drawn = made[world.rng.int(0, made.length - 1)].unit.id
		const hero = world.spawn(isHeroId(pick?.hero) ? pick.hero : drawn, player.id, {
			x: home.x,
			z: home.z + (place - 2) * 1.3
		})
		grantAbility(world, hero, pick?.vow && VOW_IDS.includes(pick.vow) ? pick.vow : VOW_IDS[0])
		player.resources.gold = GOLD.start
	}
}

/** When somebody was last held, so that a second hold soon after is half as long */
const held = defineComponent<{ until: number }>({ id: 'rc.held' })
const AGAIN = 4

/** A minute's growth of a minion, by its level: the minutes played as it came out */
const byMinute = (part: number): number[] => Array.from({ length: 60 }, (_, minute) => part * (minute + 1))
export const matchBuffs: BuffDef[] = [
	{ id: 'rc.grown', name: 'Grown', percent: { health: byMinute(MINION_GROWTH.health), attackDamage: byMinute(MINION_GROWTH.damage) } },
	{ id: 'rc.unmoved', name: 'Unmoved', description: 'Nothing holds, drags or throws it', unstoppable: true, dispellable: false },
	{ id: 'rc.outward', name: 'Setting out', duration: 7, stacking: 'refresh', percent: { moveSpeed: 0.45 } }
]

export const components = [held]

/** Whether a hero stands near enough to a minion to have its last hit */
function heroAgainst(world: World, { owner, pos }: Entity): boolean {
	const { team } = world.player(owner)
	for (const hero of world.index.with(heroState))
		if (hero.alive && world.player(hero.owner).team !== team && (hero.pos.x - pos.x) ** 2 + (hero.pos.z - pos.z) ** 2 < MINION_BLOWS.reach ** 2)
			return true
	return false
}

export const hooks = [
	defineHook({
		hook: 'beforeBuff',
		id: 'rc.holds',
		run(world, event) {
			const { buff, target } = event
			if (event.cancelled || !buff.harmful || !target.has(heroState)) return
			if (!buff.stun && !buff.root && !buff.control && !buff.suppress) return
			if (world.time < (target.get(held)?.until ?? 0)) event.duration /= 2
			target.set(held, { until: world.time + event.duration + AGAIN })
		}
	}),
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.blows',
		run(world, event) {
			const ofMinions = !!event.target.def.tags?.includes('minion')
			if (ofMinions && event.attack && event.source?.has(heroState)) event.amount += LAST_HIT.more
			if (!event.source?.def.tags?.includes('minion')) return
			if (ofMinions) {
				if (!heroAgainst(world, event.target)) {
					event.amount *= MINION_BLOWS.alone
					return
				}
				const nearly = event.target.health < event.target.maxHealth * MINION_BLOWS.nearly
				event.amount *= nearly ? MINION_BLOWS.nearlyDown : MINION_BLOWS.minion
			} else if (event.target.isStructure) event.amount *= MINION_BLOWS.structure
			else if (event.target.has(heroState)) event.amount *= MINION_BLOWS.hero
		}
	}),
	// what stands on the map for all to know (towers, gatehouses, cores, every shop) is seen through the fog, and as it is now. Who walks is not
	defineHook({
		hook: 'visible',
		id: 'rc.landmarks',
		run(_world, asked) {
			if (asked.entity.def.tags?.includes('structure')) asked.visible = true
		}
	}),
	// what a whole side comes for is not dragged off by one hero
	defineHook({
		hook: 'spawn',
		id: 'rc.unmoved',
		run(world, one) {
			if (one.def.tags?.some((tag) => tag === 'guardian' || tag === 'gaol' || tag === 'host')) applyBuff(world, one, 'rc.unmoved', Infinity, one)
		}
	}),
	// a minion comes out as strong as the hour it comes at
	defineHook({
		hook: 'spawn',
		id: 'rc.grown',
		run(world, one) {
			if (!one.def.tags?.includes('minion')) return
			const level = Math.floor(world.time / 60)
			if (level > 0) applyBuff(world, one, 'rc.grown', Infinity, one, level)
		}
	})
]

export const systems: SystemDef[] = [
	{
		name: 'rc.pay',
		every: 30,
		update(world, dt) {
			if (world.time < CLOCK.firstWave) return
			for (const player of world.players.values())
				if (SEATS.includes(player.id)) player.resources.gold = (player.resources.gold ?? 0) + GOLD.second * dt
		}
	},
	{
		name: 'rc.home',
		every: 15,
		update(world, dt) {
			for (const hero of world.index.with(heroState)) {
				if (!hero.alive || hero.hidden) continue
				const home = homeOf(world, hero.owner)
				if (!home || (hero.pos.x - home.x) ** 2 + (hero.pos.z - home.z) ** 2 > HOME.reach ** 2) continue
				applyBuff(world, hero, 'rc.outward', 7, hero)
				if (hero.health < hero.maxHealth) world.heal(hero, hero.maxHealth * HOME.part * dt)
				if (hero.mana < hero.maxMana) hero.mana = Math.min(hero.maxMana, hero.mana + hero.maxMana * HOME.part * dt)
			}
		}
	},
	{
		name: 'rc.longNight',
		every: 30,
		update(world) {
			if (world.time >= LONG_NIGHT.from && !world.clock.stopped) world.clock.stop()
		}
	}
]
