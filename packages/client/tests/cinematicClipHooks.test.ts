/**
 * Every clip of every lane heard by code as it begins and ends (`lane:<kind>:start` / `:end`, `clip:start` / `:end`,
 * `item:<id>:...`), with why it ended and what its lane gives code to reach of it (`cut.running`); a clip that lasts
 * as long as what it plays (`whole`) over as that ends by itself
 */
import { fake } from '#client/api/testing'
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, type Clip, Cut, defineLane, LaneRegistry, readCinematic } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'

/** A lane of a test's: each clip a "thing", handed to code, that may end by itself (`ends` on it) */
const things: { name: string; end: () => void }[] = []
const thingLane = defineLane<Clip & { name: string }>({
	kind: 'test.thing',
	name: 'Thing',
	run(_cut, item) {
		let end: () => void = () => {}
		const ended = new Promise<void>((resolve) => (end = resolve))
		const thing = { name: item.name, end }
		things.push(thing)
		return { stop: () => {}, handle: thing, ended }
	}
})

function staged() {
	things.length = 0
	const stage = fake<Stage>({ ...nullCinematicStage(), lanes: new LaneRegistry([...BUILT_IN_LANES, thingLane]) })
	const cut = new Cut(stage)
	const heard: string[] = []
	for (const hook of ['clip:start', 'clip:end'])
		cut.on(hook, (_, event) => void heard.push(`${hook} ${(event.item as { name?: string }).name}${event.why ? ` ${event.why}` : ''}`))
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, heard, run }
}

const def = (items: Record<string, unknown>[], length?: number) =>
	readCinematic({ id: 'x', ...(length !== undefined && { length }), lanes: [{ id: 't', kind: 'test.thing', items }] }, { lanes: [thingLane] })

describe('the hooks of a clip', () => {
	it('hear it begin and end as its time is up, its handle reached while it plays', async () => {
		const { cut, heard, run } = staged()
		void cut.play(def([{ at: 0, for: 0.5, name: 'a', id: 'first' }], 2))
		await run(0.2)
		expect(cut.runningOf('first')?.handle).toBe(things[0])
		expect(cut.running({ lane: 'test.thing' })).toHaveLength(1)
		await run(0.5)
		expect(heard).toEqual(['clip:start a', 'clip:end a done'])
		expect(cut.running()).toEqual([])
	})

	it('say a seek, and start it again part way in', async () => {
		const { cut, heard, run } = staged()
		const into: number[] = []
		cut.on('lane:test.thing:start', (_, event) => void into.push(Math.round((event.into ?? 0) * 10) / 10))
		void cut.play(def([{ at: 0, for: 2, name: 'a' }], 3))
		await run(0.5)
		cut.seek(1)
		await run(0.1)
		expect(heard.slice(0, 3)).toEqual(['clip:start a', 'clip:end a seek', 'clip:start a'])
		expect(into).toEqual([0, 1])
	})

	it('end one that lasts as long as what it plays (`whole`) as that ends, not at its `for`', async () => {
		const { cut, heard, run } = staged()
		void cut.play(def([{ at: 0, for: 5, whole: true, name: 'a', id: 'film' }], 6))
		const ended: string[] = []
		cut.on('item:film:end', (_, event) => void ended.push(event.why ?? ''))
		await run(0.3)
		things[0].end()
		await run(0.1)
		expect(heard).toEqual(['clip:start a', 'clip:end a ended'])
		expect(ended).toEqual(['ended'])
	})

	it('end what is going as the cinematic is skipped, and hear a key with an id', async () => {
		const { cut, heard, run } = staged()
		const keys: number[] = []
		cut.on('item:look:key', (_, event) => void keys.push(event.item!.at))
		void cut
			.play(
				readCinematic(
					{
						id: 'x',
						length: 4,
						lanes: [
							{ id: 't', kind: 'test.thing', items: [{ at: 0, for: 3, name: 'a' }] },
							{ id: 'p', kind: 'picture', items: [{ at: 0.2, value: { bloom: 1 }, id: 'look' }] }
						]
					},
					{ lanes: [thingLane] }
				)
			)
			.catch(() => {})
		await run(0.5)
		cut.skip()
		await run(0.1)
		expect(heard).toEqual(['clip:start a', 'clip:end a stopped'])
		expect(keys).toEqual([0.2])
	})
})
