import { entityDied } from '@v12-engine/engine'
import { defineListener, defineObjective, defineSequence, setGate, talk, wait, type World } from '@v12-engine/engine'
import { ALDRIC, BRANN, ENEMY, MSG, PLAYER, UNIT } from '../ids'
import { siegeWaves, startWaves, waveBeaten, waveComing } from '../waves'

/*
 * Mission two, The Siege: the Red Hand comes for the fort at night, in waves out of the war camp (`waves.ts`, the
 * editor's Waves panel says who). Hold for every wave, keep the hall; a tower lost costs the optional objective. The
 * gate shuts as a wave sets out and opens between waves; the rules fire effects where things happen, and the map has
 * its torches and its bonfire
 */

export const holdOut = defineObjective({ id: 'campaign.hold', text: MSG.objectiveHold })
export const keepTheHall = defineObjective({ id: 'campaign.siegeHall', text: MSG.objectiveHall })
export const keepTowers = defineObjective({ id: 'campaign.towers', text: MSG.objectiveTowers, required: false })

/** The gate of the fort, a doodad of the map by that name (`gate: true` in the editor) */
export const GATE = 'gate'

/** The briefing: what is coming, and what the gate does */
export const siegeBriefing = defineSequence({ id: 'campaign.siegeBriefing', steps: [
	wait(0.5),
	...talk(PLAYER, [
		{ speaker: BRANN, text: MSG.siegeStart, seconds: 5 },
		{ speaker: ALDRIC, text: MSG.siegeGate, seconds: 5 }
	])
] })

/** A wave sets out: the gate shuts, the camp flares (an effect fired by the rules, seen by every screen) */
export const waveSetsOut = defineListener({
	event: waveComing,
	id: 'campaign.waveSetsOut',
	run(world, { x, z }) {
		if (!world.objectives.has(PLAYER, holdOut.id)) return
		world.fx('spark-burst', { at: { x, z }, params: { size: 2 } })
		if (setGate(world, GATE, false)) world.message(PLAYER, MSG.gateShut, 'info')
	}
})

const halfway = defineSequence({ id: 'campaign.siegeHalfway', steps: talk(PLAYER, [{ speaker: BRANN, text: MSG.siegeHalfway, seconds: 4 }]) })
const beforeTheLast = defineSequence({ id: 'campaign.siegeLast', steps: talk(PLAYER, [{ speaker: ALDRIC, text: MSG.siegeLast, seconds: 5 }]) })

/** A wave beaten: the gate opens, the objective moves along; after the last, the mission is won */
export const waveHeld = defineListener({
	event: waveBeaten,
	id: 'campaign.waveHeld',
	run(world, { wave }) {
		const { objectives } = world
		if (!objectives.has(PLAYER, holdOut.id)) return
		objectives.progress(PLAYER, holdOut.id, wave, { params: { wave } })
		if (wave >= siegeWaves(world).length) {
			objectives.complete(PLAYER, holdOut.id)
			objectives.complete(PLAYER, keepTheHall.id)
			if (objectives.get(PLAYER, keepTowers.id).status === 'open') objectives.complete(PLAYER, keepTowers.id)
			return
		}
		if (setGate(world, GATE, true)) world.message(PLAYER, MSG.gateOpen, 'info')
		if (wave === Math.floor(siegeWaves(world).length / 2)) world.sequences.start(halfway)
		else if (wave === siegeWaves(world).length - 1) world.sequences.start(beforeTheLast)
	}
})

/** Something of the fort's fell: a burst where it stood; a tower, the optional objective; the hall, the mission */
export const fortBuildingFell = defineListener({
	event: entityDied,
	id: 'campaign.fortBuildingFell',
	run(world, { entity }) {
		if (entity.owner !== PLAYER || entity.def.kind !== 'building' || !world.objectives.has(PLAYER, holdOut.id)) return
		world.fx('explosion', { at: { x: entity.pos.x, z: entity.pos.z }, params: { size: entity.def.id === UNIT.wall ? 0.8 : 1.5 } })
		if (entity.def.id === UNIT.tower) world.objectives.fail(PLAYER, keepTowers.id)
		if (entity.def.id === UNIT.hall) world.objectives.fail(PLAYER, keepTheHall.id, MSG.hallFell)
	}
})

export const siegeSequences = [siegeBriefing, halfway, beforeTheLast]
export const siegeListeners = [waveSetsOut, waveHeld, fortBuildingFell]

/** Gives the mission: once, as the world is made. The waves, their timers and the gate's state are kept in a save */
export function siege(world: World, fresh: boolean): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, holdOut, { params: { wave: 0, waves: siegeWaves(world).length }, progress: { value: 0, max: siegeWaves(world).length } })
	objectives.add(PLAYER, keepTheHall)
	objectives.add(PLAYER, keepTowers)
	// the Red Hand of the war camp has nothing to pay with, and sees nothing it has not come to
	const purse = world.player(ENEMY).resources
	for (const key of Object.keys(purse)) purse[key] = 0
	setGate(world, GATE, true)
	startWaves(world)
	world.sequences.start(siegeBriefing)
}
