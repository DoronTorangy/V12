/**
 * `@v12-engine/client/testing` (cinematic plan F1): every lane of the client's own played through `stepCinematic` as a
 * game's test would, on a test's stage that writes down what is done to it, by the client's own director: the camera's
 * keys, the screen, the picture, time and the world's look, dialog that waits and its Enter, a choice picked, sound,
 * waits on a key and on an event, an include, the units' clips, orders, hides and tints, effects, hooks; what the
 * director asks of the game around it (hold, hands, the HUD, the letterbox, the camera put back); a skip; a script
 */
import { describe, expect, it } from 'vitest'
import { readCinematic, type Cinematic } from '@v12-engine/client'
import { stepCinematic, testStage } from '@v12-engine/client/testing'

const shot = (x: number) => ({ x, z: 0, distance: 30, yaw: 0, pitch: 0.9 })
const units = [
	{ id: 7, name: 'hero', type: 'footman', x: 10, z: 10 },
	{ id: 8, type: 'grunt', owner: 2, x: 40, z: 40 }
]

describe('stepCinematic', () => {
	it('plays the camera between its keys, the screen, the picture, time and the world’s look', async () => {
		const def = readCinematic({
			id: 'look',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: shot(0) },
						{ at: 4, value: shot(40) }
					]
				},
				{ id: 'screen', kind: 'screen', items: [{ at: 1, for: 2, letterbox: 2.39, in: 0, out: 0 }] },
				{
					id: 'picture',
					kind: 'picture',
					items: [
						{ at: 0, value: { saturation: 1 } },
						{ at: 2, value: { saturation: 0.2 } }
					]
				},
				{ id: 'time', kind: 'time', items: [{ at: 1, for: 1, rate: 0.25 }] },
				{
					id: 'env',
					kind: 'env',
					items: [
						{ at: 0, value: { hour: 8 } },
						{ at: 2, value: { hour: 20 } }
					]
				}
			]
		})
		const run = await stepCinematic(def, { seconds: 2, units })
		expect(run.stage.pose().x).toBeCloseTo(20, 0)
		expect(run.stage.screen!.get().bars).toMatchObject({ kind: 'letterbox', ratio: 2.39, amount: 1 })
		expect(run.stage.of('picture').length).toBeGreaterThan(0)
		expect(run.stage.of('time').map((call) => call.args[0])).toContain(0.25)
		expect(run.stage.of('hour').at(-1)?.args[0]).toBeCloseTo(20, 0)
		await run.step(1.95)
		// a hair before the end: the last shot almost reached
		expect(run.stage.pose().x).toBeGreaterThan(39)
		await run.step(1)
		expect(run.outcome).toBe('ended')
		// what the director asked of the game, and gave back: the view eased back to where the game had it
		expect(run.host).toEqual(['lock', 'hide', 'frame letterbox', 'unlock', 'show', 'unframe', 'camera eased back'])
		expect(run.stage.pose().x).toBe(0)
	})

	it('lets the world run over a stretch though it holds it: a march', async () => {
		const def = readCinematic({ id: 'march', length: 3, lanes: [{ id: 'time', kind: 'time', items: [{ at: 1, for: 1, rate: 1, run: true }] }] })
		const run = await stepCinematic(def, { seconds: 3, play: { hold: true } })
		expect(run.stage.of('time').map((call) => call.args)).toEqual([[1, true], [null]])
		await run.step(0.5)
		expect(run.outcome).toBe('ended')
	})

	it('says lines, holds on one that waits until Enter, and hears a choice picked', async () => {
		const def = readCinematic({
			id: 'talk',
			lanes: [
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 0, for: 1, speaker: 'hero', text: 'Hold the line.', waits: true },
						{
							at: 2,
							speaker: 'hero',
							text: 'Which way?',
							options: [
								{ id: 'left', label: 'Left' },
								{ id: 'right', label: 'Right' }
							],
							choice: 'way'
						}
					]
				}
			]
		})
		const run = await stepCinematic(def, { seconds: 1.5, units })
		expect(run.said()).toEqual(['hero: Hold the line.'])
		// the clock stands on the line that waits
		const held = run.time
		await run.step(1)
		expect(run.time).toBeCloseTo(held, 2)
		await run.key('Enter')
		await run.step(1.2)
		expect(run.time).toBeGreaterThan(held + 0.5)
		// the choice shows, and holds the clock until it is answered
		expect(run.stage.choosing?.menu.options.map((option) => option.id)).toEqual(['left', 'right'])
		await run.step(1)
		expect(run.outcome).toBeUndefined()
		await run.pick('right')
		await run.step(1)
		expect(run.playing.cut.params.way).toBe('right')
		expect(run.outcome).toBe('ended')
	})

	it('plays sound, waits on a key and on an event, includes another, and runs hooks', async () => {
		const outro = readCinematic({ id: 'outro', lanes: [{ id: 'audio', kind: 'audio', items: [{ at: 0, stinger: 'horn' }] }] })
		const def = readCinematic({
			id: 'waits',
			lanes: [
				{ id: 'audio', kind: 'audio', items: [{ at: 0, music: 'battle', crossfade: 1 }] },
				{
					id: 'control',
					kind: 'control',
					items: [
						{ at: 1, wait: 'key', key: 'KeyE' },
						{ at: 2, wait: 'event', event: 'death', unit: 'hero' },
						{ at: 3, include: 'outro', for: 1 }
					]
				},
				{ id: 'hooks', kind: 'hooks', items: [{ at: 0.5, hook: 'ping' }] }
			]
		})
		const heard: string[] = []
		const run = await stepCinematic(def, { seconds: 1.5, units, entries: { outro }, hooks: { ping: () => void heard.push('ping') } })
		expect(run.stage.of('music')[0].args[0]).toEqual(['battle'])
		expect(heard).toEqual(['ping'])
		const waiting = run.time
		await run.step(1)
		expect(run.time).toBeCloseTo(waiting, 2)
		await run.key('KeyE')
		await run.step(1.5)
		// waits on the hero's death now
		const dying = run.time
		await run.step(0.5)
		expect(run.time).toBeCloseTo(dying, 2)
		run.stage.event({ type: 'death', id: 7 } as never)
		await run.step(3)
		expect(run.stage.of('sound').map((call) => call.args[0])).toContain('horn')
		expect(run.outcome).toBe('ended')
	})

	it('plays the units’ clips, sends their orders, hides and tints them, plays effects; a skip puts them back', async () => {
		const def = readCinematic({
			id: 'units',
			lanes: [
				{
					id: 'units',
					kind: 'units',
					items: [
						{ at: 0, unit: 'hero', clip: 'cheer' },
						{ at: 0.5, unit: 'hero', order: 'move', to: { x: 20, z: 20 } },
						{ at: 1, for: 2, unit: 'hero', hidden: true },
						{ at: 1, for: 2, unit: 'hero', tint: [1, 0, 0] }
					]
				},
				{ id: 'fx', kind: 'fx', items: [{ at: 1, for: 1, fx: 'fire', where: 'hero' }] }
			]
		})
		const stage = testStage({ units })
		const run = await stepCinematic(def, { stage, seconds: 1.5 })
		expect(stage.of('clip').map((call) => call.args.slice(0, 2))).toEqual([[7, 'cheer']])
		expect(stage.sent).toHaveLength(1)
		expect(stage.hidden.has(7)).toBe(true)
		expect(stage.of('tint')[0].args).toEqual([7, [1, 0, 0]])
		expect(stage.of('fx')[0].args[0]).toBe('fire')
		await run.skip()
		expect(run.outcome).toBe('skipped')
		expect(stage.hidden.has(7)).toBe(false)
		expect(stage.of('fx.stop')).toHaveLength(1)
	})

	it('plays a script, held and its camera put back after', async () => {
		const script: Cinematic = async (cut) => {
			await cut.camera({ at: { x: 30, z: 0 } }, 1)
			await cut.say('hero', 'Onwards.', 1)
		}
		const run = await stepCinematic(script, { seconds: 3, play: { hold: true, back: true } })
		expect(run.said()).toEqual(['hero: Onwards.'])
		expect(run.outcome).toBe('ended')
		expect(run.host).toContain('hold')
		expect(run.host).toContain('release')
		expect(run.host.some((what) => what.startsWith('camera'))).toBe(true)
		// what is written down says when
		expect(run.stage.of('say')[0].at).toBeCloseTo(1, 1)
	})
})
