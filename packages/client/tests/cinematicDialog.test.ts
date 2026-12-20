/**
 * Dialog rebuilt (cinematic plan C1), the queue and the lines: a cinematic's lines and the rules' share one queue,
 * the cinematic's first; a line's seconds count from when it shows; a typewriter types on the cut's clock and Enter
 * shows the rest before it moves on; a line that waits stands the cut's clock still once its time is up, until it is
 * moved on; the dialog lane reads its fields, queues overlapping lines and holds a def's end on a line that waits
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { type CameraPose, Cut, DialogQueue, type LineInfo, lineTime, readCinematic } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'
import { dialogLane } from '#client/client/cinematics/lanes/dialog'

const pose: CameraPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }

/** A queue whose head is kept in a list as it shows, the speakers' looks given */
function queue(look?: { typewriter?: number; history?: number }) {
	const showing: LineInfo[] = []
	const dialog = new DialogQueue(
		{
			show: (line) => {
				showing.push(line)
				return () => showing.splice(showing.indexOf(line), 1)
			}
		},
		{ speakers: () => ({ hero: { name: 'Aldric', color: '#fc0' } }), look: () => look }
	)
	return { dialog, head: () => showing[0]?.text, showing }
}

/** A cut on a stage with a dialog queue, moved by frames of a 60th of a second */
function staged(look?: { typewriter?: number }) {
	const { dialog, head } = queue(look)
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: () => {}, shake: () => {} },
		where: () => undefined,
		playClip: () => false,
		dialog,
		words: (text: string | { key: string }) => (typeof text === 'string' ? text : `<${text.key}>`)
	} as Stage
	const cut = new Cut(stage)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, run, dialog, head }
}

describe('the dialog queue', () => {
	it("shows one line at a time, a cinematic's first, the rules' after, and one of the rules' put back to show again", () => {
		const { dialog, head } = queue()
		const shown: number[] = []
		const rules = dialog.say({ speaker: 'commander', text: 'rules one' }, { from: 'rules', id: 4, onShow: (line) => shown.push(line.id) })
		expect(head()).toBe('rules one')
		const a = dialog.say({ speaker: 'hero', text: 'cut a' })
		const b = dialog.say({ speaker: 'hero', text: 'cut b' })
		// the cinematic's line comes first; the rules' is put back behind both
		expect(head()).toBe('cut a')
		expect(dialog.queue().map((line) => line.text)).toEqual(['cut b', 'rules one'])
		expect(a.id).toBeLessThan(0)
		expect(dialog.head()).toMatchObject({ speaker: 'Aldric', speakerId: 'hero', color: '#fc0', from: 'cut' })
		a.remove()
		expect(head()).toBe('cut b')
		b.remove()
		expect(head()).toBe('rules one')
		// shown twice: once before the cut's lines, once after
		expect(shown).toEqual([4, 4])
		// the rules hear one line at a time: a new one takes the place of theirs not over
		dialog.say({ speaker: 'commander', text: 'rules two' }, { from: 'rules', id: 5 })
		expect(head()).toBe('rules two')
		expect(rules.showing).toBe(false)
		expect(dialog.queue()).toEqual([])
		expect(dialog.history().map((line) => line.text)).toEqual(['rules one', 'cut a', 'cut b', 'rules two'])
	})

	it('keeps as many lines as the look says, and moves on from every one at once', () => {
		const { dialog, head } = queue({ history: 2 })
		const moved: string[] = []
		for (const text of ['one', 'two', 'three'])
			dialog.say({ speaker: 'hero', text }, { onNext: () => (moved.push(text), dialog.remove(dialog.head()!.id)) })
		dialog.skipAll()
		expect(moved).toEqual(['one', 'two', 'three'])
		expect(head()).toBeUndefined()
		expect(dialog.history().map((line) => line.text)).toEqual(['two', 'three'])
	})

	it('types a line at its pace, on its clock: Enter shows the rest, then moves on; a line that may not be skipped stays', () => {
		const { dialog } = queue({ typewriter: 10 })
		let now = 0
		let moved = 0
		dialog.say({ speaker: 'hero', text: 'Twenty characters!!!' }, { clock: () => now, onNext: () => moved++ })
		expect(dialog.typed()).toBe(0)
		now = 1
		expect(dialog.typed()).toBe(10)
		expect(dialog.typedAll).toBe(false)
		// the first Enter shows the rest; the second moves on
		expect(dialog.next()).toBe(true)
		expect(dialog.typed()).toBe(20)
		expect(moved).toBe(0)
		dialog.next()
		expect(moved).toBe(1)
		const { dialog: other } = queue()
		other.say({ speaker: 'hero', text: 'Stay.', skippable: false }, { onNext: () => moved++ })
		expect(other.next()).toBe(false)
		expect(moved).toBe(1)
		// its own pace over the look's; seeked into, typed that far
		other.say({ speaker: 'hero', text: 'abcdefghij', pace: 4 }, { from: 'rules', id: 1, into: 2, clock: () => now })
		expect(lineTime('abcdefghij', 4)).toBeCloseTo(3.5)
	})
})

describe("the cut's lines", () => {
	it('count their seconds from when they show: a line said while another shows waits its turn', async () => {
		const { cut, run, head } = staged()
		let first = false
		let second = false
		void cut.say('hero', 'first', 1).then(() => (first = true))
		void cut.say('hero', 'second', { seconds: 1 }).then(() => (second = true))
		expect(head()).toBe('first')
		await run(1.05)
		expect(first).toBe(true)
		expect(head()).toBe('second')
		await run(0.9)
		expect(second).toBe(false)
		await run(0.2)
		expect(second).toBe(true)
		expect(head()).toBeUndefined()
	})

	it("says a message of the game's in its words, and its hook as it shows", async () => {
		const { cut, head } = staged()
		const heard: string[] = []
		cut.on('line', (_cut, event) => void heard.push(`${event.speaker}: ${event.text}`))
		void cut.say('hero', 'a', 1)
		void cut.say('hero', { key: 'gateOpen' }, 1)
		expect(head()).toBe('a')
		expect(heard).toEqual(['hero: a'])
		cut.nextLine()
		await Promise.resolve()
		expect(head()).toBe('<gateOpen>')
		expect(heard).toEqual(['hero: a', 'hero: <gateOpen>'])
	})

	it("a line that waits and holds stands the cut's clock still once its time is up, until it is moved on", async () => {
		const { cut, run, head } = staged()
		let said = false
		void cut.say('hero', 'Look.', { waits: true, holds: true, seconds: 1 }).then(() => (said = true))
		await run(0.5)
		expect(cut.clock.held).toBe(false)
		await run(1)
		expect(cut.clock.held).toBe(true)
		const stood = cut.time
		await run(1)
		expect(cut.time).toBe(stood)
		expect(head()).toBe('Look.')
		cut.nextLine()
		await new Promise((resolve) => setTimeout(resolve))
		expect(said).toBe(true)
		expect(cut.clock.held).toBe(false)
		await run(0.5)
		expect(cut.time).toBeGreaterThan(stood)
		// a script's line that waits but does not hold: the clock goes on, the line stays
		void cut.say('hero', 'Wait.', Infinity)
		const before = cut.time
		await run(1)
		expect(cut.time).toBeGreaterThan(before)
		expect(head()).toBe('Wait.')
	})

	it('a skip takes every line away, said and queued, and lets the clock go', async () => {
		const { cut, run, dialog } = staged()
		void cut.say('hero', 'one', { waits: true, holds: true, seconds: 0.1 }).catch(() => {})
		void cut.say('hero', 'two').catch(() => {})
		cut.dialog.show({ speaker: 'hero', text: 'shown by code' })
		await run(0.2)
		expect(cut.clock.held).toBe(true)
		cut.skip()
		await Promise.resolve()
		expect(dialog.head()).toBeNull()
		expect(dialog.queue()).toEqual([])
		expect(cut.clock.held).toBe(false)
	})
})

describe('the dialog lane', () => {
	const def = readCinematic({
		id: 'talk',
		length: 4,
		lanes: [
			{
				id: 'dialog',
				kind: 'dialog',
				items: [
					{ at: 0, for: 1, speaker: 'hero', text: 'one', side: 'right', pace: 40, emotion: 'angry' },
					{ at: 0.5, for: 1, speaker: 'hero', text: 'overlaps' },
					{ at: 2, for: 1, speaker: 'giant', text: 'Pay me.', waits: true }
				]
			}
		]
	})

	it('reads its fields, and says what is wrong with one', () => {
		const line = def.lanes[0].items[0]
		expect(line).toMatchObject({ side: 'right', pace: 40, emotion: 'angry' })
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0, speaker: 'a', text: 'b', side: 'up' }] }] })).toThrow(
			/side is one of left, right, center/
		)
	})

	it('says a line of a message in the game’s words for it, its own where the game has none', async () => {
		const { dialog, head, showing } = queue()
		const french: Record<string, string> = { 'talk.1': 'Payez-moi.' }
		const stage = {
			...nullCinematicStage(),
			camera: { pose: () => pose, setPose: () => {}, shake: () => {} },
			where: () => undefined,
			playClip: () => false,
			dialog,
			// as the game's: a key the messages have no words for is said as it is
			words: (text: string | { key: string }) => (typeof text === 'string' ? (french[text] ?? text) : text.key)
		} as Stage
		const keyed = readCinematic({
			id: 'talk',
			lanes: [
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 0, for: 1, speaker: 'giant', text: 'Pay me.', key: 'talk.1' },
						{ at: 1, for: 1, speaker: 'giant', text: 'Or fight.', key: 'talk.2' }
					]
				}
			]
		})
		expect(keyed.lanes[0].items[0]).toMatchObject({ key: 'talk.1' })
		const cut = new Cut(stage)
		void cut.play(keyed).catch(() => {})
		expect(head()).toBe('Payez-moi.')
		expect(showing[0]).not.toHaveProperty('key')
		for (let t = 0; t < 1.1; t += 1 / 60) cut.frame(1 / 60)
		await Promise.resolve()
		expect(head()).toBe('Or fight.')
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0, speaker: 'a', text: 'b', key: 3 }] }] })).toThrow(
			/key is text/
		)
	})

	it('queues a line that starts while another shows, and holds the clock on a line that waits until Enter', async () => {
		const { cut, run, head, dialog } = staged()
		let over = false
		void cut.play(def).then(() => (over = true))
		expect(head()).toBe('one')
		expect(dialog.head()).toMatchObject({ side: 'right', pace: 40, emotion: 'angry' })
		await run(0.6)
		// the second waits for the first
		expect(head()).toBe('one')
		expect(dialog.queue().map((line) => line.text)).toEqual(['overlaps'])
		await run(0.5)
		expect(head()).toBe('overlaps')
		await run(1)
		expect(head()).toBe('Pay me.')
		// its time is up at 3: the clock stands on it
		await run(1.2)
		expect(cut.clock.held).toBe(true)
		expect(cut.time).toBeCloseTo(3, 1)
		await run(2)
		expect(over).toBe(false)
		expect(head()).toBe('Pay me.')
		cut.nextLine()
		await run(0.1)
		expect(head()).toBeUndefined()
		expect(cut.clock.held).toBe(false)
		await run(1.1)
		expect(over).toBe(true)
	})

	it('never holds for a line moved on before its time is up, and holds the end of a def that ends on one', async () => {
		const { cut, run, head } = staged()
		const short = readCinematic({
			id: 's',
			length: 1,
			lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0, for: 1, speaker: 'a', text: 'last', waits: true }] }]
		})
		let over = false
		void cut.play(short).then(() => (over = true))
		await run(1.2)
		// the def's end and the line's are one: it is not over until the line is moved on
		expect(over).toBe(false)
		expect(cut.clock.held).toBe(true)
		cut.nextLine()
		await run(0.1)
		expect(over).toBe(true)

		// one that starts after the def began: its end and the def's come in the other order within the frame
		const { cut: later, run: step } = staged()
		const late = readCinematic({
			id: 'l',
			length: 1.5,
			lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0.5, for: 1, speaker: 'a', text: 'late', waits: true }] }]
		})
		let ended = false
		void later.play(late).then(() => (ended = true))
		await step(2)
		expect(ended).toBe(false)
		expect(later.clock.held).toBe(true)
		later.nextLine()
		await step(0.1)
		expect(ended).toBe(true)

		const { cut: other, run: go } = staged()
		let done = false
		void other.play(short).then(() => (done = true))
		await go(0.3)
		other.nextLine()
		await go(1)
		expect(other.clock.held).toBe(false)
		expect(done).toBe(true)
		expect(head()).toBeUndefined()
	})

	it('a seek into a line shows it with what is left, and lets go of a hold', async () => {
		const { cut, run, head } = staged()
		void cut.play(def).catch(() => {})
		await run(3.2)
		expect(cut.clock.held).toBe(true)
		cut.seek(0.2)
		await Promise.resolve()
		expect(cut.clock.held).toBe(false)
		expect(head()).toBe('one')
		await run(1)
		expect(head()).toBe('overlaps')
	})
})

describe('the pace of a line, as the player set it (RV91)', () => {
	it('is the line’s or the look’s, times the player’s speed, and all at once for a speed with no end', () => {
		let speed = 1
		const dialog = new DialogQueue({ show: () => () => {} }, { look: () => ({ typewriter: 30 }), speed: () => speed })
		const line = (pace?: number) => ({ id: 1, text: 'hold the gate', pace }) as LineInfo
		expect(dialog.paceOf(line())).toBe(30)
		expect(dialog.paceOf(line(10))).toBe(10)
		speed = 2
		expect(dialog.paceOf(line())).toBe(60)
		speed = 0.5
		expect(dialog.paceOf(line(10))).toBe(5)
		speed = Infinity
		expect(dialog.paceOf(line())).toBe(0)
	})
})

describe('a line as long as its voice (campaign plan CI2)', () => {
	const line = { at: 0, speaker: 'hero', text: 'We ride at dawn.', voice: 'aldricDawn' }
	it('lasts as long as its recording where the stage knows it, else as long as it takes to read, its own time over both', () => {
		const knows = { soundSeconds: (name: string) => (name === 'aldricDawn' ? 4.25 : undefined) } as unknown as Cut
		expect(dialogLane.length?.(line, knows)).toBe(4.25)
		// not loaded, or no voice at all: read
		expect(dialogLane.length?.(line, { soundSeconds: () => undefined } as unknown as Cut)).toBeCloseTo(lineTime(line.text))
		expect(dialogLane.length?.({ ...line, voice: undefined }, knows)).toBeCloseTo(lineTime(line.text))
		expect(dialogLane.length?.(line)).toBeCloseTo(lineTime(line.text))
		expect(dialogLane.length?.({ ...line, for: 2 }, knows)).toBe(2)
		// the timeline draws its voice under it
		expect(dialogLane.editor?.media?.(line)).toEqual({ kind: 'sound', name: 'aldricDawn' })
	})
})
