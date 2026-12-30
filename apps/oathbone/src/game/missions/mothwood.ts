/**
 * Mission IV, "The House of Moths": see the design page (`design/game.md`, section 2). Sylie goes unseen through a wood that watches her: from
 * under the Old Root to the lampkeepers in their cocoons, any three of five, and through the gate of wings to the pavilion, where the pond still
 * shows what Malcor said to Ashka. Then it turns: with those she freed she takes the silk court, and holds it until the moon-lamp shines
 */
import { cameraFor, cinematic, entityDied, setGate, talk, wait, waitFor, waitUntil, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { PLAYER } from '../../ids'
import { byDifficulty, calmAgain, hunted, noticed, onItsMap } from '../lib/index'
import { rules } from '../rules'
import { brighter, courtTaken, lampLit, theCourt } from './mothwood/court'
import { freed, theHeld } from './mothwood/held'
import { LAMPS, mine, sylieIn, sylieNear, sylieOf } from './mothwood/places'
import { things } from './mothwood/things'
import { theHunter } from './mothwood/vesh'
import { theWatch } from './mothwood/watch'

for (const thing of things) rules.unit(thing)
rules.event(freed)
rules.event(courtTaken)
rules.event(lampLit)
rules.event(brighter)

const LEVEL = 4
/** Room for all who may come along before there is a house of theirs */
const ROOM = 40
/** Seconds to breathe and to build, once the court is theirs */
const BREATH = { easy: 75, normal: 55, hard: 70 }

export const mothwood = rules.mission('mothwood', (everywhere) => {
	const mission = onItsMap(everywhere)
	const watch = theWatch(mission)
	const held = theHeld(mission)
	const vesh = theHunter(mission)
	const court = theCourt(mission)
	/** What it is all for: open from the first step to the last, so that nothing on the way is taken for the end */
	const out = mission.objective({ id: 'out', text: 'quest.mothwood.out', detail: 'quest.mothwood.out.detail' })
	const gate = mission.objective({ id: 'gate', text: 'quest.mothwood.gate', detail: 'quest.mothwood.gate.detail' })
	const quiet = (world: World) => world.index.with(hunted).size === 0

	// (they follow her with nothing to live in, until there is a court)
	mission.before('supplyCap', (_, asked) => {
		if (asked.player === PLAYER && asked.pool === 'supply') asked.cap = Math.max(asked.cap, ROOM)
	})

	/** The picture is with her as play goes on after a film, also after one that was skipped */
	const withHer = (world: World) => {
		const sylie = sylieOf(world)
		if (sylie) cameraFor(world, PLAYER, { pan: { x: sylie.pos.x, z: sylie.pos.z, seconds: 0 } })
	}

	/** Kept as soon as nobody is after them: a save in the middle of a chase would be a trap */
	const keeps = mission.sequence<{ label: string }>({
		id: 'keeps',
		steps: [waitUntil(quiet), (world, { label }) => world.checkpoint(label)]
	})

	const opening = mission.sequence({
		id: 'opening',
		steps: [
			cinematic('mothwood.opening', { hold: true, wait: 'ended' }),
			withHer,
			(world) => {
				world.objectives.add(PLAYER, out)
				world.objectives.add(PLAYER, held.lamps, { progress: { value: 0, max: LAMPS } })
				world.checkpoint('mothwood.kept.start')
			},
			wait(1),
			(world) => world.hint(PLAYER, 'mothwood.hint.move', { seconds: 9 }),
			waitUntil(sylieNear('lamp1', 13)),
			talk(PLAYER, [
				{ speaker: 'palewing', text: 'mothwood.lamp.1', seconds: 2.5 },
				{ speaker: 'palewing', text: 'mothwood.lamp.2', seconds: 2.5 }
			]),
			(world) => world.hint(PLAYER, 'mothwood.hint.lamp', { seconds: 10 }),
			waitUntil(sylieNear('nettle', 12)),
			(world) => world.hint(PLAYER, 'mothwood.hint.cocoon', { seconds: 8 })
		]
	})

	/** What is said and done as each is freed, by how many there are */
	const afterFreed = mission.sequence<{ count: number }>({
		id: 'afterFreed',
		steps: [
			(world, { count }) => {
				if (count <= LAMPS) world.dialog.say(PLAYER, { speaker: 'palewing', text: `mothwood.freed.${count}`, seconds: 3 })
				if (count === 1) world.objectives.add(PLAYER, held.all, { progress: { value: count, max: 5 } })
				world.sequences.start(keeps, { label: `mothwood.kept.${Math.min(count, LAMPS)}` })
			},
			wait(4),
			waitUntil(quiet),
			(world, { count }) => {
				if (count === 1) {
					world.fx('thread-cuts', { at: world.map.point('veshAcross') })
					world.dialog.say(PLAYER, { speaker: 'silkreaver', text: 'mothwood.vesh.heard', seconds: 3 })
				}
				if (count === LAMPS) {
					world.objectives.add(PLAYER, gate)
					vesh.hunts(world)
					world.dialog.say(PLAYER, { speaker: 'silkreaver', text: 'mothwood.vesh.hunts', seconds: 3 })
					world.hint(PLAYER, 'mothwood.hint.vesh', { seconds: 9 })
				}
			}
		]
	})
	/** Her spells, each where it is first of use: found, hurt, and at the last */
	const spells = mission.sequence({
		id: 'spells',
		steps: [
			waitFor(noticed),
			(world) => world.hint(PLAYER, 'mothwood.hint.moonfall', { seconds: 10 }),
			waitFor(calmAgain),
			waitUntil((world) => mine(world).some((one) => one.health < one.maxHealth * 0.7)),
			(world) => world.hint(PLAYER, 'mothwood.hint.moonwell', { seconds: 9 }),
			waitFor(courtTaken),
			wait(16),
			(world) => world.hint(PLAYER, 'mothwood.hint.moonrise', { seconds: 9 })
		]
	})
	const acrossTheWater = mission.sequence({
		id: 'across',
		steps: [wait(5), waitUntil(quiet), cinematic('mothwood.across', { hold: true, wait: 'ended' }), withHer]
	})
	mission.on(freed, (world, { count }) => {
		world.sequences.start(afterFreed, { count })
		if (count === 2) world.sequences.start(acrossTheWater)
	})

	/** Kept once more right before the gate, the hardest of the ways */
	const beforeTheGate = mission.sequence({
		id: 'beforeTheGate',
		steps: [
			waitUntil((world) => held.count(world) >= LAMPS && sylieNear('beforeGate', 16)(world) && quiet(world)),
			(world) => world.checkpoint('mothwood.kept.gate')
		]
	})

	const turn = mission.sequence({
		id: 'turn',
		steps: [
			waitUntil((world) => held.count(world) >= LAMPS && sylieIn('gateGround')(world)),
			(world) => {
				setGate(world, 'wings', true)
				world.dialog.say(PLAYER, { speaker: 'palewing', text: 'mothwood.gate', seconds: 3 })
			},
			waitUntil(sylieIn('pavilionGround')),
			(world) => {
				vesh.away(world)
				watch.end(world)
				world.objectives.complete(PLAYER, gate.id)
			},
			cinematic('mothwood.truth', { hold: true, wait: 'ended' }),
			(world) => {
				held.gather(world, 'gathering')
				const { x, z } = world.map.point('stairsTop')
				mine(world).forEach((one, i) => world.nameOf(one) && world.place(one, { x: x + (i % 3) * 1.6, z: z + Math.floor(i / 3) * 1.6 }))
				withHer(world)
				setGate(world, 'courtWings', true)
				court.asks(world)
				world.checkpoint('mothwood.kept.turn')
			},
			talk(PLAYER, [
				{ speaker: 'palewing', text: 'mothwood.turn.1', seconds: 3 },
				{ speaker: 'palewing', text: 'mothwood.turn.2', seconds: 3 }
			])
		]
	})

	const holding = mission.sequence<{ until: number }>({
		id: 'holding',
		steps: [
			waitFor(courtTaken),
			(world) => {
				world.checkpoint('mothwood.kept.court')
				world.dialog.say(PLAYER, { speaker: 'palewing', text: 'mothwood.court.1', seconds: 3 })
				world.hint(PLAYER, 'mothwood.hint.court', { seconds: 12 })
			},
			(world, data) => {
				data.until = world.time + byDifficulty(world, BREATH)
			},
			waitUntil((world, { until }) => world.time >= until),
			(world) => {
				court.kindle(world)
				world.dialog.say(PLAYER, { speaker: 'palewing', text: 'mothwood.court.2', seconds: 3 })
				world.hint(PLAYER, 'mothwood.hint.light', { seconds: 12 })
			},
			waitFor(lampLit),
			(world) => {
				court.scatter(world)
				world.objectives.complete(PLAYER, court.light.id)
			},
			cinematic('mothwood.end', { hold: true, wait: 'ended' }),
			(world) => world.objectives.complete(PLAYER, out.id)
		]
	})
	mission.on(brighter, (world, { wave, vesh: comes }) => {
		if (comes) vesh.last(world, 'northEntry', 'moonlight')
		else if (wave === 1 || wave === 5) world.dialog.say(PLAYER, { speaker: 'duskregent', text: `mothwood.malcor.${wave}`, seconds: 3.5 })
	})

	/** Each of them ends it, in words of its own */
	const lost = (world: World, reason: string) => world.objectives.has(PLAYER, out.id) && world.objectives.fail(PLAYER, out.id, reason)
	mission.on(entityDied, (world, { entity }) => {
		const name = world.nameOf(entity)
		if (name === 'sylie') lost(world, 'mothwood.defeat.sylie')
		if (name === 'moonlamp') lost(world, 'mothwood.defeat.lamp')
	})

	mission.plays('mothwood').onStart((world, { fresh }) => {
		if (!fresh) return
		season(world, sylieOf(world)!, LEVEL)
		watch.begin(world)
		held.begin(world)
		court.begin(world)
		for (const each of [opening, beforeTheGate, turn, spells]) world.sequences.start(each)
		world.sequences.start(holding, { until: 0 })
	})
})
