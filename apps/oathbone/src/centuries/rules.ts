/** The Red Centuries, five against five: its rules, put together (`design/red-centuries/plan.md`). Nothing of the campaign's races is in it */
import {
	abilityChangesPack,
	type BuffDef,
	concealmentPack,
	createGame,
	defaultItemsPack,
	groundObjectsPack,
	heroesPack,
	heroOf,
	holdsPack,
	lanesPack,
	type LaneWave,
	lastHitsPack,
	mobaStatsPack,
	movesPack,
	recallAbility,
	resourcesPack,
	respawnPack,
	type UnitTypeDef,
	visionPack,
	type World
} from '@v12-engine/engine'
import { boneBuffs, boneComponents, boneHooks, boneSystems, boneUnits } from './bones'
import { brain } from './brain'
import { deathComponents, deathListeners } from './deaths'
import { doorBuffs, doorComponents, doorHooks, doorSystems, doorUnits } from './door'
import { gaolBuffs, gaolComponents, gaolHooks, gaolSystems, gaolUnits } from './gaol'
import { HEROES } from './heroes/index'
import type { HeroPart } from './heroes/part'
import { itemAbilities, itemBuffs, itemComponents, itemHooks, itemListeners, itemPack, items, itemSystems, itemUnits } from './items'
import { beasts, jungleBuffs, jungleHooks, jungleListeners } from './jungle'
import { begin, components, hooks, matchBuffs, systems } from './match'
import { marchComponents, marchHooks, marchListeners, marchSystems, marchUnits } from './march'
import { laneMap } from './maps/lane'
import { tithefield } from './maps/tithefield'
import { CLOCK, DAY, fallenFor, GOLD, LAST_LEVEL, sideOf, SIDES, WIDER, xpForLevel } from './numbers'
import {
	practiceBuffs,
	practiceCommands,
	practiceComponents,
	practiceHooks,
	practiceListeners,
	practiceOf,
	practiceSystems,
	practiceUnits,
	SOON,
	spotOf
} from './practice'
import { report } from './report'
import { scoreComponents, scoreListeners, scoreSystems } from './score'
import { broken, standingHooks } from './standing'
import { GRASS, layers, tiles } from './tiles'
import { traderSystems, traderUnits } from './traders'
import { CORE, sellsToFallen, units, WAVES } from './units'
import { vowBuffs, vows } from './vows'
import { heroBlows, heroWays, wayBuffs, waySystems } from './way'

/** Who walks out, by the wave's number: three in front, three who shoot, and a siege engine every third time; one more in front late */
export function waveOf(world: World, wave: LaneWave): string[] {
	if (practiceOf(world)?.waves === false) return []
	const side = sideOf(world.player(wave.player).team)
	const { front, shooter, siege, giant } = WAVES[side]
	const theirs = SIDES[side === 'sworn' ? 'forsworn' : 'sworn'].keeper
	const more = wave.number >= 22 ? 1 : 0
	return [
		...(broken(world, theirs, wave.lane.path) ? [giant] : []),
		...Array<string>(3 + more).fill(front),
		...(wave.number % 3 === 0 ? [siege] : []),
		...Array<string>(3).fill(shooter)
	]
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
/** Who walks and fights, a little wider than its type says (`WIDER`) */
const wider = (units: UnitTypeDef[]): UnitTypeDef[] =>
	units.map((unit) =>
		unit.hero || unit.tags?.some((tag) => tag === 'minion' || tag === 'beast' || tag === 'image') ? { ...unit, radius: unit.radius * WIDER } : unit
	)
/** What the heroes bring, of one kind */
const all = <T>(what: (part: HeroPart) => T[] | undefined): T[] => HEROES.flatMap((part) => what(part) ?? [])

export const rules = createGame({
	id: 'red-centuries',
	name: 'The Red Centuries',
	version: '0.1.0',
	// ten who play, and the two sides' keepers
	maxPlayers: 12,
	currency: 'gold',
	resources: [{ id: 'gold', name: 'Gold' }],
	day: { ...DAY },
	tiles,
	cellLayers: layers,
	units: wider([
		...HEROES.map(hero),
		...units,
		...itemUnits,
		...marchUnits,
		...boneUnits,
		...gaolUnits,
		...doorUnits,
		...beasts,
		...practiceUnits,
		...traderUnits,
		...all(({ units }) => units)
	]),
	abilities: [
		...all(({ abilities }) => abilities),
		...vows,
		...itemAbilities,
		recallAbility({ name: 'Home', hotkey: 'B', duration: 6, cooldown: 1 })
	],
	buffs: [
		...common,
		...matchBuffs,
		...jungleBuffs,
		...boneBuffs,
		...gaolBuffs,
		...doorBuffs,
		...all(({ buffs }) => buffs),
		...vowBuffs,
		...itemBuffs,
		...practiceBuffs,
		...wayBuffs
	],
	targetings: all(({ targetings }) => targetings),
	commands: practiceCommands,
	items,
	report,
	// (the land is known to everybody from the start; who walks on it is seen only where one's side looks)
	// (and no look goes through a bank: what is behind it is behind it)
	// (who is down buys at home as they wait)
	// (how long what is on a hero still lasts is told to their own side: the keys and the row of buffs count it down. The others have to guess)
	settings: {
		hud: { shareBuffTimes: (_, { def }) => (def.hero ? 'allies' : false) },
		shop: { fallen: sellsToFallen },
		movement: heroWays,
		combat: heroBlows,
		fog: { startExplored: true, nightSight: 0.7, sightStops: 'blocked', sightGap: 1 }
	},
	brains: [brain],
	components: [
		...components,
		...deathComponents,
		...scoreComponents,
		...itemComponents,
		...marchComponents,
		...boneComponents,
		...gaolComponents,
		...doorComponents,
		...practiceComponents,
		...all(({ components }) => components)
	],
	systems: [
		...systems,
		...scoreSystems,
		...itemSystems,
		...marchSystems,
		...boneSystems,
		...gaolSystems,
		...doorSystems,
		...traderSystems,
		...practiceSystems,
		...waySystems,
		...all(({ systems }) => systems)
	],
	listeners: [
		...deathListeners,
		...scoreListeners,
		...jungleListeners,
		...itemListeners,
		...marchListeners,
		...practiceListeners,
		...all(({ listeners }) => listeners)
	],
	hooks: [
		...hooks,
		...itemHooks,
		...standingHooks,
		...marchHooks,
		...boneHooks,
		...gaolHooks,
		...doorHooks,
		...jungleHooks,
		...practiceHooks,
		...all(({ hooks }) => hooks)
	],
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
		itemPack,
		abilityChangesPack(),
		movesPack(),
		// what is kept up and aimed as one walks (Ashka's fire)
		holdsPack(),
		// energy, and what fighting builds up (`resources.ts`)
		resourcesPack(),
		// walls that stop missiles, and what lies on the ground
		groundObjectsPack(),
		lanesPack({
			firstWave: CLOCK.firstWave,
			every: CLOCK.everyWave,
			wave: waveOf,
			cores: CORE,
			towers: (_world, { def }) => !!def.tags?.includes('tower')
		}),
		// what is revealed, camouflaged, or found by who sees through both
		visionPack(),
		concealmentPack({ layer: GRASS, rustle: true }),
		lastHitsPack({ deny: false }),
		respawnPack({
			time: (world, fallen) => (practiceOf(world) ? SOON : fallenFor(heroOf(fallen)?.level ?? 1)),
			// (who was only put there for practice stands there again)
			at: (_world, fallen) => spotOf(fallen)
		})
	]
})

rules.maps({ tithefield: tithefield(), lane: laneMap() })
rules.onStart((world) => begin(world))
