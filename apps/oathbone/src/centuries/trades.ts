/**
 * Who a hero is decides what they make of an item: a mender with a headsman's axe is still a mender. Nothing is forbidden, and the shop shows each hero the
 * numbers it comes to for them (`look/item.tsx`). By hero, and not in the heroes' own files, so that it can be read in one place
 */
import type { Entity, StatChange, StatField, StatKey } from '@v12-engine/engine'
import { inventorySlots } from '@v12-engine/engine'
import { HEROES } from './heroes/index'
import { resourceOf } from './resources'

export type Trade = 'fighter' | 'marksman' | 'assassin' | 'mage' | 'tank' | 'support'
/** What of an item is worth more to one than to another: what it gives to hit with, and what it gives to magic */
export type Share = 'attack' | 'magic'

export const TRADES: Readonly<Record<string, Trade>> = {
	tidesworn: 'tank',
	aldrec: 'fighter',
	reefpiker: 'fighter',
	glazewarden: 'tank',
	veildancer: 'fighter',
	herdfather: 'tank',
	cinderhart: 'fighter',
	silkreaver: 'assassin',
	thornmantle: 'assassin',
	motherrend: 'mage',
	stormshepherd: 'mage',
	krakenbride: 'mage',
	fusewick: 'mage',
	duskregent: 'mage',
	skarneth: 'mage',
	whalebane: 'marksman',
	skyquiver: 'marksman',
	slagbarrel: 'marksman',
	hawkflint: 'marksman',
	spitejaw: 'marksman',
	glazemother: 'support',
	palewing: 'support',
	deepcaller: 'support',
	drumcaller: 'support',
	liarmouth: 'support'
}
export const tradeOf = (hero: string | undefined): Trade | undefined => (hero === undefined ? undefined : TRADES[hero])

/** The part each has of what an item gives. Health, armor, speed and sooner abilities are worth the same to everybody */
const SHARES: Readonly<Record<Trade, Readonly<Record<Share, number>>>> = {
	fighter: { attack: 1, magic: 1 },
	marksman: { attack: 1, magic: 1 },
	assassin: { attack: 1, magic: 1 },
	mage: { attack: 0.5, magic: 1 },
	tank: { attack: 0.7, magic: 0.7 },
	support: { attack: 0.5, magic: 1 }
}
/** What a support gets on top from each item that is for the team, whichever it is */
export const HELPER: StatChange = { stats: { healShieldPower: 0.06, abilityHaste: 4 } }

const OF: Partial<Record<StatKey, Share>> = {
	attackDamage: 'attack',
	attackSpeed: 'attack',
	critChance: 'attack',
	critDamage: 'attack',
	lifeSteal: 'attack',
	abilityPower: 'magic'
}
/** What a hero makes of something, for who is asked about nobody all of it */
export const shareFor = (hero: string | undefined, of: Share): number => {
	const trade = tradeOf(hero)
	return trade ? SHARES[trade][of] : 1
}
let without: ReadonlySet<string> | undefined
/** Whether a hero pays with something else than mana, or with nothing: there is no mana to give them */
export const isManaless = (hero: string | undefined): boolean =>
	hero !== undefined && (without ??= new Set(HEROES.flatMap(({ unit }) => (resourceOf(unit).scheme === 'mana' ? [] : [unit.id])))).has(hero)
/** The same of a stat an item gives */
export const shareOfStat = (hero: string | undefined, stat: string): number => {
	if (stat === 'mana' || stat === 'manaRegen') return isManaless(hero) ? 0 : 1
	const of = OF[stat as StatKey]
	return of ? shareFor(hero, of) : 1
}

/** Of the items, what has to do with this: known to the module that has them (`items.ts`) */
interface Ware {
	id: string
	bonus?: StatChange
	tags?: string[]
}
const scaled = (hero: string, values: StatChange['stats']): StatChange['stats'] | undefined => {
	const off: Record<string, number> = {}
	for (const [stat, much] of Object.entries(values ?? {})) {
		const share = shareOfStat(hero, stat)
		if (share !== 1) off[stat] = -much! * (1 - share)
	}
	return Object.keys(off).length ? off : undefined
}

/** What is taken off an item's stats for a hero, and put on for who helps: added up with the rest of their stats */
export function tradeField(wares: readonly Ware[]): StatField {
	const known = new Map<string, readonly StatChange[]>()
	const changesOf = (hero: string, item: string): readonly StatChange[] => {
		const key = `${hero} ${item}`
		let changes = known.get(key)
		if (!changes) {
			const ware = wares.find(({ id }) => id === item)
			const [stats, percent] = [scaled(hero, ware?.bonus?.stats), scaled(hero, ware?.bonus?.percent)]
			changes = [
				...(stats || percent ? [{ ...(stats && { stats }), ...(percent && { percent }) }] : []),
				...(tradeOf(hero) === 'support' && ware?.tags?.includes('team') ? [HELPER] : [])
			]
			known.set(key, changes)
		}
		return changes
	}
	return {
		id: 'rc.trades',
		// (what is carried is looked at by the engine itself; this only says that there is something to add)
		stamp: (one: Entity) => (tradeOf(one.def.id) && one.has(inventorySlots) ? 1 : 0),
		add(_world, one, sum) {
			if (!tradeOf(one.def.id)) return
			for (const slot of one.get(inventorySlots) ?? []) if (slot) for (const change of changesOf(one.def.id, slot.item)) sum.add(change)
		}
	}
}
