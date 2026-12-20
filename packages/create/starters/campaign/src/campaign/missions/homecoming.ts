import { enteredArea, entityDied } from '@v12-engine/engine'
import {
	areaShapeOf,
	cinematic,
	defineListener,
	defineObjective,
	definePrefab,
	defineSequence,
	defineTimer,
	earn,
	talk,
	wait,
	waitFor,
	type World
} from '@v12-engine/engine'
import { holdPosition, missionBrain, waveFrom } from '@v12-engine/engine/ai'
import { ALDRIC, BRANN, ENEMY, MSG, PLAYER, UNIT } from '../ids'

/*
 * Mission one, Homecoming: Aldric comes home to a base with the Red Hand dug in beyond the woods. Burn their camp,
 * keep the hall. On the way: a ford where Brann has a word, a lost caravan worth finding, an outpost the rules put
 * up from a prefab, and a computer that holds its camp and sends what reaches it at the hall
 */

export const razeCamp = defineObjective({ id: 'campaign.raze', text: MSG.objectiveRaze })
export const keepHall = defineObjective({ id: 'campaign.hall', text: MSG.objectiveHall })
export const findCaravan = defineObjective({ id: 'campaign.caravan', text: MSG.objectiveCaravan, required: false })

/** The areas of the map the rules watch, by the names of its regions: added as the mission starts (a save keeps them) */
const FORD = 'campaign.ford'
const CARAVAN = 'campaign.caravan'
const REGIONS: [string, string][] = [
	[FORD, 'ford'],
	[CARAVAN, 'caravan']
]

/** Gold in the caravan's wreck */
const CARAVAN_GOLD = 200

/**
 * An outpost: a tower between two walls and an archer behind them. A prefab in code, spawned where the map says
 * (`outpost`); the designers' prefabs are files beside it (`prefabs/`), placed in the editor
 */
export const outpost = definePrefab({
	id: 'campaign.outpost',
	name: 'Outpost',
	contents: {
		objects: [
			{ type: UNIT.tower, x: 0, z: 0 },
			{ type: UNIT.wall, x: -2.5, z: 0.5 },
			{ type: UNIT.wall, x: 2.5, z: 0.5 },
			{ type: UNIT.archer, x: 0, z: -1.8, facing: Math.PI }
		]
	}
})

/**
 * The Red Hand of the camp: it holds the camp with what it has, and every so often sends what the reinforcements
 * bring (`waveFrom`: what the mission spawns at the camp goes for the hall in threes). A mission brain: parts and
 * nothing else, no building, no training (`@v12-engine/engine/ai`)
 */
export const redHand = missionBrain({
	id: 'campaign.redHand',
	modules: [holdPosition('camp'), waveFrom('camp', { group: 3, every: 90 })]
})

/** Every so often, two raiders more at the camp: the brain sends them */
export const reinforcements = defineTimer({ id: 'campaign.reinforcements', run: (world) => {
	if (world.winner !== null) return
	const camp = world.map.point('camp')
	if (!enemyBuildings(world).length) return
	for (const dx of [-1.5, 1.5]) world.spawn(UNIT.raider, ENEMY, { x: camp.x + dx, z: camp.z + 1 })
} })

/** The Red Hand's buildings, standing */
export const enemyBuildings = (world: World) => [...world.index.ownedBy(ENEMY)].filter((entity) => entity.alive && entity.def.kind === 'building')

/** The intro, then Brann's briefing: a sequence, skippable a line at a time, saved halfway like everything else */
export const briefing = defineSequence({ id: 'campaign.briefing', steps: [
	// the screen lets the first tick pass before it draws: the intro is the first thing seen, the game waiting
	wait(0),
	cinematic('campaign.intro', { hold: true, wait: 'ended' }),
	wait(0.5),
	...talk(PLAYER, [
		{ speaker: BRANN, text: MSG.homeStart, seconds: 5 },
		{ speaker: ALDRIC, text: MSG.homeCamp, seconds: 5 }
	])
] })

/** At the ford, a word, and the camp shown for a moment: whoever of the player's walks in first */
export const atTheFord = defineSequence({ id: 'campaign.atTheFord', steps: [
	waitFor(enteredArea, (_world, { area, entity }) => area === FORD && entity.owner === PLAYER),
	(world) => {
		const camp = world.map.point('camp')
		world.reveal(world.player(PLAYER).team, camp, 12, 10)
	},
	...talk(PLAYER, [{ speaker: BRANN, text: MSG.homeFord, seconds: 5 }])
] })

/** The caravan found: its gold, and the optional objective done */
export const caravanFound = defineListener({
	event: enteredArea,
	id: 'campaign.caravanFound',
	run(world, { area, entity }) {
		if (area !== CARAVAN || entity.owner !== PLAYER || !world.objectives.has(PLAYER, findCaravan.id)) return
		if (world.objectives.get(PLAYER, findCaravan.id).status !== 'open') return
		earn(world.player(PLAYER).resources, 'gold', CARAVAN_GOLD)
		world.objectives.complete(PLAYER, findCaravan.id)
		world.message(PLAYER, { key: MSG.caravanFound, params: { gold: CARAVAN_GOLD } }, 'info')
	}
})

/** A building fell: the camp's, one less to raze, the last of them the mission won; the hall, the mission lost */
export const buildingFell = defineListener({
	event: entityDied,
	id: 'campaign.homeBuildingFell',
	run(world, { entity }) {
		if (entity.def.kind !== 'building' || !world.objectives.has(PLAYER, razeCamp.id)) return
		const { objectives } = world
		if (entity.owner === ENEMY) {
			const left = enemyBuildings(world).length
			const total = objectives.get(PLAYER, razeCamp.id).progress?.max ?? left
			objectives.progress(PLAYER, razeCamp.id, total - left)
			if (left) return
			objectives.complete(PLAYER, razeCamp.id)
			objectives.complete(PLAYER, keepHall.id)
			if (objectives.get(PLAYER, findCaravan.id).status === 'open') objectives.fail(PLAYER, findCaravan.id)
			world.sequences.start(wellDone)
		} else if (entity.owner === PLAYER && entity.def.id === UNIT.hall) objectives.fail(PLAYER, keepHall.id, MSG.hallFell)
	}
})

const wellDone = defineSequence({ id: 'campaign.homeDone', steps: talk(PLAYER, [{ speaker: ALDRIC, text: MSG.homeDone, seconds: 4 }]) })

export const homecomingSequences = [briefing, atTheFord, wellDone]
export const homecomingListeners = [caravanFound, buildingFell]

/**
 * Gives the mission: once, as the world is made (`fresh`). A game loaded from a save has all of it already: the
 * objectives, the areas, the sequences halfway, the computer's seat and its memory, the timers
 */
export function homecoming(world: World, fresh: boolean): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, razeCamp, { progress: { value: 0, max: enemyBuildings(world).length } })
	objectives.add(PLAYER, keepHall)
	objectives.add(PLAYER, findCaravan)
	for (const [id, region] of REGIONS) {
		const shape = areaShapeOf({ region }, world.map.regions)
		if (shape) world.areas.add({ id, shape })
	}
	// the outpost, where the map says: a prefab spawned by the rules
	world.spawnPrefab(outpost, { at: world.map.point('outpost'), owner: PLAYER })
	// the Red Hand's computer, remembered with the world: a save seats it again as it loads
	const hall = world.named('hall')
	world.computers.seat(ENEMY, { enemyBases: [hall ? { x: hall.pos.x, z: hall.pos.z } : world.map.point('outpost')], brain: redHand })
	world.timers.every(90, reinforcements, {})
	world.sequences.start(briefing)
	world.sequences.start(atTheFord)
}
