/** How the Coldforge's buildings look: brick that is never cold, smoke from every pot, embers over whatever is open, fire behind the masks */
import type { AttackLook, FxDef, UnitLook } from '@v12-engine/client'
import type { EffectName } from '../effects'
import { motes } from './effects'
import { builders } from './look'

const EMBER: [number, number, number] = [1, 0.5, 0.16]
const coldforge = builders({ dust: '#a08a80', chips: '#c0633f', rising: [1, 0.5, 0.12], lamp: EMBER, worn: true, glow: { day: 0.16, night: 0.6 } })

/** Coal smoke, thicker than the steam of others: what they burn is to be seen from far off (it is lit, so darker in the game than said here) */
const coalSmoke = (color: string, size: number, rate: number): FxDef => ({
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
				shape: { type: 'cylinder', radius: 0.16 * size, height: 0.1 },
				rate,
				lifetime: [2, 3.6],
				speed: [0.6 * size, 1.1 * size],
				size: [
					[0, 0.5 * size, 0.7 * size],
					[1, 1.9 * size, 2.7 * size]
				],
				color,
				alpha: [
					[0, 0],
					[0.12, 0.95],
					[0.6, 0.6],
					[1, 0]
				],
				rotation: [
					[0, -0.4, 0.4],
					[1, -0.1, 0.1]
				],
				wind: 0.8,
				noise: 0.2,
				prewarm: 2
			}
		}
	]
})
const smoke = coalSmoke('#b3a59e', 1.1, 8)
/** From what works hard */
const blackSmoke = coalSmoke('#6f6064', 1.45, 10)
const embers = motes('#ff8a2a', 0.22, 5, 0.8)
const manyEmbers = motes('#ff8a2a', 0.5, 14, 1)
/** What falls out of the silo's spout */
const ash = motes('#d9c9c6', 0.12, 4, 0.7)

/** It rears, and spits a lump of slag that bursts where it falls */
const SPIT: AttackLook = {
	clip: 'Attack',
	from: 'launch',
	shot: {
		model: 'folk/slag_shot.glb',
		size: 1.3,
		arc: 0.3,
		from: 'launch',
		fx: 'streak-slag' satisfies EffectName,
		impact: 'blast-slag' satisfies EffectName
	},
	launch: 'muzzle-slag' satisfies EffectName
}

export const COLDFORGE: Record<string, UnitLook> = {
	ashhall: coldforge('ashhall', {
		height: 5,
		cells: 4,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: smoke, at: ['smoke2', 'smoke3', 'smoke4'] },
			{ fx: blackSmoke, at: 'smoke1', while: 'working' }
		]
	}),
	ironhearth: coldforge('ironhearth', {
		height: 7,
		cells: 4,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: smoke, at: ['smoke2', 'smoke3', 'smoke4'] },
			{ fx: embers, at: ['ember1', 'ember2', 'ember3'] },
			{ fx: blackSmoke, at: 'smoke1', while: 'working' }
		]
	}),
	blackfurnace: coldforge('blackfurnace', {
		height: 9.5,
		cells: 4,
		works: true,
		lamps: ['light1', { at: 'light2', color: EMBER, intensity: 1.2, range: 9 }],
		gives: [
			{ fx: blackSmoke, at: ['smoke2', 'smoke5', 'smoke6'] },
			{ fx: smoke, at: ['smoke3', 'smoke7'] },
			{ fx: embers, at: ['ember1', 'ember2', 'ember3'] },
			{ fx: manyEmbers, at: 'heart' }
		],
		smokes: ['smoke1', 'smoke7']
	}),
	cinderstore: coldforge('cinderstore', { height: 3.3, cells: 2, gives: [{ fx: ash, at: 'ash1' }] }),
	slagpit: coldforge('slagpit', {
		height: 3.6,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: smoke, at: 'smoke1' },
			{ fx: embers, at: 'ember1' }
		]
	}),
	pyreofnames: coldforge('pyreofnames', {
		height: 4.9,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: embers, at: ['ember2', 'ember3'] },
			{ fx: manyEmbers, at: 'ember1' }
		]
	}),
	quenchworks: coldforge('quenchworks', { height: 4.1, cells: 3, works: true, lamps: ['light1'], gives: [{ fx: smoke, at: 'smoke1' }] }),
	burningchapel: coldforge('burningchapel', {
		height: 5.1,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: smoke, at: 'smoke1' },
			{ fx: embers, at: ['ember1', 'ember2'] },
			{ fx: manyEmbers, at: 'fire1', while: 'working' }
		]
	}),
	smeltyard: coldforge('smeltyard', {
		height: 4.6,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: blackSmoke, at: 'smoke1' },
			{ fx: embers, at: ['ember1', 'ember2'] }
		]
	}),
	giantmould: coldforge('giantmould', {
		height: 4.5,
		cells: 3,
		works: true,
		lamps: ['light1'],
		gives: [
			{ fx: smoke, at: ['smoke1', 'smoke2'] },
			{ fx: embers, at: ['ember1', 'ember2'] }
		]
	}),
	slagspout: coldforge('slagspout', {
		height: 6.2,
		cells: 2,
		lamps: ['light1'],
		gives: [
			{ fx: smoke, at: 'smoke1' },
			{ fx: embers, at: 'ember1' }
		],
		attack: SPIT,
		aims: { joint: 'head', pitch: 0.7 }
	}),
	bellows: coldforge('bellows', {
		height: 3.8,
		cells: 2,
		lamps: ['light1'],
		gives: [{ fx: manyEmbers, at: 'ember1' }],
		more: { casts: { stoke: { clip: 'Work', fx: motes('#ffb04a', 0.6, 40, 1.4) } } }
	})
}
