/**
 * The traders in the jungle: four of them, each in a ring of rock behind two who take a toll. Nobody buys there while either of those is up; once both are
 * down the stall is open to whoever comes, of either side, until they are back. What it has is for the road: things to drink, things to see by
 */
import { campsOf, shopStock, type Camp, type Entity, type SystemDef, type UnitTypeDef, type World } from '@v12-engine/engine'
import { items } from './items'
import { CLOCK } from './numbers'

export const TRADER = 'rc.trader'
/** What it sells: its own, and what home has for the road as well */
export const TRADER_WARES: readonly string[] = [
	...items.filter(({ tags }) => tags?.includes('trader')).map(({ id }) => id),
	'rc.bloodbread',
	'rc.watchcandle',
	'rc.blinddust'
]

export const traderUnits: UnitTypeDef[] = [
	{
		id: TRADER,
		name: 'Wandering Trader',
		kind: 'building',
		tags: ['structure', 'trader'],
		supply: 0,
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 1000 },
		invulnerable: true,
		ignored: true,
		sight: 4,
		sells: [...TRADER_WARES]
	}
]

/** The camp before a stall is called as it is: `trader.0` */
export const isToll = (camp: Camp): boolean => !!camp.name?.startsWith('trader.')
/**
 * Whether its guards have been there and are down: before the jungle wakes nobody is there to be beaten, and the stall is shut. It shuts when they are due,
 * though somebody stand in their place and keep them away
 */
const beaten = (world: World, { members, clearedAt }: Camp): boolean =>
	members.length > 0 && clearedAt !== undefined && world.time - clearedAt < CLOCK.campsBack
/** The stall a camp stands before */
export const stallOf = (world: World, camp: Camp): Entity | undefined => world.named(camp.name!.replace('trader', 'stall'))

export const traderSystems: SystemDef[] = [
	{
		// (a stall without wares is no shop: nobody can open it, and no computer takes it for one)
		name: 'rc.traders',
		every: 10,
		update(world) {
			for (const camp of campsOf(world)) {
				if (!isToll(camp)) continue
				const stall = stallOf(world, camp)
				if (!stall) continue
				const open = beaten(world, camp)
				if (open === stall.has(shopStock)) continue
				if (open)
					stall.set(
						shopStock,
						TRADER_WARES.map((item) => ({ item, count: 1, restock: 0 }))
					)
				else stall.remove(shopStock)
			}
		}
	}
]
