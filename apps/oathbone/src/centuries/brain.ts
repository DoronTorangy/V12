/**
 * How the computer plays the mode: the engine's brain for lanes, and a way of its own with gold. It buys the moment it stands at its shop, a great item's
 * parts first, and with the purse for the next piece and nobody near it goes home for it
 */
import { type EntityState, inventorySlots, priceOf, snapshotOf } from '@v12-engine/engine'
import { type Brain, consider, curve, defineGoal, defineModule, LANES, lanesBrainOf } from '@v12-engine/engine/ai'
import { SHOP } from './units'

const ATTACK = ['rc.wornboots', 'rc.ninefoldstring', 'rc.skipstone', 'rc.echoskull']
const MAGIC = ['rc.wornboots', 'rc.echoskull', 'rc.skipstone', 'rc.ninefoldstring']
const STURDY = ['rc.wornboots', 'rc.skipstone', 'rc.echoskull', 'rc.ninefoldstring']
/** What each hero buys, in order */
const BUILDS: Record<string, readonly string[]> = { tidesworn: STURDY, skyquiver: ATTACK, stormshepherd: MAGIC, palewing: MAGIC }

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
	const want = (BUILDS[hero.type] ?? ATTACK).find((item) => !carried.includes(item))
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

export const brain = lanesBrainOf({
	id: 'rc.brain',
	lanes: { backAt: 0.3 },
	settings: { micro: { buyItems: false } },
	modules: [buying]
})
