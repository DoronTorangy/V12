import { carryUnits, giveResources, type GameMap, placeUnits, type UnitRecord, type World } from '@v12-engine/engine'
import { PLAYER, UNIT } from './ids'
import { findCaravan } from './missions/homecoming'
import { parley } from './missions/warlord'

/**
 * What the campaign carries from one mission to the next besides Aldric (the heroes are carried as they are): its own
 * data, of this type (`CampaignDef<RoadData>`), each mission won giving its part (`MissionDef.carry`) and the next
 * reading it as it starts (`context.progress.data`)
 */
export interface RoadData {
	/** The footmen who came through Homecoming, three at the most: they man the fort in the Siege */
	footmen: UnitRecord[]
	/** Whether the lost caravan was found in Homecoming: the fort's quartermaster remembers it */
	caravan: boolean
	/** What Aldric answered at Varga's gate: a duel, or a charge */
	parley: 'duel' | 'charge'
}

/** How many of the footmen go on to the fort */
const FOOTMEN_CARRIED = 3
/** What the quartermaster gives at the fort for the caravan found */
const CARAVAN_THANKS = 100

/** What Homecoming carries on: the footmen who lived through it (the healthiest first, three), and the caravan found or not */
export function homecomingCarry(world: World): Pick<RoadData, 'footmen' | 'caravan'> {
	const footmen = carryUnits(world, PLAYER, (unit) => unit.def.id === UNIT.footman)
		.sort((a, b) => b.health - a.health)
		.slice(0, FOOTMEN_CARRIED)
	return { footmen, caravan: world.objectives.has(PLAYER, findCaravan.id) && world.objectives.get(PLAYER, findCaravan.id).status === 'done' }
}

/**
 * The Siege, given what came before: the footmen of Homecoming where the player starts, and the quartermaster's
 * thanks for the caravan. For a fresh game of it: a game loaded from a save has them already
 */
export function siegeCarriedIn(world: World, map: GameMap, data: Partial<RoadData>): void {
	const start = map.players.find((player) => player.id === PLAYER)?.start ?? { x: map.width / 2, z: map.depth / 2 }
	if (data.footmen?.length) placeUnits(world, PLAYER, data.footmen, start)
	if (data.caravan) giveResources(world, PLAYER, { gold: CARAVAN_THANKS })
}

/** What The Warlord carries on: the answer at the gate, where one was given (the last mission: the campaign keeps it) */
export function warlordCarry(world: World): Partial<Pick<RoadData, 'parley'>> {
	const { choice } = world.state(parley)
	return choice ? { parley: choice } : {}
}
