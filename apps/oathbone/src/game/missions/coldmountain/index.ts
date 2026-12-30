/**
 * Mission V, "The Cold Mountain" (`design/game.md`, section 2): the last. Up a mountain full of children to the fire that keeps them warm and
 * burns everyone else's borders down. Three ways up, all watched; five vents that buy time; a woman before the kiln who is fighting the
 * wrong enemy; and then the right one, in the dark. The parts are each in a file of their own:
 *
 *	heat.ts      the clock, and what the mountain shows of it         ice.ts        the lake, which bears a few
 *	vents.ts     what buys time                                      sleepers.ts   what is in the tunnels
 *	houses.ts    the village that froze for the kiln                 gates.ts      the road, and who opens it
 *	hosts.ts     the two computers                                   ashka.ts      before the kiln
 *	dark.ts      the last fight                                      herds.ts      who holds the camp meanwhile
 *	types.ts     what only this mountain has
 */
import { cameraFor, cinematic, entityDied, heroOf, type Mission, wait, waitUntil, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { PLAYER } from '../../../ids'
import { countdownEnded, onItsMap } from '../../lib/index'
import { rules } from '../../rules'
import { theCinderhart } from './ashka'
import { theDark } from './dark'
import { theGates } from './gates'
import { theHeat } from './heat'
import { theHerds } from './herds'
import { theHosts } from './hosts'
import { theHouses } from './houses'
import { theIce, wentUnder } from './ice'
import { COMPANIONS, peopleIn, spot, TEAM } from './places'
import { theSleepers } from './sleepers'
import './types'
import { theVents } from './vents'

/** What the four have learnt by now, where nothing was carried over */
const LEAST = { orsen: 8, vaela: 7, torrun: 7, sylie: 7 }
/** Without one of these there is nobody to come up the mountain any more */
const HALLS = new Set(['tidehold', 'brinekeep', 'drownedthrone'])

export const coldmountain = rules.mission('coldmountain', (everywhere: Mission) => {
	const mission = onItsMap(everywhere)
	const kiln = mission.objective({ id: 'kiln', text: 'quest.coldmountain.kiln', detail: 'quest.coldmountain.kiln.detail' })
	const climb = mission.objective({ id: 'climb', text: 'quest.coldmountain.climb', detail: 'quest.coldmountain.climb.detail' })

	const heat = theHeat(mission)
	const ice = theIce(mission)
	const sleepers = theSleepers(mission)
	const vents = theVents(mission, { heat })
	const houses = theHouses(mission)
	const gates = theGates(mission, { houses })
	const hosts = theHosts(mission)
	const herds = theHerds(mission)
	const ashka = theCinderhart(mission)
	const dark = theDark(mission, { heat })

	const lost = (world: World, reason: string) => world.objectives.has(PLAYER, kiln.id) && world.objectives.fail(PLAYER, kiln.id, reason)
	/** What was not done by the time there is no more doing it */
	const leftUndone = (world: World) => {
		// (some were never given: who came by the lake has not seen the village)
		const optional = [vents.quest, houses.quest, hosts.quest].map(({ id }) => id)
		for (const { id, status } of world.objectives.of(PLAYER)) if (status === 'open' && optional.includes(id)) world.objectives.fail(PLAYER, id)
	}

	mission.on(countdownEnded, (world, { id }) => {
		if (id === heat.CLOCK) lost(world, 'coldmountain.defeat.burnt')
	})
	mission.on(entityDied, (world, { entity }) => {
		if (entity.owner !== PLAYER || !HALLS.has(entity.def.id) || world.objectives.has(PLAYER, dark.last.id)) return
		if (!world.find({ owner: PLAYER }).some((one) => one.alive && one !== entity && HALLS.has(one.def.id))) lost(world, 'coldmountain.defeat.camp')
	})
	mission.on(wentUnder, (world, { owner }) => {
		if (owner === PLAYER) world.dialog.say(PLAYER, { speaker: 'krakenbride', text: 'coldmountain.ice.vaela', seconds: 3 })
	})

	const says =
		(speaker: string, text: string, seconds = 3.2) =>
		(world: World) =>
			void world.dialog.say(PLAYER, { speaker, text, seconds })

	const story = mission.sequence({
		id: 'story',
		steps: [
			// (the opening looks at what is up there)
			(world) => {
				world.reveal(TEAM.player, spot(world, 'kilnMouth'), 30, 1)
				// (given while the film is over them: as it ends one line says what this is about, and the rest is in the list)
				world.objectives.add(PLAYER, kiln)
				world.objectives.add(PLAYER, climb)
				vents.give(world)
				hosts.give(world)
			},
			wait(0.2),
			cinematic('coldmountain.opening', { hold: true, wait: 'ended' }),
			(world) => {
				// (whoever skips the film is not left looking at the place it had come to)
				const { x, z } = spot(world, 'camp')
				cameraFor(world, PLAYER, { pan: { x, z: z + 14, seconds: 0 } })
				heat.light(world)
				hosts.wake(world)
				vents.shown(world)
				world.message(PLAYER, 'quest.coldmountain.kiln')
				world.checkpoint('coldmountain.checkpoint.foot')
			},
			wait(5),
			says('stormshepherd', 'coldmountain.start.torrun'),
			wait(3.4),
			says('palewing', 'coldmountain.start.sylie'),
			wait(8),
			(world) => world.hint(PLAYER, 'coldmountain.hint.ways', { seconds: 12 }),
			waitUntil((world) => peopleIn(world, PLAYER, 'yards').length > 2),
			(world) => {
				world.objectives.complete(PLAYER, climb.id)
				world.checkpoint('coldmountain.checkpoint.yards')
			},
			says('tidesworn', 'coldmountain.yards.orsen'),
			...ashka.fight,
			(world) => {
				const her = world.named('ashka')
				if (her) world.setOwner(her, PLAYER)
				world.objectives.complete(PLAYER, ashka.quest.id)
				leftUndone(world)
				hosts.turn(world)
				dark.falls(world)
			},
			...dark.fight,
			(world) => {
				heat.cools(world)
				void world.reveal(TEAM.player, spot(world, 'behindGate'), 130, 1)
			},
			wait(0.2),
			cinematic('coldmountain.ending', { hold: true, wait: 'ended' }),
			(world) => {
				for (const { id } of [dark.last, kiln]) world.objectives.complete(PLAYER, id)
			}
		]
	})

	mission.plays('coldmountain').onStart((world, { fresh }) => {
		if (!fresh) return
		for (const name of COMPANIONS) {
			const one = world.named(name)
			if (one && (heroOf(one)?.level ?? 0) < LEAST[name]) season(world, one, LEAST[name])
		}
		vents.stand(world)
		sleepers.lieDown(world)
		herds.stand(world)
		ashka.stand(world)
		hosts.seat(world)
		gates.watch(world)
		ice.thaw(world)
		world.sequences.start(story)
	})
})
