/**
 * The cinematic as data (cinematic plan A1): lanes of keys and clips, markers, params and refs in one file each, read
 * and written stably, a `tracks.json` track brought in as one, played by the cut, and listed on the view in each of
 * its forms
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import {
	BUILT_IN_LANE_KINDS,
	type CameraPose,
	type Cinematic,
	type CinematicDef,
	type CinematicEntry,
	cinematicCode,
	cinematicLength,
	cinematicsFrom,
	Cut,
	type GameView,
	isCinematicDef,
	readCinematic,
	readTracks,
	trackToCinematic,
	writeCinematic
} from '@v12-engine/client'
import { Logger } from '@v12-engine/engine'
import { cinematicDefOf, cinematicScriptOf } from '#client/client/cinematics/def'
import type { Stage } from '#client/client/cinematic'

/** A tracks.json as the tower defense starter had one, before cinematics were files of their own */
const tdTracks = {
	'td.overlook': {
		length: 6,
		camera: [
			{ at: 0, view: { x: 16, z: 32, distance: 30, yaw: 0.3, pitch: 0.9 } },
			{ at: 6, view: { x: 48, z: 32, distance: 22, yaw: -0.3, pitch: 0.75 } }
		],
		lines: [{ at: 1, speaker: 'td.commander', text: 'Hold the road. Nothing gets through the gate.' }],
		clips: []
	}
}

const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/** A cinematic with a lane of every kind the client plays itself, and everything else a def can say */
const everyLane = (): CinematicDef => ({
	id: 'td.intro',
	name: 'The intro',
	length: 12,
	lanes: [
		{
			id: 'camera',
			kind: 'camera',
			items: [
				{ at: 0, value: pose(0) },
				{ at: 4, value: { view: 'gate' }, ease: 'inOutQuad' }
			]
		},
		{ id: 'screen', kind: 'screen', items: [{ at: 0, for: 12, letterbox: 2.39 }] },
		{ id: 'picture', kind: 'picture', items: [{ at: 0, value: { saturation: 0.6 } }] },
		{ id: 'time', kind: 'time', items: [{ at: 6, for: 1.2, rate: 0.3 }] },
		{ id: 'env', kind: 'env', items: [{ at: 0, value: { hour: 21 } }] },
		{ id: 'dialog', kind: 'dialog', name: 'The commander', items: [{ at: 1, for: 3, speaker: 'td.commander', text: 'Hold the road.' }] },
		{ id: 'ui', kind: 'ui', items: [{ at: 2, for: 2, ui: 'hint' }] },
		{ id: 'video', kind: 'video', items: [{ at: 0, for: 4, video: 'intro.mp4', fit: 'cover', to: { opacity: 0 } }] },
		{ id: 'audio', kind: 'audio', items: [{ at: 0, music: 'battle', crossfade: 2 }] },
		{ id: 'control', kind: 'control', items: [{ at: 8, wait: 'cue', cue: 'gateOpen' }] },
		{ id: 'units', kind: 'units', muted: true, items: [{ at: 3, unit: 'hero', clip: 'cheer' }] },
		{
			id: 'props',
			kind: 'props',
			items: [
				{ at: 0, prop: 'cart', model: 'cart.glb', where: { x: 2, z: 3 } },
				{ at: 1, for: 2, prop: 'cart', path: 'road', along: [0, 0.5], ease: 'inOutQuad' }
			]
		},
		{ id: 'fx', kind: 'fx', items: [{ at: 4, fx: 'flare', where: 'gate', when: { param: 'hard' } }] },
		{ id: 'hooks', kind: 'hooks', items: [{ at: 5, hook: 'flare' }] }
	],
	markers: [{ at: 4, name: 'gate', color: '#e0bd6f' }],
	params: { road: { kind: 'points', required: true }, hero: { kind: 'unit', label: 'The hero' }, hard: { kind: 'toggle', default: false } },
	refs: { hero: { param: 'hero' }, gate: { region: 'gate' } },
	play: { hold: true, back: true }
})

describe('a cinematic as data', () => {
	it('has a lane of every built-in kind, and reads back the same from what it writes', () => {
		const def = everyLane()
		expect(def.lanes.map((lane) => lane.kind)).toEqual([...BUILT_IN_LANE_KINDS])
		const text = writeCinematic(def)
		const read = readCinematic(JSON.parse(text))
		expect(read).toEqual(def)
		// stable: the same def, the same text; the fields in one order, whatever order they came in
		expect(writeCinematic(read)).toBe(text)
		const shuffled = JSON.parse(text) as Record<string, unknown>
		expect(writeCinematic(readCinematic({ markers: shuffled.markers, lanes: shuffled.lanes, id: shuffled.id, ...shuffled }))).toBe(text)
		expect(text.startsWith('{\n\t"id": "td.intro",')).toBe(true)
		expect(text.endsWith('}\n')).toBe(true)
	})

	it('puts items and markers in order of time, fills what is left out, and finds the length from the last item', () => {
		const read = readCinematic({
			id: 'late',
			lanes: [
				{
					id: 'hooks',
					kind: 'hooks',
					items: [
						{ at: 3, for: 2, hook: 'h', text: 'b' },
						{ at: 1, hook: 'h', text: 'a' },
						{ at: 3, hook: 'h', text: 'c' }
					]
				}
			],
			markers: [
				{ at: 9, name: 'end' },
				{ at: 2, name: 'start' }
			]
		})
		expect('v' in read).toBe(false)
		expect(read.lanes[0].items.map((item) => (item as unknown as { text: string }).text)).toEqual(['a', 'b', 'c'])
		expect(read.markers.map((marker) => marker.name)).toEqual(['start', 'end'])
		expect(cinematicLength(read)).toBe(9)
		expect(cinematicLength({ ...read, markers: [] })).toBe(5)
		expect(cinematicLength({ ...read, length: 20 })).toBe(20)
		expect(cinematicLength(readCinematic({ id: 'empty' }))).toBe(0)
	})

	it('says what is wrong, with its path', () => {
		const lane = (items: unknown) => ({ id: 'x', lanes: [{ id: 'cam', kind: 'camera', items }] })
		expect(() => readCinematic(lane([{ at: 'soon', value: 1 }]))).toThrow('x.lanes[0].items[0].at is a number')
		expect(() => readCinematic(lane([{ at: -1, value: 1 }]))).toThrow('x.lanes[0].items[0].at is a number of seconds, not below 0')
		expect(() => readCinematic(lane([{ at: 1, for: 'long' }]))).toThrow('x.lanes[0].items[0].for is a number')
		expect(() => readCinematic(lane([{ at: 1, ease: 3 }]))).toThrow('x.lanes[0].items[0].ease is text')
		expect(() => readCinematic(lane([{ at: 1, when: 'hard' }]))).toThrow('x.lanes[0].items[0].when is a condition')
		expect(() => readCinematic(lane(['at 1']))).toThrow('x.lanes[0].items[0] is a key or a clip')
		expect(() => readCinematic(lane('none'))).toThrow('x.lanes[0].items is a list')
		expect(() =>
			readCinematic({
				id: 'x',
				lanes: [
					{ id: 'a', kind: 'camera' },
					{ id: 'a', kind: 'dialog' }
				]
			})
		).toThrow('two lanes are called "a"')
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'a', kind: 'camera', colour: 'red' }] })).toThrow(
			'x.lanes[0].colour: a lane has no such field'
		)
		expect(() => readCinematic({ id: 'x', length: 'long' })).toThrow('x.length is a number')
		expect(() => readCinematic({ id: 'x', markers: [{ at: 1 }] })).toThrow('x.markers[0].name is text')
		expect(() => readCinematic({ id: 'x', params: { road: { kind: 'line' } } })).toThrow('x.params.road.kind is one of')
		expect(() => readCinematic({ id: 'x', refs: { hero: 'hero' } })).toThrow('x.refs.hero is a ref')
		expect(() => readCinematic({ id: 'x', speed: 2 })).toThrow('x.speed: a cinematic has no such field')
		expect(() => readCinematic({ lanes: [] })).toThrow('the cinematic.id is a name')
		expect(() => readCinematic({ id: 'no spaces' })).toThrow('.id is a name')
		expect(() => readCinematic([])).toThrow('is a cinematic')
		// no versions: a file is of the format there is, and a field it does not have is said
		expect(() => readCinematic({ id: 'x', v: 1 })).toThrow('x.v: a cinematic has no such field')
	})

	it("keeps a lane of a kind of a game's own, and says so once", () => {
		const log = new Logger({ level: 'warn' })
		const warn = vi.spyOn(log, 'warn')
		const own = { id: 'cheer', lanes: [{ id: 'cheers', kind: 'melee.cheer', items: [{ at: 1, who: 'everyone' }] }] }
		const read = readCinematic(own, { log })
		expect(read.lanes[0]).toEqual({ id: 'cheers', kind: 'melee.cheer', items: [{ at: 1, who: 'everyone' }] })
		expect(warn).toHaveBeenCalledTimes(1)
		expect(warn.mock.calls[0][1]).toContain('"melee.cheer"')
		// the same kind again, in another file: not said again
		readCinematic({ ...own, id: 'cheer2' }, { log })
		expect(warn).toHaveBeenCalledTimes(1)
		// a kind the game registers is not unknown
		readCinematic({ id: 'x', lanes: [{ id: 'l', kind: 'melee.taunt', items: [] }] }, { log, lanes: ['melee.taunt'] })
		expect(warn).toHaveBeenCalledTimes(1)
	})

	it('reads a folder of files, each named for its cinematic', () => {
		const files = {
			'./cinematics/td.intro.json': { default: { lanes: [] } },
			'./cinematics/boss.json': { default: { id: 'td.boss', lanes: [] } },
			'./cinematics/plain.json': { id: 'plain', lanes: [] }
		}
		const read = cinematicsFrom(files)
		expect(Object.keys(read).sort()).toEqual(['plain', 'td.boss', 'td.intro'])
		expect(() => cinematicsFrom({ 'a.json': { default: { id: 'same' } }, 'b.json': { default: { id: 'same' } } })).toThrow(
			'two files are the cinematic "same"'
		)
		expect(() => cinematicsFrom({ 'a.json': () => Promise.resolve({}) })).toThrow('glob with { eager: true }')
	})

	it('brings a tracks.json track in as a cinematic of a camera, a dialog and a units lane', () => {
		const tracks = readTracks(tdTracks)
		const def = trackToCinematic('td.overlook', tracks['td.overlook'])
		expect(def).toEqual({
			id: 'td.overlook',
			length: 6,
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 16, z: 32, distance: 30, yaw: 0.3, pitch: 0.9 } },
						{ at: 6, value: { x: 48, z: 32, distance: 22, yaw: -0.3, pitch: 0.75 } }
					]
				},
				{ id: 'dialog', kind: 'dialog', items: [{ at: 1, speaker: 'td.commander', text: 'Hold the road. Nothing gets through the gate.' }] }
			],
			markers: []
		})
		// what it writes reads back as it is, and a named view is a key of `{ view }`
		expect(readCinematic(JSON.parse(writeCinematic(def)))).toEqual(def)
		const named = trackToCinematic('t', {
			length: 2,
			camera: [{ at: 0, view: 'gate' }],
			lines: [{ at: 0, speaker: 's', text: 't', seconds: 1 }],
			clips: [{ at: 1, unit: 'hero', clip: 'cheer' }]
		})
		expect(named.lanes[0].items).toEqual([{ at: 0, value: { view: 'gate' } }])
		expect(named.lanes[1].items).toEqual([{ at: 0, for: 1, speaker: 's', text: 't' }])
		expect(named.lanes[2].items).toEqual([{ at: 1, unit: 'hero', clip: 'cheer' }])
	})

	it('plays on the cut: the camera between its keys along their curves, the lines for as long as they say, the clips on their units; muted lanes and unknown kinds passed over', async () => {
		let at = pose(0)
		const said: string[] = []
		const clips: [number, string][] = []
		const def = readCinematic({
			id: 'x',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: pose(0) },
						{ at: 2, value: { view: 'gate' }, ease: 'inQuad' },
						{ at: 4, value: pose(40) }
					]
				},
				{ id: 'dialog', kind: 'dialog', items: [{ at: 1, for: 1, speaker: 'td.commander', text: 'Here they come.' }] },
				{ id: 'units', kind: 'units', items: [{ at: 3, unit: 'hero', clip: 'attack' }] },
				{ id: 'quiet', kind: 'units', muted: true, items: [{ at: 0, unit: 'hero', clip: 'cheer' }] },
				{ id: 'own', kind: 'melee.cheer', items: [{ at: 0, who: 'all' }] }
			]
		})
		const cut = new Cut({
			...nullCinematicStage(),
			camera: { pose: () => at, setPose: (next: CameraPose) => (at = next), shake: () => {} },
			view: (name: string) => (name === 'gate' ? pose(10) : undefined),
			cinematic: (id: string) => (id === 'x' ? def : undefined),
			named: (name: string) => (name === 'hero' ? 7 : undefined),
			where: () => undefined,
			playClip: (id: number, clip: string) => (clips.push([id, clip]), true),
			say: (speaker: string, text: string) => (said.push(`${speaker}: ${text}`), () => said.push('gone'))
		} as Stage)
		let over = false
		void cut.play('x').then(() => (over = true))
		const run = async (seconds: number) => {
			for (let t = 0; t < seconds; t += 1 / 60) cut.frame(1 / 60)
			await Promise.resolve()
		}
		await run(1.05)
		// the second key eases in (inQuad): at half way the camera is a quarter of the way to the gate
		expect(at.x).toBeCloseTo(2.5, 0)
		expect(said).toEqual(['td.commander: Here they come.'])
		await run(1)
		expect(said).toEqual(['td.commander: Here they come.', 'gone'])
		await run(1)
		expect(clips).toEqual([[7, 'attack']])
		await run(1.1)
		expect(over).toBe(true)
		expect(at.x).toBe(40)
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		await cut.play('no-such')
		expect(warn).toHaveBeenCalled()
	})

	it('is listed on the view as data, as a script, or as both with how it is played', () => {
		const def = everyLane()
		const script: Cinematic = async () => {}
		// each form typechecks
		const view: Pick<GameView, 'cinematics'> = {
			cinematics: {
				defs: {
					'td.data': def,
					'td.script': script,
					'td.scriptHow': { play: script, back: true },
					'td.dataHow': { def, hold: false },
					'td.both': { def, play: script, back: true },
					'td.manual': { def, play: script, manual: true }
				}
			}
		}
		const entries = view.cinematics!.defs!
		expect(isCinematicDef(def)).toBe(true)
		expect(isCinematicDef(script)).toBe(false)
		expect(cinematicDefOf(entries['td.data'])).toBe(def)
		expect(cinematicDefOf(entries['td.script'])).toBeUndefined()
		expect(cinematicDefOf(entries['td.both'])).toBe(def)
		// as data, played the way the data says; the entry's say over it
		expect(cinematicScriptOf(def)!.options).toEqual({ hold: true, back: true })
		expect(cinematicScriptOf(entries['td.dataHow'])!.options).toEqual({ hold: false, back: true })
		expect(cinematicScriptOf(entries['td.scriptHow'])!).toEqual({ script, options: { back: true } })
		expect(cinematicScriptOf(script)).toEqual({ script, options: {} })
		// a manual script is played as it is: it plays the data itself
		expect(cinematicScriptOf(entries['td.manual'])!.script).toBe(script)
		expect(cinematicScriptOf({ back: true } as CinematicEntry)).toBeUndefined()
	})

	it('plays the data under the script when it has both, and is over when both are', async () => {
		const said: string[] = []
		const stage = {
			...nullCinematicStage(),
			camera: { pose: () => pose(0), setPose: () => {}, shake: () => {} },
			where: () => undefined,
			playClip: () => true,
			say: (speaker: string, text: string) => (said.push(`${speaker}: ${text}`), () => {})
		} as Stage
		const def = readCinematic({ id: 'x', lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0.5, for: 1, speaker: 'a', text: 'from data' }] }] })
		const play: Cinematic = async (cut) => {
			await cut.wait(0.2)
			await cut.say('b', 'from code', 0.5)
		}
		const { script } = cinematicScriptOf({ def, play })!
		const cut = new Cut(stage)
		let over = false
		void script(cut).then(() => (over = true))
		for (let t = 0; t < 1; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		expect(said).toEqual(['b: from code', 'a: from data'])
		expect(over).toBe(false)
		for (let t = 0; t < 0.6; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		expect(over).toBe(true)
	})
})

describe('a cinematic as code', () => {
	/** The code as a game pastes it among its `cinematics.defs`, evaluated */
	const pasted = (code: string) => new Function(`return { ${code} }`)() as Record<string, CinematicEntry>
	/** A cut with no screen, which notes the lines said */
	const cutOf = (said: string[]) =>
		new Cut({ ...nullCinematicStage(), say: (speaker: string, text: string) => (said.push(`${speaker}: ${text}`), () => {}) } as Stage)
	const talk = (): CinematicDef => ({
		id: 'td.talk',
		lanes: [{ id: 'dialog', kind: 'dialog', items: [{ at: 0.5, for: 1, speaker: 'td.king', text: "It's\nyours" }] }],
		markers: [{ at: 1, name: 'gate' }]
	})

	it('is the script it plays as, in the words a game would write, and compiles as an entry of the view', () => {
		// (the same code, typed: this file is typechecked, so what is copied is a CinematicEntry as it stands)
		const typed: Record<string, CinematicEntry> = {
			'td.talk': async (cut) => {
				await cut.play({
					id: 'td.talk',
					lanes: [
						{
							id: 'dialog',
							kind: 'dialog',
							items: [
								{
									at: 0.5,
									for: 1,
									speaker: 'td.king',
									text: "It's\nyours"
								}
							]
						}
					],
					markers: [
						{
							name: 'gate',
							at: 1
						}
					]
				})
			}
		}
		expect(typeof typed['td.talk']).toBe('function')
		expect(cinematicCode(talk())).toBe(
			[
				"'td.talk': async (cut) => {",
				'\tawait cut.play({',
				"\t\tid: 'td.talk',",
				'\t\tlanes: [',
				'\t\t\t{',
				"\t\t\t\tid: 'dialog',",
				"\t\t\t\tkind: 'dialog',",
				'\t\t\t\titems: [',
				'\t\t\t\t\t{',
				'\t\t\t\t\t\tat: 0.5,',
				'\t\t\t\t\t\tfor: 1,',
				"\t\t\t\t\t\tspeaker: 'td.king',",
				"\t\t\t\t\t\ttext: 'It\\'s\\nyours'",
				'\t\t\t\t\t}',
				'\t\t\t\t]',
				'\t\t\t}',
				'\t\t],',
				'\t\tmarkers: [',
				'\t\t\t{',
				"\t\t\t\tname: 'gate',",
				'\t\t\t\tat: 1',
				'\t\t\t}',
				'\t\t]',
				'\t})',
				'}'
			].join('\n')
		)
	})

	it('hands the cut the def it was made of: every lane kind, the params and refs, the loop', async () => {
		const def = everyLane()
		const entry = pasted(cinematicCode(def))['td.intro']
		const found = cinematicScriptOf(entry)!
		const played: unknown[] = []
		await found.script({ play: async (given: unknown) => void played.push(given) } as unknown as Cut)
		const { play, ...data } = readCinematic(JSON.parse(writeCinematic(def)))
		expect(played).toEqual([data])
		// how it is played stands beside the script, as the def said it
		expect(found.options).toEqual(play ?? {})
		expect(readCinematic(played[0])).toEqual(data)
	})

	it('keeps how it is played beside the script, where the player reads it', () => {
		const entry = pasted(cinematicCode({ ...talk(), play: { back: true, letterbox: 2.39, hud: ['minimap'] } }))['td.talk']
		expect(typeof entry).toBe('object')
		expect(cinematicScriptOf(entry)!.options).toEqual({ back: true, letterbox: 2.39, hud: ['minimap'] })
		expect(cinematicCode({ ...talk(), play: {} })).toBe(cinematicCode(talk()))
	})

	it('plays on a real cut as the def itself plays', async () => {
		const run = async (entry: CinematicEntry) => {
			const said: string[] = []
			const cut = cutOf(said)
			const marks: unknown[] = []
			cut.on('marker:gate', () => void marks.push(cut.clock.time.toFixed(1)))
			let over = false
			void cinematicScriptOf(entry)!
				.script(cut)
				.then(() => (over = true))
			const lines: string[][] = []
			for (let frame = 0; frame < 120; frame++) {
				cut.frame(1 / 60)
				if (frame % 30 === 29) lines.push([...said])
				await Promise.resolve()
			}
			return { said, marks, over, lines, time: cut.clock.time }
		}
		const fromCode = await run(pasted(cinematicCode(talk()))['td.talk'])
		expect(fromCode).toEqual(await run(talk()))
		expect(fromCode.said).toEqual(["td.king: It's\nyours"])
		expect(fromCode.marks).toHaveLength(1)
		expect(fromCode.over).toBe(true)
	})

	it('writes any words as a string on one line', () => {
		for (const text of ['a\\b', "it's", 'two\r\nlines', 'u\u2028v\u2029w', '`${x}`']) {
			const def: CinematicDef = { id: 'x', lanes: [{ id: 'dialog', kind: 'dialog', items: [{ at: 0, speaker: 'k', text }] }], markers: [] }
			const code = cinematicCode(def)
			expect(code).not.toMatch(/\u2028|\u2029|\r/)
			const played: CinematicDef[] = []
			void cinematicScriptOf(pasted(code).x)!.script({ play: async (given: CinematicDef) => void played.push(given) } as unknown as Cut)
			expect(played[0].lanes[0].items[0]).toMatchObject({ text })
		}
	})
})
