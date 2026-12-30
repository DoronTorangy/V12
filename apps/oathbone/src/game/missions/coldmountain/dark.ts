/**
 * The light goes out. Malcor Duskregent has what he came for: everybody who could stop him, up on one mountain, tired, in the dark. Three
 * parts, and Ashka beside the player now:
 *
 *	lamps    he is not to be seen, and what is his comes out of the dark from every side that has no light. Three braziers stand cold: who
 *	         holds the ground at one for a few breaths lights it, and nothing comes from there any more. Vesh Silkreaver hunts between them
 *	mirrors  with all three lit he has nowhere left to stand but in front of them. Twice he puts the light out again, and has to be found again
 *	sea      the last time there is no fire left to light: Vaela asks the snow, which was the sea once
 *
 * The children are behind the player. If there is nobody left on the shelf to stand before them, it is lost
 */
import { applyBuff, type Entity, exactMath, type Mission, stance, wait, waitUntil, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { away, type Band, bandOf, byDifficulty, order, reinforce } from '../../lib/index'
import { boss, neverBelow } from './bosses'
import type { Heat } from './heat'
import { kindled } from './houses'
import { COMPANIONS, DUSK, GUARD, malcorOf, ownNear, partOf, peopleIn, spot, TEAM } from './places'

/** The braziers, and where what comes from their side comes from */
const LAMPS = [
	{ name: 'lamp1', fire: 'lampfire1', from: 'fromWest' },
	{ name: 'lamp2', fire: 'lampfire2', from: 'fromEast' },
	{ name: 'lamp3', fire: 'lampfire3', from: 'fromSouth' }
] as const
/** Seconds somebody has to hold the ground at one, how near, and how near nobody of his may be */
const KINDLES = 6
const NEAR = 3.6
const FOE = 3
/** Seconds between what comes from one side, and how many of his there are at most */
const COMES = { easy: 28, normal: 16, hard: 10 }
const MOST = { easy: 14, normal: 22, hard: 38 }
/** Seconds with nobody on the shelf until it is over */
const ALONE = 10
/** What is left of him as he puts out the light, the first time and the second, and as he has lost */
const HIDES = [0.64, 0.3]
const BREAKS = 0.04

/** What comes, one after another, each a question of its own: many; shooters behind a wall; what sleeps a line; who takes the healers */
const BANDS: Band[] = [
	{ gloomstitch: 4 },
	{ gloomstitch: 2, duskneedle: 3 },
	{ gloomstitch: 3, sporelobber: 1 },
	{ veildancer: 2, duskneedle: 2 },
	{ gloomstitch: 3, duskneedle: 2, hushweaver: 1 },
	{ thornmantle: 1, gloomstitch: 3 }
]

/** Where each of them stands as the light goes out, from the middle of the shelf */
const STAND = [
	['orsen', -0.6, 2.4],
	['ashka', 1.4, 3],
	['sylie', 0.6, 4.2],
	['vaela', -4.8, 1.6],
	['torrun', 3.2, 0.6]
] as const

interface Dark {
	lit: number[]
	/** Seconds the ground has been held at each */
	held: number[]
	/** Which band is next, by side */
	sent: number[]
	/** How often he has put the light out */
	hidden: number
	/** Whether he is out of sight now */
	unseen: boolean
	alone: number
	over: boolean
}

export function theDark(mission: Mission, { heat }: { heat: Heat }) {
	const quest = mission.objective({ id: 'lamps', text: 'quest.coldmountain.lamps', detail: 'quest.coldmountain.lamps.detail', required: false })
	const last = mission.objective({ id: 'malcor', text: 'quest.coldmountain.malcor', detail: 'quest.coldmountain.malcor.detail' })
	const state = mission.component<Dark>({
		id: 'dark',
		default: () => ({ lit: [], held: [0, 0, 0], sent: [0, 1, 2], hidden: 0, unseen: true, alone: 0, over: false })
	})
	const change = (world: World, what: Partial<Dark>) => world.setState(state, { ...world.state(state), ...what })

	neverBelow(mission, (world, one) => {
		if (one !== malcorOf(world)) return undefined
		return HIDES[world.state(state).hidden] ?? BREAKS * 0.5
	})

	const his = (world: World) => world.find({ owner: DUSK }).filter((one) => one.alive && one.def.id !== 'embermaw')

	/** The sky with no light in it but the kiln's */
	function night(world: World, over: number): void {
		const { light, horizon, fog } = heat.skyOf(world)
		world.setEnvironment(
			{
				sky: [0.16, 0.13, 0.3],
				light: { ...light, ambient: 0.62, ambientColor: [0.5, 0.46, 0.92], ground: [0.42, 0.24, 0.3], sun: 0.3, sunColor: [0.62, 0.56, 1] },
				...(fog && { fog: { ...fog, color: [0.2, 0.15, 0.32] } }),
				...(horizon && {
					horizon: {
						...horizon,
						sky: { high: [0.07, 0.06, 0.18], low: [0.3, 0.16, 0.34], glow: [0.9, 0.3, 0.2] },
						clouds: { cover: 0.8, lit: [0.36, 0.24, 0.42], shade: [0.1, 0.08, 0.2] }
					}
				})
			},
			{ over }
		)
	}

	function put(world: World, lamps: readonly number[], on: boolean): void {
		world.setEnvironment(
			kindled(
				world.map.environment,
				lamps.map((i) => LAMPS[i].fire),
				on
			),
			{ over: on ? 0.8 : 0.4 }
		)
	}

	/** One is lit: nothing of his stands well in it */
	function kindle(world: World, i: number): void {
		const { lit } = world.state(state)
		if (lit.includes(i)) return
		const at = spot(world, LAMPS[i].name)
		change(world, { lit: [...lit, i] })
		put(world, [i], true)
		world.fx('sunburst', { at, params: { size: 2, sound: 'lamp-lit' } })
		for (const one of his(world)) if (away(one.pos, at) < 11 && one !== malcorOf(world)) applyBuff(world, one, 'dazzled')
		world.objectives.progress(PLAYER, quest.id, lit.length + 1)
	}

	function hides(world: World): void {
		const { hidden, lit } = world.state(state)
		put(world, lit, false)
		change(world, { lit: [], held: [0, 0, 0], hidden: hidden + 1, unseen: true })
		world.objectives.progress(PLAYER, quest.id, 0)
		const malcor = malcorOf(world)
		if (!malcor) return
		world.fx('eclipse', { at: { x: malcor.pos.x, z: malcor.pos.z } })
		world.setHidden(malcor, true)
	}

	function shows(world: World): void {
		const malcor = malcorOf(world)
		if (!malcor || !world.state(state).unseen) return
		change(world, { unseen: false })
		// where the player's own are thickest: he likes to be looked at
		world.setHidden(malcor, false, spot(world, 'shelf'))
		malcor.mana = malcor.maxMana
		for (const ability of malcor.abilities) ability.cooldown = 0
		world.fx('mirrorcourt', { at: spot(world, 'shelf') })
	}

	const goal = (world: World) => spot(world, 'kilnMouth')
	const comes = mission.timer<{ side: number }>({
		id: 'comes',
		run(world, { side }) {
			const { lit, sent, over } = world.state(state)
			if (over) return
			world.timers.after(byDifficulty(world, COMES), comes, { side })
			const band = BANDS[sent[side] % BANDS.length]
			if (lit.includes(side)) return
			const count = bandOf(world, DUSK, band).reduce((sum, [, many]) => sum + many, 0)
			if (his(world).length + count > byDifficulty(world, MOST)) return
			change(world, { sent: sent.map((n, i) => (i === side ? n + 1 : n)) })
			reinforce(world, { player: DUSK, units: band, at: LAMPS[side].from, to: goal(world) })
		}
	})

	const watch = mission.timer({
		id: 'lamps',
		run(world, _data: undefined, timer) {
			const { held, lit, alone, over, unseen, hidden } = world.state(state)
			if (over) return world.timers.cancel(timer.id)
			// (he keeps the wounds he hid with, however long the braziers stand cold)
			const malcor = malcorOf(world)
			if (malcor && hidden) malcor.health = Math.min(malcor.health, malcor.maxHealth * HIDES[hidden - 1])
			const now = held.map((seconds, i) => {
				if (lit.includes(i)) return 0
				const at = spot(world, LAMPS[i].name)
				const contested = his(world).some((one) => !one.hidden && away(one.pos, at) < FOE)
				return ownNear(world, at, NEAR).length && !contested ? seconds + 0.5 : 0
			})
			const nobody = !peopleIn(world, PLAYER, 'shelf').length
			change(world, { held: now, alone: nobody ? alone + 0.5 : 0 })
			for (const [i, seconds] of now.entries()) {
				if (seconds > 0 && seconds < KINDLES) world.fx('embers', { at: spot(world, LAMPS[i].name), params: { rate: 10 + seconds * 12 } })
				if (seconds >= KINDLES) kindle(world, i)
			}
			if (alone + 0.5 >= ALONE && nobody) {
				// (the kilns' people fight on by themselves: a side with somebody left on it has not lost)
				for (const seat of [ENEMY, GUARD]) world.sides.setTeam(seat, TEAM.mountain)
				world.objectives.fail(PLAYER, last.id, 'coldmountain.defeat.children')
			}
			// (what is his and stands about has its orders again)
			if (!unseen || world.tick % (world.tickRate * 6)) return
			const idle = his(world).filter((one) => !one.hidden && !one.currentOrder)
			order(world, idle, { type: 'attackMove', point: goal(world) })
		}
	})

	const allLit = waitUntil((world: World) => world.state(state).lit.length === LAMPS.length)
	const downTo = (part: number) => waitUntil((world: World) => partOf(malcorOf(world)) <= part + 0.01)
	const says =
		(speaker: string, text: string, seconds = 3.2) =>
		(world: World) =>
			void world.dialog.say(PLAYER, { speaker, text, seconds })

	return {
		last,
		/** As the film of the mask ends: whatever it showed is so now, seen or skipped */
		falls(world: World): void {
			for (const one of world.find({ owner: DUSK })) if (one.def.id !== 'embermaw') world.kill(one, undefined, false, 'removed')
			world.sides.setTeam(DUSK, TEAM.dusk)
			heat.hold(world)
			night(world, 0.5)
			// where the film left them: she beside him, their backs to the fire
			const shelf = spot(world, 'shelf')
			for (const [name, x, z] of STAND) {
				const one = world.named(name)
				if (one?.alive) world.place(one, { x: shelf.x + x, z: shelf.z + z })
			}
			const company = [...COMPANIONS.map((name) => world.named(name)), world.named('ashka')].filter((one): one is Entity => !!one?.alive)
			for (const one of company) {
				world.heal(one, one.maxHealth * 0.6)
				one.mana = one.maxMana
			}
			world.checkpoint('coldmountain.checkpoint.dark')
			world.objectives.add(PLAYER, last)
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: LAMPS.length } })
			world.hint(PLAYER, 'coldmountain.hint.lamps', { seconds: 12 })
			world.reveal(TEAM.player, spot(world, 'shelf'), 16, 100000)
			const malcor = boss(world, { type: 'duskregent', name: 'malcor', owner: DUSK, at: goal(world), fifths: 50 })
			world.setHidden(malcor, true)
			for (const side of LAMPS.keys()) world.timers.after(4 + side * 5, comes, { side })
			world.timers.every(0.5, watch, {})
		},
		fight: [
			waitUntil((world: World) => world.state(state).lit.length > 0),
			(world: World) => {
				const from = spot(world, 'fromSouth')
				const vesh = boss(world, { type: 'silkreaver', name: 'vesh', owner: DUSK, at: from, facing: 0, fifths: 12 })
				vesh.remove(stance)
				order(world, [vesh], { type: 'attackMove', point: goal(world) })
			},
			says('silkreaver', 'coldmountain.dark.vesh'),
			allLit,
			shows,
			says('duskregent', 'coldmountain.dark.found'),
			downTo(HIDES[0]),
			hides,
			says('duskregent', 'coldmountain.dark.hides'),
			allLit,
			shows,
			says('cinderhart', 'coldmountain.dark.there'),
			downTo(HIDES[1]),
			hides,
			(world: World) => {
				// this time the braziers are cold for good
				world.objectives.complete(PLAYER, quest.id)
				change(world, { held: [-1e6, -1e6, -1e6] })
			},
			says('duskregent', 'coldmountain.dark.last'),
			wait(5),
			says('krakenbride', 'coldmountain.dark.vaela', 4),
			wait(3),
			(world: World) => {
				const at = spot(world, 'shelf')
				for (let i = 0; i < 6; i++)
					world.fx('highwater', { at: { x: at.x + exactMath.cos(i * 1.05) * 9, z: at.z + 3 + exactMath.sin(i * 1.05) * 7 } })
				for (const i of LAMPS.keys()) kindle(world, i)
				for (const one of his(world)) if (!one.hidden) applyBuff(world, one, 'dazzled')
				shows(world)
				const malcor = malcorOf(world)
				if (malcor) applyBuff(world, malcor, 'dazzled')
			},
			downTo(BREAKS),
			(world: World) => {
				change(world, { over: true })
				for (const one of his(world)) if (one !== malcorOf(world)) world.kill(one)
			}
		]
	}
}
export type TheDark = ReturnType<typeof theDark>
