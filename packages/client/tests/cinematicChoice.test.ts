/**
 * Choices and branching (cinematic plan C3): `cut.choose` shows its answers with their keys (the ones its conditions
 * leave), is picked by a key, a click (the menu's `pick`) or `cut.pick`, takes its default once its seconds are up
 * (on the screen's time), keeps the answer as a param and sends it to the rules; a def's choice clip stands the clock
 * still until it is answered and goes where its `then` says (a marker, the end, on); a loop back to a marker is
 * stopped; a seek past a choice does not ask; the rules hear the pick as `cinematicChoice` and a sequence branches on it
 */
import { cinematicChoice as cinematicChoiceEvent } from '@v12-engine/engine'
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import { type ChoiceMenu, type CinematicPose, Cut, type CutInput, keyMatches, type LineInfo, DialogQueue, readCinematic } from '@v12-engine/client'
import { createWorld, defineSequence, type Rules, Logger, type PlayerCommand, waitFor } from '@v12-engine/engine'
import type { Stage } from '#client/client/cinematic'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain, PLAYER } from './helpers'

/** A stage that writes down the menus shown and the commands sent, its keys sent by the test */
function staged() {
	let pose: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const menus: (ChoiceMenu & { pick: (id: string) => void; hidden: boolean })[] = []
	const sent: PlayerCommand[] = []
	const inputs = new Set<(input: CutInput) => void>()
	const said: LineInfo[] = []
	const dialog = new DialogQueue({ show: (line) => (said.push(line), () => {}) })
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: (next: CinematicPose) => void (pose = next), shake: () => {} },
		where: () => undefined,
		named: () => undefined,
		playClip: () => false,
		dialog,
		words: (text: string) => text,
		send: (command: PlayerCommand) => void sent.push(command),
		onInput: (listener: (input: CutInput) => void) => (inputs.add(listener), () => inputs.delete(listener)),
		choice: {
			show: (menu: ChoiceMenu, pick: (id: string) => void) => {
				const shown = { ...menu, pick, hidden: false }
				menus.push(shown)
				return () => void (shown.hidden = true)
			}
		}
	} as Stage
	const cut = new Cut(stage)
	cut.log = new Logger({ level: 'error' })
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 5; i++) await Promise.resolve()
	}
	const key = (code: string, key = code) => {
		for (const listener of [...inputs]) listener({ kind: 'key', code, key })
	}
	return { cut, menus, sent, frames, key, said }
}

const answers = [
	{ id: 'fight', label: 'Fight' },
	{ id: 'pay', label: 'Pay him' },
	{ id: 'flee', label: 'Run', when: { param: 'coward' } }
]

describe('cut.choose', () => {
	it('shows the answers its conditions leave, with their keys; a key picks; the answer is kept and sent', async () => {
		const { cut, menus, sent, key } = staged()
		cut.id = 'campaign.giant'
		const answer = cut.choose(answers, { name: 'giant', question: 'Well?' })
		expect(menus[0].options).toEqual([
			{ id: 'fight', label: 'Fight', key: '1' },
			{ id: 'pay', label: 'Pay him', key: '2' }
		])
		expect(menus[0].question).toBe('Well?')
		key('Digit3')
		key('Numpad2', '2')
		expect(await answer).toBe('pay')
		expect(menus[0].hidden).toBe(true)
		expect(cut.params.giant).toBe('pay')
		expect(sent).toEqual([{ type: 'cinematicChoice', cinematic: 'campaign.giant', question: 'giant', choice: 'pay' }])
	})

	it('a click (the menu’s pick) or code picks; a timed choice takes its default on the screen’s time', async () => {
		const clicked = staged()
		const byClick = clicked.cut.choose(answers)
		clicked.menus[0].pick('fight')
		expect(await byClick).toBe('fight')
		const coded = staged()
		const byCode = coded.cut.choose(answers)
		expect(coded.cut.pick('pay')).toBe(true)
		expect(await byCode).toBe('pay')
		expect(coded.cut.pick('pay')).toBe(false)
		const timed = staged()
		timed.cut.id = 'x'
		const late = timed.cut.choose(answers, { seconds: 2, default: 'pay' })
		await timed.frames(1)
		timed.cut.clock.pause()
		await timed.frames(3)
		timed.cut.clock.resume()
		await timed.frames(1.2)
		expect(await late).toBe('pay')
		expect(timed.sent[0]).toMatchObject({ choice: 'pay', timedOut: true })
		expect(keyMatches('f', { code: 'KeyF', key: 'f' })).toBe(true)
	})
})

describe('a choice in a def', () => {
	const def = (then: Record<string, string>) =>
		readCinematic({
			id: 'campaign.giant',
			markers: [{ at: 3, name: 'fight' }],
			lanes: [
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 0, for: 0.5, speaker: 'giant', text: 'Pay, or fight.' },
						{ at: 1, choice: 'answer', options: answers, then },
						{ at: 1.5, for: 1, speaker: 'giant', text: 'Wise.', when: { param: 'answer', equals: 'pay' } },
						{ at: 3, for: 1, speaker: 'giant', text: 'Then die.' }
					]
				}
			]
		})

	it('stands the clock still until answered, and goes to its marker for one answer and on for another', async () => {
		const fighting = staged()
		void fighting.cut.play(def({ fight: 'marker:fight' })).catch(() => {})
		await fighting.frames(2)
		expect(fighting.cut.clock.time).toBeCloseTo(1, 1)
		fighting.key('Digit1')
		await fighting.frames(0.2)
		expect(fighting.cut.clock.time).toBeGreaterThanOrEqual(3)
		await fighting.frames(0.5)
		expect(fighting.said.map((line) => line.text)).toEqual(['Pay, or fight.', 'Then die.'])
		const paying = staged()
		void paying.cut.play(def({ fight: 'marker:fight' })).catch(() => {})
		await paying.frames(1.2)
		paying.key('Digit2')
		await paying.frames(2.5)
		expect(paying.said.map((line) => line.text)).toEqual(['Pay, or fight.', 'Wise.', 'Then die.'])
	})

	it('ends the cinematic for an answer that says so; a seek past a choice does not ask; a loop back is stopped', async () => {
		const ending = staged()
		let over = false
		void ending.cut.play(def({ pay: 'end' })).then(() => (over = true))
		await ending.frames(1.2)
		ending.key('Digit2')
		await ending.frames(0.2)
		expect(over).toBe(true)
		const seeking = staged()
		void seeking.cut.play(def({})).catch(() => {})
		seeking.cut.seek(2)
		await seeking.frames(0.1)
		expect(seeking.menus).toHaveLength(0)
		// a choice that sends the clock back before it, over and over
		const looping = staged()
		const warn = vi.spyOn(looping.cut.log, 'warn')
		void looping.cut
			.play(
				readCinematic({
					id: 'again',
					markers: [{ at: 0.5, name: 'ask' }],
					lanes: [{ id: 'dialog', kind: 'dialog', items: [{ at: 1, options: [{ id: 'again', label: 'Again' }], then: { again: 'marker:ask' } }] }],
					length: 2
				})
			)
			.catch(() => {})
		for (let i = 0; i < 25; i++) {
			await looping.frames(0.6)
			looping.key('Digit1')
		}
		expect(warn.mock.calls.some(([, message]) => String(message).includes('gone back to 20 times'))).toBe(true)
	})
})

describe('the rules hearing a choice', () => {
	const branched: string[] = []
	const giant = defineSequence({
		id: 'test.giant',
		steps: [waitFor(cinematicChoiceEvent, (_world, event) => event.cinematic === 'campaign.giant'), () => void branched.push('went on')]
	})
	const game: Rules = { ...fixtureGame(), id: 'test-cinematic-choice', sequences: [giant] }

	it('hears the pick as an event, and a sequence waiting on it goes on', async () => {
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: game,
			seed: 1,
			players: [{ id: PLAYER, name: 'P', team: 1, color: [0, 0, 1] }]
		})
		const heard: unknown[] = []
		world.events.on(cinematicChoiceEvent, (event) => heard.push(event))
		world.sequences.start(giant)
		world.issue({ type: 'cinematicChoice', player: PLAYER, cinematic: 'campaign.giant', question: 'answer', choice: 'fight' } as never)
		world.step()
		world.step()
		expect(heard).toEqual([{ player: PLAYER, cinematic: 'campaign.giant', question: 'answer', choice: 'fight', timedOut: false }])
		expect(branched).toHaveLength(1)
	})
})
