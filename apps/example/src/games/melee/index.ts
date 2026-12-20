import {
	defineCellLayer,
	defineRace,
	capturePack,
	concealmentPack,
	stancesPack,
	layData,
	type Entity,
	type Rules,
	type StartingBaseData,
	hotRules,
	presetScore,
	heroState,
	heroesPack,
	mobaStatsPack,
	veterancyPack,
	wallsPack,
	remainsPack,
	directorPack,
	friendlyFirePack,
	mapObjectives,
	laneMinion,
	mapsFrom,
	defaultCallingSet,
	defaultHeroSpellSet,
	useDefaults,
	visionPack
} from '@v12-engine/engine'
import { type AiProfile, meleeBrain, missionRules } from '@v12-engine/engine/ai'
import { abilities, buffs } from './abilities'
import { formations } from './formations'
import { blightLayer, blightSpread, blightSystem, undeadHooks } from './blight'
import { harvested, heroAbilities, heroBuffs, heroEffects, heroHooks } from './heroes'
import { defaultItemSet } from './items'
import { meleeEditor, tiles } from './maps'
import { meleeGenerator } from './generator'
import { units, upgrades } from './units'
import { meleeSaves } from './saves'
import { undeadAbilities, undeadBuffs } from './undead'
import dataFile from './data.json'
import bay from './maps/bay.vgmap.json'
import { PING_KINDS, pingsFile } from './pings'

/** The ruins a fallen building leaves (`ruins`): of its size, 2 to 4 cells; none for a wall's piece, what stands on something, what cannot be felled, or ruins (taken away, they leave nothing) */
function ruinsOf(dead: Entity): string | null {
	const footprint = dead.def.footprint
	if (!footprint || dead.isResource || dead.def.wall || dead.def.invulnerable || dead.on !== undefined) return null
	const size = Math.min(Math.max(footprint.w, footprint.d), 4)
	return size >= 2 ? `ruins${size}` : null
}

/** What goes up on blight: the Restless' buildings but its halls and cursed mines, which blight comes from (`blight.ts`) */
const ON_BLIGHT = ['boneSpire', 'crypt', 'graveyard', 'darkAltar', 'slaughterhouse', 'temple', 'spiritTower', 'tomb']

/**
 * How the computer plays the Restless (`Rules.ai.races`): its buildings where the whole of them is on blight
 * (`onLayer:blight`; the kit's placements would put them anywhere, and the race's `canPlace` hook would refuse them),
 * spires for supply and a crypt first, an altar for its hero, then ghouls and crypt crawlers with abominations and
 * necromancers once it can make them
 */
const undeadAi: AiProfile = {
	plans: {
		order: [{ type: 'acolyte', count: 5 }, 'boneSpire', 'crypt', 'darkAltar', { type: 'boneSpire', count: 2 }, 'graveyard'],
		build: { placement: Object.fromEntries(ON_BLIGHT.map((type) => [type, 'onLayer:blight'])) },
		production: { composition: { ghoul: 4, cryptCrawler: 2, abomination: 2, necromancer: 1 } }
	}
}

/** A town hall and five peasants on the side of the closest gold mine, as in a classic melee game: the humans' start, and the game's */
const HUMAN_START: StartingBaseData = { hall: 'townhall', workers: { type: 'peasant', count: 5 } }

/**
 * Classic base building: gather gold, raise an army, destroy the other side. Its items are the engine's (`./items`):
 * all of them, with what they use and the hero arena stats they give
 */
export const melee: Rules = layData(
	useDefaults({
		id: 'melee',
		name: 'Melee',
		version: '1.0.0',
		// a route in the dark says nothing of what is there: each side plans with the buildings it has seen
		paths: 'seen',
		// its computer player: the engine's melee brain, what a seat that names no brain gets
		brains: [meleeBrain],
		units,
		upgrades,
		// two sides, each its own roster, hall and workers (features-plan C4): chosen in the lobby, or fixed by a map
		races: [
			defineRace({
				id: 'human',
				name: 'Human',
				description: 'The Kingdom: peasants, footmen, riflemen and gryphons',
				// a town hall and five peasants on the side of the closest gold mine (`StartingBaseData`, the engine's `startingBase`)
				startingBase: HUMAN_START
			}),
			defineRace({
				id: 'undead',
				name: 'Undead',
				description: 'The Restless: acolytes gather at a cursed mine, ghouls bring lumber, everything goes up on blight',
				// a gravehold and a cursed mine on the closest gold mine, three acolytes and a ghoul
				startingBase: { hall: 'gravehold', workers: { type: 'acolyte', count: 3 }, units: [{ type: 'ghoul', count: 1 }], onMine: 'cursedMine' },
				// gold at a cursed mine, buildings on blight (`blight.ts`)
				hooks: undeadHooks
			})
		],
		// the heroes' own (`heroes.ts`); the spells every hero brings two of are the engine's set (`defaultHeroSpellSet`)
		abilities: [...abilities, ...heroAbilities, ...undeadAbilities],
		// the classic battle line beside the engine's formations, on the button by the minimap (`formations.ts`)
		formations,
		effects: heroEffects,
		resources: [
			// gold pays for most things, and is what upkeep cuts into
			{ id: 'gold', name: 'Gold', start: 500, upkeep: true },
			{ id: 'lumber', name: 'Lumber', start: 300 }
		],
		currency: 'gold',
		tiles,
		// tall grass, painted on the map: what is in it is hidden from those outside (features-plan G)
		cellLayers: [
			defineCellLayer({
				id: 'bush',
				name: 'Bushes',
				description: 'Tall grass: who stands in it is hidden from those outside it',
				color: [0.2, 0.75, 0.25]
			}),
			// spoiled ground round the Restless' halls and cursed mines, that its buildings go up on (features-plan C5)
			blightLayer
		],
		systems: [blightSystem],
		editor: meleeEditor,
		// maps made by a generator: the ground, the starts, the mines and their camps, the woods (`generator.ts`)
		generator: meleeGenerator,
		// the maps it ships, the Bay: a save of a game on it keeps only what changed of its ground
		maps: Object.values(mapsFrom({ './maps/bay.vgmap.json': bay })),
		// the file the editor's Pings fold writes, whose kinds the rules let go (`./pings`)
		files: [pingsFile],
		upkeep: [
			{ above: 50, name: 'Low upkeep', income: 0.7 },
			{ above: 80, name: 'High upkeep', income: 0.4 }
		],
		buffs: [...buffs, ...heroBuffs, ...undeadBuffs],
		// as in classic RTS games: eight minutes from one morning to the next, starting at eight
		day: { length: 480, start: 8, dawn: 6, dusk: 18 },
		// heroes, creeps' camps that guard their ground and sleep there at night, shops and taverns, as in classic RTS games
		// who stands in the bushes is seen only from the same bush, or from close by; points to capture; units' stances
		// the heroes' stats: ability power, crits, penetration, life steal, tenacity, haste (a hero arena game's)
		// pieces of wall laid in a line and joined (`stoneWall`); units that are not heroes ranking up by their kills, a
		// lane's minions not: a wave is as strong as the one before it
		packs: [
			heroesPack(),
			concealmentPack({ layer: 'bush' }),
			capturePack(),
			stancesPack(),
			mobaStatsPack(),
			// a unit seen wherever it runs (a branded hero, a marked one), and one seen only from up close (a hero in the shadows)
			visionPack(),
			wallsPack(),
			veterancyPack({ earns: (_world, entity) => entity.alive && !entity.isStructure && !entity.has(heroState) && !entity.has(laneMinion) }),
			// a fallen building leaves ruins of its size where it stood, to clear for their lumber (`ruins`); not a wall's
			// piece, nor what stands on something (a cursed mine on its gold mine), nor what nothing can fell
			remainsPack({ rubble: (_world, dead) => ruinsOf(dead) }),
			// its intro has the game's say over the units (two riders put down and sent with the column): that one alone
			directorPack({ cinematics: ['intro'] }),
			// as in classic RTS games: a unit told to attack (A, then a click) one of its own or an ally's does; a right click never
			friendlyFirePack(),
			// the objectives a map gives (its Objectives panel): in the quest log from the start, or given by a rule by id
			mapObjectives(),
			// the rules a map keeps (its Rules panel): when a condition holds, give an objective, say a line, play a cinematic...
			missionRules()
		],
		// what a player of no race starts with: the humans' start
		startingBase: HUMAN_START,
		// its computer players play by the engine's profiles: on a server, each seat the computer plays gets a difficulty
		// and a personality to choose in the lobby (`seatSettingsOf`; `againstTheRest` reads them)
		// the Restless' computer plays its own way (`undeadAi`): its buildings on blight, its own build order and army
		ai: { races: { undead: undeadAi } },
		settings: {
			// the pings the view draws (`./pings`), and those the editor's Pings fold added (`pings.json`)
			talk: { pings: { kinds: PING_KINDS } },
			// the time left of a hero's buffs to everyone who sees it, for the plate's sweeps (indicators-plan U3): a hero's
			// alone, not every footman's under an aura
			hud: { shareBuffTimes: (_world, entity) => entity.has(heroState) },
			// the classic score screen: everything the engine counts, a point of the graph every 10 seconds; the side's numbers
			// while it goes on, everyone's at the end
			score: presetScore(),
			// classic melee maps: the whole map explored from the start, the fog over it all the same: the ground dim,
			// trees, mines and neutral buildings seen as they stand; units, and the other players' buildings, only once in
			// sight. A map says otherwise (Map › Starts explored)
			fog: { startExplored: true },
			// allies trade as in a classic allies menu: what one sends arrives whole (`give`, the Allies panel)
			economy: { tradeTax: 0 }
		},
		// what Bone Reaver reaped, kept through his deaths (`heroes.ts`)
		components: [blightSpread, harvested],
		// what the heroes' innates do in code: Bulwark, Shatter, Shadow Step, Static Charge, Harvest (`heroes.ts`)
		hooks: heroHooks,
		// a save made before a patch is loaded after it (`saves.ts`)
		saves: meleeSaves,
		// every number and word of every definition can be changed from the editor's Data panel, and is kept in `data.json`
		editable: 'all'
	}, [defaultItemSet, defaultHeroSpellSet(), defaultCallingSet()]),
	dataFile
)

// saved while it runs in the dev server: the games and editors of the page take the new version (hot reload)
if (import.meta.hot) import.meta.hot.accept((module) => hotRules(import.meta.hot, melee, module?.melee))
