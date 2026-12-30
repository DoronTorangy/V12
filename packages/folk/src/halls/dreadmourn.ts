/**
 * How the Dreadmarrow's buildings look: burnt flesh that breathes a thin black smoke, amber that looks out of it and burns in the skulls, and
 * where the dead are kept warm (the throne, the furnace) a pale fire without any colour, so that it is never taken for the owner's
 */
import type { AttackLook, FxDef, UnitLook } from '@v12-engine/client'
import type { EffectName } from '../effects'
import { type Burning, flames, motes } from './effects'
import { builders } from './look'

const AMBER: [number, number, number] = [1, 0.63, 0.24]
const PALE: [number, number, number] = [0.95, 0.9, 0.82]
const pale = (at: string, range = 7) => ({ at, color: PALE, intensity: 0.9, range })

/** The pale fire's colours: bone at its heart, ash where it goes out */
const ASHEN: Burning = [
	[0.8, 0.77, 0.72, 1],
	[0.6, 0.57, 0.53, 1],
	[0.3, 0.28, 0.27, 1]
]

/** A small fire that burns there always, `size` metres high: amber, or pale where the dead are kept warm */
const tongues = (size: number, cold = false): FxDef => ({
	priority: -1,
	range: 45,
	detail: { full: 24, far: 45, least: 0.3 },
	parts: [cold ? flames(size, ASHEN, 'palefire') : flames(size), ...motes(cold ? '#cfc8ba' : '#ffae3a', 0.2 * size, 4, 0.6).parts!]
})
const dreadmarrow = builders({
	dust: '#5d525c',
	chips: '#b9ab93',
	rising: [1, 0.62, 0.2],
	lamp: AMBER,
	glow: { day: 0.2, night: 0.7 },
	rubble: 'dreadrubble',
	born: '#e08222',
	worn: true
})

/** What lies about them and rises where they breathe: black, thin, slow (it is lit, so darker in the game than said here) */
const breath = (size: number, rate = 4): FxDef => ({
	priority: -1,
	range: 45,
	detail: { full: 22, far: 45, least: 0.3 },
	parts: [
		{
			particles: {
				texture: 'fx/smoke.png',
				fallback: 'puff',
				flipbook: { columns: 4, rows: 2, fps: 0, random: true },
				blend: 'alpha',
				lit: true,
				angle: [0, 6.28],
				shape: { type: 'cylinder', radius: 0.3 * size, height: 0.1 },
				rate,
				lifetime: [2.4, 4],
				speed: [0.25 * size, 0.6 * size],
				size: [
					[0, 0.4 * size, 0.6 * size],
					[1, 1.6 * size, 2.3 * size]
				],
				color: '#5a4f5c',
				alpha: [
					[0, 0],
					[0.2, 0.6],
					[0.6, 0.35],
					[1, 0]
				],
				rotation: [
					[0, -0.3, 0.3],
					[1, -0.1, 0.1]
				],
				wind: 0.6,
				noise: 0.25,
				prewarm: 2
			}
		}
	]
})
const sparks = motes('#ffae3a', 0.25, 4, 0.7)
const manySparks = motes('#ffae3a', 0.5, 14, 1)
const meal = motes('#d8cdb8', 0.4, 12, 0.5)
const drips = motes('#ffb85a', 0.12, 3, -0.5)
const low = tongues(0.6)
const small = tongues(0.8)
const high = tongues(2, true)

/** It bows its head, opens it, and looks */
const GAZE: AttackLook = {
	clip: 'Attack',
	from: 'launch',
	shot: { fx: 'streak-gaze' satisfies EffectName, from: 'launch', impact: 'hit-gaze' satisfies EffectName },
	launch: 'muzzle-gaze' satisfies EffectName
}

export const DREADMARROW: Record<string, UnitLook> = {
	maw: dreadmarrow('maw', {
		height: 4.1,
		cells: 4,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: breath(1.1), at: 'smoke1' },
			{ fx: sparks, at: 'ember1' },
			{ fx: manySparks, at: 'ember1', while: 'working' }
		]
	}),
	marrowgate: dreadmarrow('marrowgate', {
		height: 6.5,
		cells: 4,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: breath(1.1), at: 'smoke1' },
			{ fx: small, at: ['cold1', 'cold2'] },
			{ fx: low, at: 'cold3' },
			{ fx: manySparks, at: 'ember1', while: 'working' }
		]
	}),
	throneofpromises: dreadmarrow('throneofpromises', {
		height: 9.9,
		cells: 4,
		works: true,
		lamps: ['light1', pale('cold4', 10)],
		gives: [
			{ fx: breath(1.1), at: 'smoke1' },
			{ fx: small, at: ['cold1', 'cold2'] },
			{ fx: low, at: 'cold3' },
			{ fx: high, at: ['cold4', 'cold5', 'cold6'] },
			{ fx: manySparks, at: 'ember1', while: 'working' }
		]
	}),
	corpseheap: dreadmarrow('corpseheap', { height: 3.5, cells: 2, lamps: ['light1'], gives: [{ fx: low, at: 'cold1' }] }),
	flayingyard: dreadmarrow('flayingyard', { height: 3.8, cells: 3, works: true, lamps: ['light1'], gives: [{ fx: low, at: 'cold1' }] }),
	vowstone: dreadmarrow('vowstone', {
		height: 3.7,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: low, at: ['cold1', 'cold2'] },
			{ fx: sparks, at: ['ember1', 'ember2'] },
			{ fx: manySparks, at: ['ember1', 'ember2'], while: 'working' }
		]
	}),
	bonemill: dreadmarrow('bonemill', {
		height: 5.1,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: sparks, at: 'ember1' },
			{ fx: meal, at: 'dust1', while: 'working' }
		]
	}),
	choiroftongues: dreadmarrow('choiroftongues', {
		height: 4.3,
		cells: 3,
		works: true,
		lamps: ['light1', 'light2'],
		gives: [
			{ fx: breath(0.6, 3), at: ['voice1', 'voice2', 'voice3'] },
			{ fx: sparks, at: 'voice1' },
			{ fx: manySparks, at: ['voice1', 'voice2', 'voice3'], while: 'working' }
		]
	}),
	stitchingfloor: dreadmarrow('stitchingfloor', {
		height: 3.6,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: low, at: 'cold1' },
			{ fx: sparks, at: 'ember1' }
		]
	}),
	birthingpit: dreadmarrow('birthingpit', {
		height: 4.4,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: drips, at: 'drip1' },
			{ fx: manySparks, at: 'heart', while: 'working' }
		]
	}),
	gazingskull: dreadmarrow('gazingskull', {
		height: 5.6,
		cells: 2,
		lamps: ['light1'],
		gives: [{ fx: low, at: 'cold1' }],
		attack: GAZE,
		aims: { joint: 'head', pitch: 0.6 }
	}),
	gravefurnace: dreadmarrow('gravefurnace', {
		height: 4.2,
		cells: 3,
		lamps: [pale('light1', 10), pale('light2', 6)],
		gives: [
			{ fx: high, at: 'cold1' },
			{ fx: tongues(1, true), at: 'cold2' }
		]
	})
}
