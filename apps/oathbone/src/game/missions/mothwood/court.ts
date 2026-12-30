/**
 * The turn: the silk court taken with those who were freed, and held while the moon-lamp is lit. Lampkeepers who stand by it give it their
 * light, the more the faster; but they are also those who show who comes faded, so each is wanted in two places
 */
import { areaShapeOf, defineEvent, type Entity, entityDied, inShape, type Mission, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { type Band, byDifficulty, order, reinforce, sendWave } from '../../lib/index'
import { mine, sylieOf } from './places'

const GARRISON: { at: string; band: Band }[] = [
	{ at: 'courtWest', band: { gloomstitch: 3, duskneedle: 2 } },
	{ at: 'courtMiddle', band: { gloomstitch: 2, veildancer: 1, duskneedle: 2 } }
]
/** What the lamp asks for, in seconds of one lampkeeper's light */
const ASKS = { easy: 560, normal: 760, hard: 880 }
/** How much Sylie gives it, where no lampkeeper does */
const HERS = 1
const EVERY = 0.5
/**
 * What comes at each part of the light, by which road; Malcor sends more the brighter it is. More of each come on hard (`bandOf`): `hard` is the
 * band that is counted from there, for a wave that would grow to more than the court can stand
 */
const WAVES: { from: number; roads: ('southRoad' | 'northRoad')[]; band: Band; hard?: Band; vesh?: boolean }[] = [
	{ from: 0.02, roads: ['northRoad'], band: { gloomstitch: 3, duskneedle: 2 } },
	{ from: 0.2, roads: ['southRoad'], band: { gloomstitch: 3, veildancer: 2, duskneedle: 2 } },
	{ from: 0.38, roads: ['northRoad', 'southRoad'], band: { gloomstitch: 3, duskneedle: 2 } },
	{ from: 0.55, roads: ['northRoad'], band: { gloomstitch: 4, veildancer: 2, duskneedle: 3 }, vesh: true },
	{ from: 0.72, roads: ['northRoad', 'southRoad'], band: { gloomstitch: 4, duskneedle: 3 } },
	{
		from: 0.88,
		roads: ['northRoad', 'southRoad'],
		band: { gloomstitch: 4, veildancer: 2, duskneedle: 3, thornmantle: 1 },
		hard: { gloomstitch: 3, veildancer: 1, duskneedle: 2, thornmantle: 1 }
	}
]
/** How long one breath of its light lasts */
const BREATHES = 1.5
/** What is in the court's chests, more where more come for it, and who worked for it and goes on */
const FOUND = { easy: { gold: 450, lumber: 260 }, normal: { gold: 450, lumber: 260 }, hard: { gold: 900, lumber: 420 } }
const WORKERS = 5

/** The court's houses and its lamp while they are Malcor's: by the region's shape, as the world's own areas know only of those who move */
function housesOf(world: World): Entity[] {
	const ground = areaShapeOf({ region: 'courtGround' }, world.map.regions)
	return ground ? world.query({ owner: ENEMY, kinds: ['building'], where: (one) => inShape(ground, one.pos) }) : []
}

export const courtTaken = defineEvent<object>({ id: 'mothwood.courtTaken' })
export const lampLit = defineEvent<object>({ id: 'mothwood.lampLit' })
export const brighter = defineEvent<{ wave: number; vesh: boolean }>({ id: 'mothwood.brighter' })

export function theCourt(mission: Mission) {
	const take = mission.objective({ id: 'take', text: 'quest.mothwood.take', detail: 'quest.mothwood.take.detail' })
	const light = mission.objective({ id: 'light', text: 'quest.mothwood.light', detail: 'quest.mothwood.light.detail' })
	const garrison = mission.component<number[]>({ id: 'garrison', default: () => [] })
	const shining = mission.component<{ given: number; waves: number }>({ id: 'shining', default: () => ({ given: 0, waves: 0 }) })

	const taken = (world: World) => {
		for (const one of housesOf(world)) world.setOwner(one, PLAYER)
		const player = world.player(PLAYER)
		for (const [resource, amount] of Object.entries(byDifficulty(world, FOUND)))
			player.resources[resource] = (player.resources[resource] ?? 0) + amount
		reinforce(world, { player: PLAYER, units: { silkspinner: WORKERS }, at: 'courtMiddle', exact: true })
		// (whoever was at a wall of it leaves off)
		order(world, mine(world), { type: 'stop' })
		world.objectives.complete(PLAYER, take.id)
		world.events.emit(courtTaken, {})
	}

	/** Nobody burns down what they came to live in: until it is taken, only those who hold it can be hurt */
	mission.before('beforeDamage', (world, blow) => {
		if (!blow.target.isUnit && blow.target.owner === ENEMY && housesOf(world).includes(blow.target)) blow.cancel()
	})

	// the heroes of this wood are those who are in it: no altar of hers calls another, least of all the one who hunts her
	mission.before('available', (world, asked) => {
		if (asked.kind === 'unit' && world.named('moonlamp') && world.registry.unit(asked.id).hero && asked.id !== 'palewing') asked.available = false
	})

	const shines = mission.timer({
		id: 'shines',
		run(world, _, timer) {
			const lamp = world.named('moonlamp')
			if (!lamp?.alive || lamp.owner !== PLAYER) return
			const [near, sylie] = [world.query({ area: 'moonlight', owner: PLAYER }), sylieOf(world)]
			const giving = near.filter((one) => one.def.id === 'lampkeeper').length || (sylie && near.includes(sylie) ? HERS : 0)
			const asks = byDifficulty(world, ASKS)
			const known = world.state(shining)
			const given = Math.min(asks, known.given + giving * EVERY)
			let { waves } = known
			while (waves < WAVES.length && given >= WAVES[waves].from * asks) {
				const { roads, vesh, band: usual, hard = usual } = WAVES[waves]
				const band = byDifficulty(world, { normal: usual, hard })
				for (const path of roads) sendWave(world, { player: ENEMY, path, then: 'moonlight' }, band)
				waves++
				world.events.emit(brighter, { wave: waves, vesh: !!vesh })
			}
			world.setState(shining, { given, waves })
			if (Math.floor(world.time / BREATHES) > Math.floor((world.time - EVERY) / BREATHES))
				world.fx('moon-shine', { on: lamp, params: { much: given / asks } })
			world.objectives.progress(PLAYER, light.id, Math.floor((given / asks) * 100))
			if (given < asks) return
			world.timers.cancel(timer.id)
			world.events.emit(lampLit, {})
		}
	})

	mission.on(entityDied, (world, { entity }) => {
		const left = world.state(garrison)
		if (!left.includes(entity.id)) return
		const rest = left.filter((id) => id !== entity.id)
		world.setState(garrison, rest)
		if (!rest.length && world.objectives.has(PLAYER, take.id)) taken(world)
	})

	return {
		light,
		/** She is told to take it: done at once, where nobody is left who holds it */
		asks(world: World): void {
			world.objectives.add(PLAYER, take)
			if (!world.state(garrison).length) taken(world)
		},
		/** Those who hold it for Malcor: there from the start, for whoever looks in */
		begin(world: World): void {
			const all: Entity[] = GARRISON.flatMap(({ at, band }) => reinforce(world, { player: ENEMY, units: band, at, facing: Math.PI }))
			world.setState(
				garrison,
				all.map(({ id }) => id)
			)
		},
		/** The lamp begins to take light: from now on they come */
		kindle(world: World): void {
			world.objectives.add(PLAYER, light, { progress: { value: 0, max: 100 } })
			world.named('moonlamp')!.look = 'lit'
			world.timers.every(EVERY, shines, { data: undefined })
		},
		/** Those of Malcor's who are still there as it shines: they go */
		scatter(world: World): void {
			for (const one of world.query({ owner: ENEMY, kinds: ['unit'] })) if (one.alive) world.kill(one, undefined, false, 'removed')
		}
	}
}
export type TheCourt = ReturnType<typeof theCourt>
