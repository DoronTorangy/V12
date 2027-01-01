/**
 * How the computer plays the mode: the engine's brain for lanes, and a way of its own with gold. It buys the moment it stands at its shop, a great item's
 * parts first, and with the purse for the next piece and nobody near it goes home for it
 */
import { type EntityState, inventorySlots, priceOf, snapshotOf, type Vec2 } from '@v12-engine/engine'
import { type Brain, consider, curve, defineGoal, defineModule, LANES, lanesBrainOf } from '@v12-engine/engine/ai'
import { GAOL_TYPE } from './gaol'
import { HEROES, PLACES } from './heroes/index'
import type { HeroPart } from './heroes/part'
import { altarAt, MIDDLE as CENTRE } from './maps/tithefield'
import { BONES, SIDE_IDS, SIDES } from './numbers'
import type { MatchTold } from './report'
import { SHOP } from './units'

/** What each kind of hero buys, in order, and two ways about it: by the hero's place among its kind */
const BUILDS: Record<HeroPart['build'] | 'team', readonly (readonly string[])[]> = {
	attack: [
		['rc.hangmanstring', 'rc.ninefoldstring', 'rc.kingsplitter', 'rc.marrowsaw', 'rc.gallowsrope', 'rc.siegenail'],
		['rc.hangmansand', 'rc.throatcutter', 'rc.kingsplitter', 'rc.nightglass', 'rc.gallowsrope', 'rc.marrowsaw']
	],
	magic: [
		['rc.hangmansand', 'rc.echoskull', 'rc.pyrelens', 'rc.drownedcrown', 'rc.blackwaterphial', 'rc.stoppedhourglass'],
		['rc.hangmansand', 'rc.blackwaterphial', 'rc.echoskull', 'rc.drownedcrown', 'rc.stoppedhourglass', 'rc.pyrelens']
	],
	sturdy: [
		['rc.shodboots', 'rc.gravebell', 'rc.mothshroud', 'rc.thornhide', 'rc.chainwinder', 'rc.skipstone'],
		['rc.herderboots', 'rc.skipstone', 'rc.thornhide', 'rc.mothshroud', 'rc.gravebell', 'rc.siegenail']
	],
	team: [
		['rc.herderboots', 'rc.mercyneedle', 'rc.drownedlantern', 'rc.stitchedshroud', 'rc.oathlink', 'rc.herdhorn'],
		['rc.shodboots', 'rc.oathlink', 'rc.herdhorn', 'rc.stitchedshroud', 'rc.drownedlantern', 'rc.mercyneedle']
	]
}
const helpers = new Set(PLACES.support)
/** The ways of a hero's kind, by the hero: the first is the hero's own. The shop shows them to a player */
export const waysOf = new Map(
	HEROES.map((part, i) => {
		const ways = BUILDS[helpers.has(part) ? 'team' : part.build]
		const own = ways[i % ways.length]
		return [part.unit.id, [own, ...ways.filter((way) => way !== own)]] as const
	})
)

/** A walk home for less than this is a walk for nothing */
const WORTH_IT = 1000
/** Nobody of theirs within so many cells before it turns its back */
const ALONE = 13
/** How near its shop's middle it buys: the engine's reach is 6 and the shop's own size */
const AT_SHOP = 6

const carriedBy = (hero: EntityState) => (snapshotOf(hero, inventorySlots)?.slots ?? []).flatMap((slot) => (slot ? [slot.item] : []))

/** The next thing to buy with so much gold, and what it costs: the great item whole where it can be had, else a part of it */
export function nextBuy(ai: Brain, hero: EntityState, gold: number): { item: string; price: number } | undefined {
	const { registry } = ai.view
	const carried = carriedBy(hero)
	const want = (waysOf.get(hero.type)?.[0] ?? BUILDS.attack[0]).find((item) => !carried.includes(item))
	if (!want) return undefined
	const whole = priceOf(registry, want, carried).price
	if (whole <= gold) return { item: want, price: whole }
	const spare = [...carried]
	for (const part of registry.item(want).from ?? []) {
		const had = spare.indexOf(part)
		if (had >= 0) {
			spare.splice(had, 1)
			continue
		}
		const { price } = priceOf(registry, part, carried)
		if (price <= gold) return { item: part, price }
	}
	return undefined
}

const near = (a: { x: number; z: number }, b: { x: number; z: number }, cells: number) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= cells * cells

const buying = defineModule({
	id: 'rc.buying',
	make: (ai) => {
		const shopping = new Set<number>()
		const gold = () => ai.view.me.resources[ai.purse.money] ?? 0
		const ownShop = () =>
			ai.view.all
				.known()
				.ofType(SHOP)
				.where((shop) => !ai.view.isHostile(shop))
				.first()
		ai.goals.add(
			defineGoal({
				id: 'rc.errand',
				weight: 9,
				urgent: true,
				commitment: 0,
				considerations: [consider('a hero with gold to spend', () => shopping.size, curve.step(1))],
				claims: { units: () => ai.view.mine.heroes().where((hero) => shopping.has(hero.id)).items },
				run: (_ai, claimed) => {
					for (const hero of claimed.units) ai.module(LANES)?.play.sendHome(hero)
				}
			})
		)
		return {
			id: 'rc.buying',
			phase: 'decide',
			think() {
				const shop = ownShop()
				if (!shop) return
				for (const hero of ai.view.mine.heroes().alive()) {
					const next = nextBuy(ai, hero, gold())
					if (near(hero, shop, AT_SHOP)) {
						shopping.delete(hero.id)
						if (next) ai.send({ type: 'buy', shop: shop.id, item: next.item, hero: hero.id })
						continue
					}
					const alone = !ai.view.hostile.alive().heroes().near(hero, ALONE).length
					if (!next) shopping.delete(hero.id)
					else if (alone && gold() >= WORTH_IT && (next.price >= WORTH_IT || gold() >= WORTH_IT * 1.5)) shopping.add(hero.id)
				}
			},
			save: () => [...shopping],
			restore: (data) => {
				for (const id of (data as number[]) ?? []) shopping.add(id)
			}
		}
	}
})

/**
 * The Oathbones: three of a side go to the pit together when one wakes, whoever is near a loose one takes it up, and who carries it walks it home. Each
 * brain has one hero, so each says for itself whether it goes, by its seat
 */
const GOES = new Set([3, 4, 5, 8, 9, 10])
/** Who of each side takes up the lamp */
const LIGHTS = new Set([4, 9])
/** Who of each side walks into the Last Door, and its middle arch */
const PAYS = new Set([5, 10])
const MIDDLE: Vec2 = { x: CENTRE, z: CENTRE }
/** So many seconds after its dawn they let a guardian be: there are lanes to hold */
const PATIENCE = 110
const bones = defineModule({
	id: 'rc.fetching',
	make: (ai) => {
		let to: Vec2 | undefined
		/** What to hit there before anything else, and whether to walk past everything on the way */
		let hit: number | undefined
		let walks = false
		ai.goals.add(
			defineGoal({
				id: 'rc.bone',
				weight: 8,
				urgent: true,
				commitment: 0,
				considerations: [consider('a bone to see to', () => (to ? 1 : 0), curve.step(1))],
				claims: { units: () => (to ? ai.view.mine.heroes().alive().items : []) },
				run: (_ai, claimed) => {
					if (!to) return
					for (const hero of claimed.units) {
						if (ai.tick - sent < 20) continue
						sent = ai.tick
						if (hit !== undefined) ai.send({ type: 'order', entities: [hero.id], order: { type: 'attack', target: hit } })
						else if (!near(hero, to, 0.8)) ai.send({ type: 'order', entities: [hero.id], order: { type: walks ? 'move' : 'attackMove', point: to } })
					}
				}
			})
		)
		let sent = -Infinity
		/** What to do in the pit, by what stands in it: the lantern put out, a mast when marked, the lamp for one of them */
		const trick = (hero: EntityState, pit: Vec2): void => {
			const there = (type: string) => ai.view.all.known().ofType(type).near(pit, 9)
			const has = (buff: string) => !!hero.buffs?.includes(buff)
			if (has('rc.marked')) {
				const mast = there('rc.mast').nearest(hero)
				if (mast) [to, walks] = [{ x: mast.x, z: mast.z }, true]
				return
			}
			if (has('rc.lamped')) {
				walks = true
				return
			}
			const lantern = there('rc.lantern').first()
			if (lantern) hit = lantern.id
			const lamp = there('rc.lamp').first()
			if (lamp && LIGHTS.has(ai.playerId)) [to, walks] = [{ x: lamp.x, z: lamp.z }, true]
		}
		return {
			id: 'rc.fetching',
			phase: 'decide',
			think() {
				const was = to
				to = undefined
				hit = undefined
				walks = false
				const match = (ai.view.report as { match?: MatchTold } | undefined)?.match
				const bone = match?.bone
				const hero = ai.view.mine.heroes().alive().first()
				if (!match || !hero) return
				const since = Math.min(...BONES.dawns.map((dawn) => ai.tick / ai.session.tickRate - dawn).filter((past) => past >= 0), Infinity)
				const fit = hero.health > ai.view.strength.statsOf(hero).health * 0.5
				const side = SIDE_IDS.find((id) => (SIDES[id].seats as readonly number[]).includes(ai.playerId))
				if (!side) return
				// the Last Door comes before all else, and the Gaol when it walks by
				const { door } = match
				if (door && (was || fit) && GOES.has(ai.playerId)) {
					if (door.phase !== 'open') to = { x: MIDDLE.x + 2, z: MIDDLE.z + 3 }
					else if (door.side === side && PAYS.has(ai.playerId)) [to, walks] = [MIDDLE, true]
					if (to) return
				}
				const gaol =
					match.gaol &&
					ai.view.all
						.known()
						.ofType(GAOL_TYPE)
						.near(hero, hero.buffs?.includes('rc.inside') ? 99 : 14)
						.first()
				if (gaol && (was || fit)) {
					to = { x: gaol.x, z: gaol.z }
					hit = gaol.id
					return
				}
				if (!bone) return
				const carries = bone.phase === 'carried' && bone.side === side && near(hero, bone, 1.5)
				if (carries) [to, walks] = [altarAt(side), true]
				else if (bone.phase === 'loose') [to, walks] = [near(hero, bone, 22) ? { x: bone.x, z: bone.z } : undefined, near(hero, bone, 7)]
				else if (bone.phase === 'carried') to = GOES.has(ai.playerId) && near(hero, bone, 20) && fit ? { x: bone.x, z: bone.z } : undefined
				else if (GOES.has(ai.playerId) && (was || fit) && (bone.phase === 'guarded' ? since < PATIENCE : (bone.in ?? 60) < 12)) {
					to = { x: bone.x, z: bone.z }
					if (bone.phase === 'guarded' && near(hero, bone, 16)) trick(hero, to)
				}
			}
		}
	}
})

export const brain = lanesBrainOf({
	id: 'rc.brain',
	lanes: { backAt: 0.3 },
	settings: { micro: { buyItems: false } },
	modules: [buying, bones]
})
