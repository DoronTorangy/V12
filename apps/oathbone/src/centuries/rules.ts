/** The Red Centuries, five against five: its rules, put together (`design/red-centuries/plan.md`). Nothing of the campaign's races is in it */
import {
	abilityChangesPack,
	type BuffDef,
	createGame,
	defaultItemsPack,
	groundObjectsPack,
	heroesPack,
	heroOf,
	lanesPack,
	type LaneWave,
	lastHitsPack,
	mobaStatsPack,
	movesPack,
	recallAbility,
	respawnPack,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { brain } from './brain'
import { HEROES } from './heroes/index'
import type { HeroPart } from './heroes/part'
import { itemAbilities, itemBuffs, items } from './items'
import { begin, components, hooks, systems } from './match'
import { laneMap } from './maps/lane'
import { CLOCK, fallenFor, GOLD, LAST_LEVEL, sideOf, xpForLevel } from './numbers'
import { report } from './report'
import { tiles } from './tiles'
import { CORE, units, WAVES } from './units'
import { vowBuffs, vows } from './vows'

/** Who walks out, by the wave's number: three in front, three who shoot, and a siege engine every third time; one more in front late */
export function waveOf(world: World, wave: LaneWave): string[] {
	const { front, shooter, siege } = WAVES[sideOf(world.player(wave.player).team)]
	const more = wave.number >= 36 ? 1 : 0
	return [...Array<string>(3 + more).fill(front), ...(wave.number % 3 === 0 ? [siege] : []), ...Array<string>(3).fill(shooter)]
}

/** What more than one hero does to others */
const common: BuffDef[] = [
	{ id: 'rc.stunned', name: 'Stunned', harmful: true, duration: 0.75, stun: true },
	{ id: 'rc.thrown', name: 'Lifted', harmful: true, duration: 1, stun: true, airborne: true },
	{ id: 'rc.rooted', name: 'Held', harmful: true, duration: 1, root: true },
	{ id: 'rc.slowed', name: 'Slowed', harmful: true, duration: 1, stacking: 'refresh', percent: { moveSpeed: -0.25 } }
]

const hero = ({ unit }: (typeof HEROES)[number]): UnitTypeDef => ({
	...unit,
	abilities: [...(unit.abilities ?? []), 'recall'],
	hero: { ...unit.hero!, maxLevel: LAST_LEVEL },
	inventory: 6,
	supply: 0,
	corpse: false,
	bounty: [GOLD.kill, GOLD.kill]
})
/** What the heroes bring, of one kind */
const all = <T>(what: (part: HeroPart) => T[] | undefined): T[] => HEROES.flatMap((part) => what(part) ?? [])

export const rules = createGame({
	id: 'red-centuries',
	name: 'The Red Centuries',
	version: '0.1.0',
	maxPlayers: 10,
	currency: 'gold',
	resources: [{ id: 'gold', name: 'Gold' }],
	tiles,
	units: [...HEROES.map(hero), ...units, ...all(({ units }) => units)],
	abilities: [
		...all(({ abilities }) => abilities),
		...vows,
		...itemAbilities,
		recallAbility({ name: 'Home', hotkey: 'B', duration: 6, cooldown: 1 })
	],
	buffs: [...common, ...all(({ buffs }) => buffs), ...vowBuffs, ...itemBuffs],
	items,
	report,
	brains: [brain],
	components: [...components, ...all(({ components }) => components)],
	systems: [...systems, ...all(({ systems }) => systems)],
	listeners: all(({ listeners }) => listeners),
	hooks: [...hooks, ...all(({ hooks }) => hooks)],
	packs: [
		heroesPack({
			maxHeroes: 1,
			maxHeroLevel: LAST_LEVEL,
			xpForLevel,
			xpRange: 14,
			shutdownGold: (_world, _victim, streak) => (streak < 3 ? 0 : Math.min(100 * (streak - 2), GOLD.streakMost)),
			buybackCost: (world, fallen) => (world.time < CLOCK.buyback ? undefined : { gold: 200 + 50 * (heroOf(fallen)?.level ?? 1) }),
			// once a match
			buybackCooldown: 1e6
		}),
		mobaStatsPack(),
		defaultItemsPack(),
		abilityChangesPack(),
		movesPack(),
		// walls that stop missiles, and what lies on the ground
		groundObjectsPack(),
		lanesPack({
			firstWave: CLOCK.firstWave,
			every: CLOCK.everyWave,
			wave: waveOf,
			cores: CORE,
			towers: (_world, { def }) => !!def.tags?.includes('tower')
		}),
		lastHitsPack({ deny: false }),
		respawnPack({ time: (_world, fallen) => fallenFor(heroOf(fallen)?.level ?? 1) })
	]
})

rules.maps({ lane: laneMap() })
rules.onStart((world) => begin(world))
