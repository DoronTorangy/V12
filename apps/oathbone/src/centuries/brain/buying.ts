/** What the computers buy, and when they have the gold for it. The shop shows a player the same ways (`waysOf`) */
import { type Entity, inventorySlots, priceOf, shopNear, type World } from '@v12-engine/engine'
import { HEROES, PLACES } from '../heroes/index'
import type { HeroPart } from '../heroes/part'
import { TRADER } from '../traders'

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

/** Bread for the lane: so many at the start, and until this minute */
const BREAD = { item: 'rc.bloodbread', many: 2, until: 12 * 60 }

export const carriedBy = (hero: Entity): string[] => (hero.get(inventorySlots) ?? []).flatMap((slot) => (slot ? [slot.item] : []))

/** The next thing to buy with so much gold, and what it costs: the great item whole where it can be had, else a part of it, else bread */
export function nextBuy(world: World, hero: Entity, gold: number): { item: string; price: number } | undefined {
	const { registry } = world
	const carried = carriedBy(hero)
	const room = carried.length < 6
	const want = (waysOf.get(hero.def.id)?.[0] ?? BUILDS.attack[0]).find((item) => !carried.includes(item))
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
