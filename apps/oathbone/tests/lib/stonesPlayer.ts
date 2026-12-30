/** Somebody simple who plays "The Dead Get Up": everybody to one stone after another, then to whichever is lost, then the herds, nearest first */
import { captureOf, castRange, type Entity, hasBuff, type Vec2, type World } from '@v12-engine/engine'
import { away, order, savedOf } from '../../src/game/lib/index'
import { CAMP, FORD, HUB, RIDER, type Stone, STONES } from '../../src/game/missions/stones/places'
import { ALLY, PLAYER } from '../../src/ids'
import { play } from './world'

export const quests = (world: World) => Object.fromEntries(world.objectives.of(PLAYER).map(({ id, status }) => [id.split('.').at(-1), status]))
export const lostBy = (world: World) => world.objectives.of(PLAYER).find(({ status, required }) => required && status === 'failed')?.reason?.key
export const isOver = (world: World) => world.winner !== null || world.player(PLAYER).defeated
/** Who can fight */
export const mine = (world: World): Entity[] =>
	world.find({ owner: PLAYER }).filter((one) => one.alive && one.isUnit && !!one.def.attacks?.length && !one.def.tags?.includes('worker'))
const foesNear = (world: World, near: Vec2, radius: number) =>
	world.query({ near, radius, is: 'enemy', of: PLAYER, kinds: ['unit'] }).filter((one) => !one.def.ignored && one.def.id !== 'tidesworn')

/** Casts what is ready where there is somebody to cast it at */
function casts(world: World): void {
	for (const hero of mine(world).filter((one) => one.def.hero)) {
		for (const { id: ability, level } of hero.abilities.filter((state) => state.level > 0 && state.cooldown <= 0)) {
			const def = world.registry.ability(ability)
			const foes = foesNear(world, hero.pos, def.target === 'none' ? 3 : castRange(world, hero, def, level))
			if (foes.length < (def.target === 'unit' ? 1 : 2)) continue
			const { id: target, pos } = foes[foes.length - 1]
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', ability, target, point: { x: pos.x, z: pos.z } } })
			break
		}
	}
}

const isOurs = (world: World, stone: Stone) => [PLAYER, ALLY].includes(captureOf(world, stone)?.owner ?? -1)

/** The wounded, in the order they are in (`wounded.ts`): `countsCows` looks who they are as the day begins */
const WOUNDED = new WeakMap<World, number[]>()
export const woundedAt = (world: World, nth: number): Entity | undefined => {
	const one = world.get(WOUNDED.get(world)?.[nth])
	return one?.alive ? one : undefined
}
/** Which of the wounded each of two riders fetches, in the order they are ridden to */
const ROUNDS = [
	[5, 2],
	[1, 0]
] as const
/**
 * Two riders for the wounded, once the game has asked for them: each rides to two, waits whenever somebody falls behind, and brings them to the
 * camp. Gives who they are, for nobody else to order them about
 */
function fetches(world: World, riders: number[]): number[] {
	if (quests(world).wounded !== 'open') return []
	const alive = (id: number) => !!world.get(id)?.alive
	const free = mine(world).filter((one) => one.def.id === RIDER && !riders.includes(one.id))
	return ROUNDS.flatMap((round, i) => {
		const id = riders[i] !== undefined && alive(riders[i]) ? riders[i] : free.sort((a, b) => b.health - a.health || a.id - b.id).shift()?.id
		const rider = world.get(id)
		if (!rider) return []
		const left = round.filter((nth) => savedOf(world, `wounded-${nth}`).left)
		const out = left.map((nth) => woundedAt(world, nth)).filter((one) => !!one)
		const lies = out.find((one) => hasBuff(one, 'lies-wounded'))
		const behind = out.filter((one) => !hasBuff(one, 'lies-wounded')).sort((a, b) => away(b.pos, rider.pos) - away(a.pos, rider.pos))[0]
		const to = behind && away(behind.pos, rider.pos) > 9 ? behind.pos : (lies?.pos ?? { x: CAMP.x, z: CAMP.z + 12 })
		order(world, [rider], { type: 'move', point: { x: to.x, z: to.z } })
		return [rider.id]
	})
}

/** Takes the stones in their order; then most of them stand at the hub and the rest take back what is lost. Trains whatever there is gold for */
export function untilNoon(world: World, stop: () => boolean = () => false, { careful = false } = {}): void {
	let riders: number[] = []
	const plan = ['south', 'hub', 'west', 'north', 'river'] as const
	for (let second = 0; second < 900 && !isOver(world) && quests(world).herds === undefined && !stop(); second++) {
		const lost: Stone[] = plan.filter((stone) => !isOurs(world, stone))
		const holds = quests(world).hold !== undefined
		if (second % 4 === 0) {
			const isFresh = (one: Entity) => one.health > one.maxHealth * 0.4
			riders = careful ? fetches(world, riders) : []
			const army = mine(world).filter((one) => !riders.includes(one.id))
			const goes = (all: Entity[], to: Vec2) => order(world, all.filter(isFresh), { type: 'attackMove', point: { x: to.x + 2.5, z: to.z - 2.5 } })
			if (!holds) goes(army, lost.length ? STONES[lost[0]] : HUB)
			else {
				// (the hub first, with everybody; the river is too far for anybody)
				const foes = (stone: Stone) => foesNear(world, STONES[stone], 12).length
				const gone = lost.filter((stone) => stone !== 'river').sort((a, b) => foes(a) - foes(b))
				const [first] = lost.includes('hub') ? (['hub'] as const) : gone
				const stay = (one: Entity, i: number) =>
					first === 'hub' || !first || (gone.length > 1 ? !one.def.hero && i % 5 < 1 : one.def.hero || i % 5 < 2)
				goes(army.filter(stay), HUB)
				if (first)
					goes(
						army.filter((one, i) => !stay(one, i)),
						STONES[first]
					)
			}
			order(
				world,
				army.filter((one) => one.def.hero && !isFresh(one)),
				{ type: 'move', point: { x: CAMP.x, z: CAMP.z + 12 } }
			)
		} else casts(world)
		const [ring] = world.find({ owner: PLAYER, type: 'bloodingring' })
		if (ring?.alive && second % 5 === 0)
			world.issue({ type: 'train', player: PLAYER, building: ring.id, unitType: second % 3 ? 'gustcleaver' : 'kitelancer' })
		play(world, 1)
	}
}

/** The herds still on this side, by their middles, the nearest to the ford first: `size` cows are born one after another */
function herdsHere(world: World, size = 4): Vec2[] {
	const cows = world.find({ type: 'herdcow' }).filter((one) => one.alive && !one.hidden && one.pos.z < FORD.z + 13)
	const first = FIRST.get(world) ?? 0
	const herds = new Map<number, Entity[]>()
	for (const cow of cows) {
		const herd = Math.floor((cow.id - first) / size)
		herds.set(herd, [...(herds.get(herd) ?? []), cow])
	}
	const mean = (all: readonly Entity[], of: 'x' | 'z') => all.reduce((sum, { pos }) => sum + pos[of], 0) / all.length
	return [...herds.values()].map((all) => ({ x: mean(all, 'x'), z: mean(all, 'z') })).sort((a, b) => away(a, FORD) - away(b, FORD))
}
/** The first cow there was */
const FIRST = new WeakMap<World, number>()
export function countsCows(world: World): void {
	FIRST.set(world, Math.min(...world.find({ type: 'herdcow' }).map(({ id }) => id)))
	const lying = world.find({}).filter((one) => hasBuff(one, 'wounded'))
	WOUNDED.set(
		world,
		lying.map(({ id }) => id).sort((a, b) => a - b)
	)
}

/** Two bands, each behind the herd it can bring over next; Torrun ahead of his */
export function drives(world: World, watch: () => void = () => {}): void {
	for (let second = 0; second < 500 && !isOver(world); second++) {
		watch()
		if (second % 3 === 0) {
			const army = mine(world)
			// (enough are over: from then on it is the ford, and the last herds run by themselves)
			const herds = quests(world).ford === undefined ? herdsHere(world) : []
			const bands = [army.filter((one, i) => one.def.hero || i % 3 !== 0), army.filter((one, i) => !one.def.hero && i % 3 === 0)]
			bands.forEach((band, i) => {
				const herd = herds[i] ?? herds[0]
				const isTorrun = (one: Entity) => one.def.id === 'stormshepherd'
				if (!herd) {
					// (whoever bleeds goes across: nobody needs him on this side any more)
					const bleeds = (one: Entity) => isTorrun(one) && one.health < one.maxHealth * 0.6
					order(
						world,
						band.filter((one) => !bleeds(one)),
						{ type: 'attackMove', point: { x: FORD.x + (i ? 5 : -5), z: FORD.z - 3 } }
					)
					return order(world, band.filter(bleeds), { type: 'move', point: { x: FORD.x, z: FORD.z + 14 } })
				}
				const type = foesNear(world, herd, 6).length > 2 ? 'attackMove' : 'move'
				order(
					world,
					band.filter((one) => !isTorrun(one)),
					{ type, point: { x: herd.x, z: herd.z + 2 } }
				)
				// (he keeps ahead of what comes after them, and among his own once he bleeds)
				const hurt = band.some((one) => isTorrun(one) && one.health < one.maxHealth * 0.55)
				const middle = {
					x: band.reduce((sum, one) => sum + one.pos.x, 0) / band.length,
					z: band.reduce((sum, one) => sum + one.pos.z, 0) / band.length
				}
				order(world, band.filter(isTorrun), { type: 'move', point: hurt ? middle : { x: herd.x, z: herd.z + 3 } })
			})
		} else casts(world)
		play(world, 1)
	}
}
