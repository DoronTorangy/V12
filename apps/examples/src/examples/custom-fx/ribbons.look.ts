/**
 * Ribbons and orbits, on the client's side: effects whose parts go round where the effect is (`orbit`: how far out,
 * turns a second, how high, a lean, a figure, a climb) or along a way of their own (`path`), each leaving a ribbon
 * (`trail`) and sparkles. They are played on the mage and follow him
 */
import type { FxDef, FxHandle, FxPart, GameClientApi, ParticleDef } from '@v12-engine/client'
import { button, type ExampleLook, select } from '../../shell/look'
import { UNIT } from '../common/units'
import { aim, idsOf } from '../fx/stage'
import { RIBBONS_AT } from './ribbons'

/** Sparkles left by a part as it goes: a few soft dots, drifting a little */
const sparkles = (color: string): ParticleDef => ({
	rate: 40,
	lifetime: [0.4, 0.9],
	speed: [0, 0.3],
	size: [0.18, 0],
	color: [color, '#ffffff'],
	texture: 'flare'
})

/** A braid: three strands in a figure of eight, a third of a turn apart, climbing from the feet over the head and again */
const braid: FxDef = {
	length: 6,
	parts: ['#6ff2ff', '#c48bff', '#ff8fd8'].flatMap((color, i): FxPart[] => {
		const orbit = { radius: 0.7, figure: 2, depth: 0.45, phase: i / 3, turns: 1.1, climb: 1.6, height: [0.1, 2.3] as const }
		return [
			{ orbit, trail: { color, width: 0.22, soft: true, blend: 'add', time: 1.2, gap: 0.9, linger: 0.8 } },
			{ orbit, particles: sparkles(color) }
		]
	})
}

/** A spiral: two strands climbing round and round, closing in as they rise */
const spiral: FxDef = {
	length: 4,
	parts: ['#ffd76a', '#ff7a2a'].flatMap((color, i): FxPart[] => {
		const orbit = {
			radius: [
				[0, 1.3],
				[1, 0.2]
			] as const,
			turns: 1.4,
			phase: i / 2,
			height: [
				[0, 0.1],
				[1, 3]
			] as const
		}
		return [
			{ orbit, trail: { color, width: 0.3, soft: true, blend: 'add', time: 0.8, strength: [1, 0] } },
			{ orbit, particles: sparkles(color) }
		]
	})
}

/** A figure of eight lying flat round the feet, turning as a whole */
const eight: FxDef = {
	length: 5,
	parts: [
		{
			orbit: { radius: 1.6, figure: 2, depth: 0.6, turns: 0.7, spin: 0.3, height: 0.4 },
			trail: { color: '#7dff9a', width: 0.35, soft: true, blend: 'add', time: 1.4 }
		},
		{
			orbit: { radius: 1.6, figure: 2, depth: 0.6, turns: 0.7, spin: 0.3, height: 0.4, phase: 0.5 },
			trail: { color: '#d8ffe0', width: 0.15, soft: true, blend: 'add', time: 1.4 }
		}
	]
}

/** A halo: six motes round the head, leaning, bobbing, each with its ribbon */
const halo: FxDef = {
	length: 5,
	parts: Array.from({ length: 6 }, (_, i): FxPart => ({
		orbit: { radius: 0.55, turns: 0.9, phase: i / 6, height: 2.2, wobble: 0.25, bob: 0.08, bobs: 3 },
		trail: { color: '#fff2b0', width: 0.08, blend: 'add', soft: true, time: 0.5 }
	}))
}

/** Comets on a way of their own (`path`): out from the chest, over in an arc, down at a point ahead, four of them in turn */
const comets: FxDef = {
	length: 3.5,
	parts: [0, 1, 2, 3].map((i): FxPart => ({
		at: i * 0.35,
		for: 1.6,
		path: (age, life) => {
			const t = Math.min(age / life, 1)
			const side = (i % 2 ? 1 : -1) * (1 + i * 0.4)
			// up and over in an arc to a spot five cells ahead, swinging out to one side
			return [Math.sin(t * Math.PI) * side, 1.3 + Math.sin(t * Math.PI) * 2.5 - t * 1.2, t * 5]
		},
		trail: { color: ['#ff9a3a', '#ffd23c', '#ff5aa0', '#8fd8ff'][i], width: 0.28, blend: 'add', soft: true, time: 0.6, taper: true },
		particles: { rate: 60, lifetime: [0.3, 0.6], size: [0.25, 0], speed: [0.2, 0.8], color: ['#ffffff', '#ffb050'], texture: 'spark' }
	}))
}

/** The ribbons of this example, taken into the game's view */
export const ribbonsFx: Record<string, FxDef> = {
	'customFx.braid': braid,
	'customFx.spiral': spiral,
	'customFx.eight': eight,
	'customFx.halo': halo,
	'customFx.comets': comets
}

const NAMES: Record<string, string> = {
	'A braid': 'customFx.braid',
	'A spiral': 'customFx.spiral',
	'A figure of eight': 'customFx.eight',
	'A halo': 'customFx.halo',
	'Comets on a path': 'customFx.comets'
}

let chosen = 'customFx.braid'
let playing: FxHandle | undefined

/** Plays the chosen ribbons on the mage, the last let finish */
function play(client: GameClientApi): void {
	const [mage] = idsOf(client, UNIT.mage)
	if (mage === undefined) return
	playing?.stop()
	playing = client.fx.play(chosen, { on: mage })
}

export const ribbonsLook: ExampleLook = {
	controls: [
		select(
			'Ribbons',
			Object.keys(NAMES),
			'A braid',
			(client, name) => {
				chosen = NAMES[name] ?? chosen
				play(client)
			},
			'Which ribbons play round the mage: each a few lines of data'
		),
		button('Play', (client) => play(client), 'Plays the chosen ribbons on the mage again')
	],
	ready: (client) => {
		chosen = 'customFx.braid'
		aim(client, { x: RIBBONS_AT.x, z: RIBBONS_AT.z + 1 }, 14, 0.5)
		const first = window.setTimeout(() => play(client), 300)
		const again = window.setInterval(() => playing?.alive || play(client), 1000)
		return () => {
			window.clearTimeout(first)
			window.clearInterval(again)
			playing?.stop({ mode: 'at-once' })
		}
	}
}
