/** What the computers buy, and when they have the gold for it. The shop shows a player the same ways (`waysOf`) */
import { type Entity, inventorySlots, priceOf, shopNear, type World } from '@v12-engine/engine'
import { HEROES } from '../heroes/index'
import { TRADER } from '../traders'
import { type Trade, tradeOf } from '../trades'

/** What is bought, in order: boots and five great items */
const WAYS = {
	shooting: ['rc.hangmanstring', 'rc.ninefoldstring', 'rc.kingsplitter', 'rc.marrowsaw', 'rc.gallowsrope', 'rc.siegenail'],
	felling: ['rc.hangmansand', 'rc.throatcutter', 'rc.kingsplitter', 'rc.nightglass', 'rc.gallowsrope', 'rc.marrowsaw'],
	// (into the middle of them, and out again alive)
	wading: ['rc.shodboots', 'rc.gallowsrope', 'rc.siegenail', 'rc.skipstone', 'rc.marrowsaw', 'rc.gravebell'],
	hunting: ['rc.herderboots', 'rc.nightglass', 'rc.throatcutter', 'rc.skipstone', 'rc.kingsplitter', 'rc.mothshroud'],
	burning: ['rc.hangmansand', 'rc.echoskull', 'rc.pyrelens', 'rc.drownedcrown', 'rc.blackwaterphial', 'rc.stoppedhourglass'],
	soaking: ['rc.hangmansand', 'rc.blackwaterphial', 'rc.echoskull', 'rc.drownedcrown', 'rc.stoppedhourglass', 'rc.pyrelens'],
	standing: ['rc.shodboots', 'rc.gravebell', 'rc.mothshroud', 'rc.thornhide', 'rc.chainwinder', 'rc.skipstone'],
	catching: ['rc.herderboots', 'rc.skipstone', 'rc.thornhide', 'rc.chainwinder', 'rc.gravebell', 'rc.mothshroud'],
	mending: ['rc.herderboots', 'rc.mercyneedle', 'rc.stitchedshroud', 'rc.drownedlantern', 'rc.oathlink', 'rc.herdhorn'],
	leading: ['rc.shodboots', 'rc.oathlink', 'rc.herdhorn', 'rc.stitchedshroud', 'rc.drownedlantern', 'rc.mercyneedle'],
	// (who neither heals nor shields, and is worth what they start)
	starting: ['rc.shodboots', 'rc.herdhorn', 'rc.chainwinder', 'rc.oathlink', 'rc.stitchedshroud', 'rc.drownedlantern']
} as const satisfies Record<string, readonly string[]>
type Way = keyof typeof WAYS

/** What each trade buys, and another way about it */
const BY_TRADE: Record<Trade, readonly [Way, Way]> = {
	fighter: ['shooting', 'wading'],
	marksman: ['shooting', 'felling'],
	assassin: ['felling', 'hunting'],
	mage: ['soaking', 'burning'],
	tank: ['standing', 'catching'],
	support: ['mending', 'leading']
}
/** Those who are better off another way than their trade */
const OWN: Record<string, readonly [Way, Way]> = {
	// (Aldrec strikes seldom and hard, and Harrow, Cobb and Grin live by their abilities)
	aldrec: ['felling', 'wading'],
	whalebane: ['felling', 'shooting'],
	slagbarrel: ['felling', 'shooting'],
	spitejaw: ['felling', 'shooting'],
	thornmantle: ['shooting', 'hunting'],
	stormshepherd: ['burning', 'soaking'],
	fusewick: ['burning', 'soaking'],
	skarneth: ['burning', 'soaking'],
	// (who catches and who starts a fight)
	herdfather: ['catching', 'standing'],
	glazewarden: ['catching', 'standing'],
	deepcaller: ['starting', 'leading'],
	drumcaller: ['leading', 'mending'],
	liarmouth: ['starting', 'leading']
}
/** The ways of each hero: the first is the hero's own. The shop shows them to a player */
export const waysOf = new Map<string, readonly (readonly string[])[]>(
	HEROES.map(({ unit: { id } }) => [id, (OWN[id] ?? BY_TRADE[tradeOf(id) ?? 'fighter']).map((way) => WAYS[way])])
)

/** Bread for the lane: so many at the start, and until this minute */
const BREAD = { item: 'rc.bloodbread', many: 2, until: 12 * 60 }

export const carriedBy = (hero: Entity): string[] => (hero.get(inventorySlots) ?? []).flatMap((slot) => (slot ? [slot.item] : []))

/** The next thing to buy with so much gold, and what it costs: the great item whole where it can be had, else a part of it, else bread */
export function nextBuy(world: World, hero: Entity, gold: number): { item: string; price: number } | undefined {
	const { registry } = world
	const carried = carriedBy(hero)
	const room = carried.length < 6
	const want = (waysOf.get(hero.def.id)?.[0] ?? WAYS.shooting).find((item) => !carried.includes(item))
	if (want) {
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
			if (price <= gold && room) return { item: part, price }
		}
	}
	const bread = carried.filter((item) => item === BREAD.item).length
	if (world.time < BREAD.until && carried.length < 4 && bread < BREAD.many) {
		const { price } = priceOf(registry, BREAD.item, carried)
		if (price <= gold) return { item: BREAD.item, price }
	}
	return undefined
}

/** What a computer takes along from a trader, one of each, while it has room for it and gold to spare */
const ROAD = ['rc.redphial', 'rc.harefootoil', 'rc.barkdraught'] as const
export function roadBuy(world: World, hero: Entity, gold: number): { shop: Entity; item: string } | undefined {
	const carried = carriedBy(hero)
	if (carried.length > 4) return undefined
	const shop = shopNear(world, hero)
	if (shop?.def.id !== TRADER) return undefined
	const item = ROAD.find((id) => !carried.includes(id) && (world.registry.item(id).cost?.gold ?? Infinity) <= gold)
	return item ? { shop, item } : undefined
}
