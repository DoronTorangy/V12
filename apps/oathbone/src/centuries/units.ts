/** What is on the map besides the heroes: the waves of both sides, which have the same numbers, and what stands in their way */
import type { Entity, UnitTypeDef, World } from '@v12-engine/engine'
import { items } from './items'
import type { Side } from './numbers'

/** Who walks in a wave of each side: the folk's own units, by role */
export const WAVES: Record<Side, { front: string; shooter: string; siege: string; giant: string }> = {
	sworn: { front: 'shoalguard', shooter: 'barbcaster', siege: 'conchbreaker', giant: 'clawtide' },
	forsworn: { front: 'gustcleaver', shooter: 'kitelancer', siege: 'boltwain', giant: 'thunderram' }
}

/** How fast a wave walks: slower than any hero */
const WALK = 3

const minion = (id: string, name: string, role: 'front' | 'shooter' | 'siege' | 'giant'): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	tags: ['minion', role],
	corpse: false,
	sight: 9,
	supply: 0,
	...{
		front: {
			radius: 0.42,
			stats: { health: 480, attackDamage: 12, attackSpeed: 0.8, attackRange: 0.6, moveSpeed: WALK },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
			bounty: [29, 29] as [number, number],
			xp: 160
		},
		shooter: {
			radius: 0.38,
			stats: { health: 300, attackDamage: 23, attackSpeed: 0.67, attackRange: 5.5, moveSpeed: WALK },
			attacks: [{ damagePoint: 0.5, acquisitionRange: 7, projectileSpeed: 15 }],
			bounty: [21, 21] as [number, number],
			xp: 85
		},
		siege: {
			radius: 0.7,
			stats: { health: 900, attackDamage: 40, attackSpeed: 0.5, attackRange: 7, armor: 20, moveSpeed: WALK },
			attacks: [{ damagePoint: 0.6, acquisitionRange: 8, projectileSpeed: 13 }],
			bounty: [84, 84] as [number, number],
			xp: 235
		},
		// walks with a lane's waves once their gatehouse there is broken
		giant: {
			radius: 1,
			stats: { health: 2200, attackDamage: 110, attackSpeed: 0.6, attackRange: 1.4, armor: 35, magicResist: 25, moveSpeed: WALK },
			attacks: [{ damagePoint: 0.45, acquisitionRange: 7 }],
			bounty: [126, 126] as [number, number],
			xp: 315
		}
	}[role]
})

const structure: Pick<UnitTypeDef, 'kind' | 'tags' | 'supply'> = { kind: 'building', tags: ['structure'], supply: 0 }

export const TOWER = 'rc.tower'
export const GATEHOUSE = 'rc.gatehouse'
export const CORE = 'rc.core'
export const CORE_TOWER = 'rc.coretower'
export const SHOP = 'rc.shop'
/** Who is down and waits to be back buys at home all the same. The traders in the jungle sell only to who comes to them */
export const sellsToFallen = (world: World, hero: Entity, shop: Entity): boolean => shop.def.id === SHOP && world.areAllies(shop.owner, hero.owner)

/** A tower's shot cannot be missed, and is a third of an early hero's health every 1.2 seconds or so */
const shoots = { attackSpeed: 0.83, attackRange: 7.5 }
const tower = [{ damagePoint: 0.1, acquisitionRange: 7.5, projectileSpeed: 20 }]

export const units: UnitTypeDef[] = [
	minion('shoalguard', 'Shoalguard', 'front'),
	minion('barbcaster', 'Barbcaster', 'shooter'),
	minion('conchbreaker', 'Conchbreaker', 'siege'),
	minion('gustcleaver', 'Gustcleaver', 'front'),
	minion('kitelancer', 'Kitelancer', 'shooter'),
	minion('boltwain', 'Boltwain', 'siege'),
	minion('clawtide', 'Clawtide', 'giant'),
	minion('thunderram', 'Thunderram', 'giant'),
	{
		...structure,
		id: TOWER,
		name: 'Tower',
		tags: ['structure', 'tower'],
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 3000, attackDamage: 165, armor: 40, magicResist: 40, ...shoots },
		attacks: tower,
		sight: 12,
		bounty: [250, 250],
		xp: 100
	},
	{
		...structure,
		id: GATEHOUSE,
		name: 'Gatehouse',
		tags: ['structure', 'gatehouse'],
		radius: 1.5,
		footprint: { w: 3, d: 3 },
		stats: { health: 3000, armor: 25, magicResist: 25 },
		sight: 10,
		bounty: [150, 150],
		xp: 100
	},
	{
		...structure,
		id: CORE_TOWER,
		name: 'Core tower',
		tags: ['structure', 'tower'],
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 2800, attackDamage: 190, armor: 45, magicResist: 45, ...shoots },
		attacks: tower,
		sight: 12,
		bounty: [100, 100],
		xp: 50
	},
	{
		...structure,
		id: CORE,
		name: 'Core',
		radius: 2,
		footprint: { w: 4, d: 4 },
		stats: { health: 4500, healthRegen: 4, armor: 20, magicResist: 20 },
		sight: 14
	},
	{
		...structure,
		id: SHOP,
		name: 'Shop',
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 1000 },
		invulnerable: true,
		ignored: true,
		sight: 4,
		// (what is for the road alone the traders in the jungle have)
		sells: items.filter(({ tags }) => !tags?.includes('trader')).map(({ id }) => id)
	}
]
