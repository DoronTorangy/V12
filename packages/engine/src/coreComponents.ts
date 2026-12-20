/**
 * The engine's own components, listed (design review E15): what every world's registry has besides its game's
 * (`Registry.component`), found by id there and not through the process. A component of the engine's is defined where
 * its rules live and added here; one that is not is a part no world finds (`Registry.component`, unlisted)
 */
import type { Component } from './components'
import * as areas from './areas'
import * as camps from './camps'
import * as capture from './capture'
import { seatCameras } from './cameraOrders'
import * as cinematics from './cinematics'
import * as computers from './computers'
import * as dashing from './dashing'
import * as denying from './denying'
import * as dialog from './dialog'
import * as effects from './effects'
import * as endings from './endings'
import * as entity from './entity'
import * as gameData from './gameData'
import * as forms from './formState'
import * as gates from './gates'
import * as hero from './hero'
import * as inventory from './inventory'
import * as items from './items'
import * as lanes from './lanes'
import * as names from './names'
import * as sidePaths from './navigation/sidePaths'
import * as objectives from './objectives'
import * as harvest from './orders/harvest'
import * as randomGroups from './randomGroups'
import * as remains from './remains'
import * as score from './score'
import * as sequences from './sequences'
import * as memory from './session/memory'
import * as sides from './sides'
import * as stances from './stances'
import * as summons from './summons'
import * as construction from './systems/construction'
import * as productionQueue from './systems/productionQueue'
import * as talk from './talk'
import * as timers from './timers'
import * as triggers from './abilities/triggers'
import * as control from './abilities/control'
import * as transport from './transport'
import * as tunables from './tunables'
import * as veterancy from './veterancy'

/**
 * The engine's own components that its computer player's kit defines (`@v12-engine/engine/ai`), listed as the kit loads
 * (`listKitComponents`): the core loads nothing of the kit (E3), and a game that seats no computer has none of them
 */
const kit: Component<unknown, unknown>[] = []

/**
 * Lists components of the computer player's kit with the engine's own, as the kit's module loads
 *
 * @internal
 */
export function listKitComponents(...components: Component<any, any>[]): void {
	for (const component of components) if (!kit.some((each) => each.id === component.id)) kit.push(component)
}

/**
 * The engine's own components, in one order: asked for as a registry is made, when every module that defines one has
 * been loaded (the kit's with them, where the game's brains loaded it)
 *
 * @internal
 */
export function coreComponents(): readonly Component<unknown, unknown>[] {
	return [
		entity.moving,
		entity.fighting,
		entity.deposit,
		entity.exposure,
		entity.detection,
		inventory.inventorySlots,
		items.shopStock,
		items.purchases,
		hero.heroState,
		hero.respawning,
		summons.corpses,
		summons.summoned,
		summons.illusion,
		forms.form,
		score.scoreData,
		endings.pauses,
		talk.sent,
		timers.waiting,
		timers.shownTimers,
		dashing.dashing,
		cinematics.waits,
		cinematics.regionCinematicsPlayed,
		seatCameras,
		computers.computerSeats,
		computers.computerDefaults,
		randomGroups.mapDrops,
		capture.captures,
		capture.ready,
		names.names,
		names.mapInfo,
		denying.counted,
		gates.gateStates,
		objectives.objectives,
		stances.stance,
		tunables.tunings,
		remains.pileOf,
		remains.remains,
		lanes.laneMinion,
		lanes.lanesState,
		lanes.heroStrike,
		transport.cargo,
		veterancy.veterancy,
		dialog.current,
		areas.inside,
		areas.added,
		effects.played,
		camps.campMember,
		camps.camps,
		sequences.running,
		sides.relations,
		sides.vision,
		sides.control,
		sidePaths.sideKnowledge,
		gameData.redefinitions,
		construction.constructionSite,
		harvest.gathering,
		productionQueue.productionQueue,
		memory.teamMemory,
		triggers.triggerState,
		control.controlled,
		...kit
	] as Component<unknown, unknown>[]
}
