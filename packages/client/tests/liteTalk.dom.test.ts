/**
 * The lite twin of `talk.dom.test.ts`: what the player is told (`ClientTalk`, the client's, as the lite client makes it)
 * with the pings' marks of the renderer of our own (`lite/fx/pings.ts`' `FxPings`, plates of the effects' glow on the
 * test renderer) where the old file had Babylon's `PingMarks` on a scene of the null engine: an attack where they are
 * not looking, a ping heard (its mark, its spot on the minimap, its sound, its line of chat), a line of chat through the
 * game's say, a message in the game's words, an objective, and a line of the rules' through the dialog
 */
import { testClient } from '#client/api/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalSession, type ObjectiveState } from '@v12-engine/engine'
import type { GameClient } from '#client/client/GameClient'
import { GameState } from '#client/client/GameState'
import { FxPings } from '#client/lite/fx/pings'
import { ClientTalk } from '#client/client/game/talk'
import { PlayerPings } from '#client/client/game/playerPings'
import { presetPings } from '#client/client/game/pingDefs'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { ENEMY, PLAYER, run, testWorld } from './helpers'
import { system } from './liteFxFixture'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
})

async function setup(view: Partial<GameView> = {}, options: { onScreen?: boolean } = {}) {
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const foe = world.spawn('soldier', ENEMY, { x: 24, z: 22 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const sent: unknown[] = []
	session.send = (command) => sent.push(command)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	// the pings' marks as the lite client makes them: plates of the effects' glow (`FxPings`), on the test renderer
	const { fx } = system()
	const marks = new FxPings(fx.glow, fx.sheets, () => 0)
	const pingMarks = () => ({
		show: (...args: Parameters<FxPings['show']>) => marks.show(...args),
		screenRadius: () => 14,
		frame: (dt: number) => marks.frame(dt, [20, 30, 0]),
		dispose: () => marks.clear()
	})
	const canvas = document.createElement('canvas')
	// 100 by 100 pixels of screen; the projection says where a point is, off the screen unless asked otherwise
	Object.defineProperty(canvas, 'clientWidth', { value: 100 })
	Object.defineProperty(canvas, 'clientHeight', { value: 100 })
	const ui = createUi()
	const sounds: unknown[][] = []
	const rings: unknown[][] = []
	const looked: unknown[] = []
	const pings = new PlayerPings({ send: () => {}, allowed: () => presetPings().map((def) => def.id), warn: () => {}, now: () => 0 }, presetPings())
	const heard: unknown[] = []
	pings.onPing((ping) => heard.push(ping))
	const client = testClient<Pick<GameClient, 'project'>>({
		state,
		session,
		view: {
			units: { looks: {} },
			...view
		},
		ui,
		sounds: { play: (...args: unknown[]) => sounds.push(args), say: () => {} },
		renderer: {
			heightOf: () => 0,
			kit: { eases: { of: () => undefined }, fx: { play: () => {} }, ring: (...args: unknown[]) => rings.push(args) }
		},
		camera: { focus: { x: 0, z: 0 }, lookAt: (point: unknown) => looked.push(point) },
		pings,
		pins: { layer: document.createElement('div') },
		guard: {
			fail: (part: string, error: unknown) =>
				(() => {
					throw new Error(`${part}: ${error}`)
				})()
		},
		project: () => (options.onScreen ? { x: 50, y: 50 } : { x: -10, y: 50 })
	})
	const talk = new ClientTalk(client, { canvas, pingMarks })
	undo.push(() => {
		talk.dispose()
		ui.dispose()
		fx.dispose()
	})
	return { talk, ui, state, soldier, foe, sounds, rings, looked, sent, heard, session, marks }
}

const texts = (ui: ReturnType<typeof createUi>) => ui.log().map((line) => line.text)

describe('an attack on the player (talk.dom.test.ts, lite)', () => {
	it('tells them where they are not looking: a message, the sound, a ring on the minimap; once for a while near the same place', async () => {
		const { talk, ui, soldier, sounds } = await setup({ sounds: { alert: 'alarm' } as never })
		talk.events.damage!({ type: 'damage', id: soldier.id } as never)
		expect(texts(ui)).toEqual(['Your forces are under attack'])
		expect(sounds).toEqual([['alarm', undefined, 0.8, 0, 'interface']])
		expect(talk.mapPings).toHaveLength(1)
		expect(talk.mapPings[0]!.x).toBeCloseTo(20, 0)
		expect(talk.mapPings[0]!.color).toBe('#ff4b3a')
		// the same place again: quiet
		talk.events.damage!({ type: 'damage', id: soldier.id } as never)
		expect(texts(ui)).toHaveLength(1)
		expect(talk.mapPings).toHaveLength(1)
	})

	it('says nothing for what is in view, or is not the player’s', async () => {
		const seen = await setup({}, { onScreen: true })
		seen.talk.alert(seen.soldier.id)
		expect(texts(seen.ui)).toEqual([])
		const other = await setup()
		other.talk.alert(other.foe.id)
		other.talk.alert(99999)
		expect(texts(other.ui)).toEqual([])
		expect(other.talk.toLastAlert()).toBe(false)
	})

	it('has the game’s view word it, colour it, or call it off; an alert called off leaves nothing to go to', async () => {
		const own = await setup({ hud: { alertFor: (alert: { kind: string }) => ({ message: `The ${alert.kind} burns`, color: 'orange' }) } } as never)
		own.talk.alert(own.soldier.id)
		expect(texts(own.ui)).toEqual(['The forces burns'])
		expect(own.talk.mapPings[0]!.color).toBe('orange')
		const off = await setup({ hud: { alertFor: () => null } } as never)
		off.talk.alert(off.soldier.id)
		expect(texts(off.ui)).toEqual([])
		expect(off.talk.mapPings).toEqual([])
		expect(off.talk.toLastAlert()).toBe(false)
	})

	it('takes the view to the last of them', async () => {
		const { talk, soldier, looked } = await setup()
		talk.alert(soldier.id)
		expect(talk.toLastAlert()).toBe(true)
		expect(looked).toHaveLength(1)
		expect((looked[0] as { x: number }).x).toBeCloseTo(20, 0)
	})
})

describe('a ping heard (talk.dom.test.ts, lite)', () => {
	it('puts its mark over the map (FxPings) and its ring on the minimap, plays its sound and says its line, a click on which looks there', async () => {
		const { talk, ui, sounds, rings, heard, marks } = await setup({ sounds: { ping: 'blip' } as never })
		talk.events.ping!({ type: 'ping', player: ENEMY, kind: 'danger', x: 30, z: 31, to: 'allies' } as never)
		expect(rings).toHaveLength(2)
		expect(talk.mapPings).toMatchObject([{ x: 30, z: 31 }])
		expect(marks.count).toBe(1)
		expect(sounds).toEqual([['blip', undefined, 0.7, 0, 'interface']])
		expect(ui.chatLines()).toMatchObject([{ text: 'Careful!', to: 'allies', at: { x: 30, z: 31 } }])
		expect(heard).toHaveLength(1)
		// a mark that is old is gone after its seconds
		const frame = talk.frame(6, () => false)
		expect(frame.count).toBe(0)
		expect(marks.count).toBe(0)
	})

	it('keeps the minimap’s rings a while only, drawn or not, and takes the game’s own marks down with it (RV25)', async () => {
		const { talk } = await setup()
		talk.minimapPing(5, 5)
		// one from long ago, which no minimap drew and took off
		talk.mapPings.unshift({ x: 1, z: 1, color: 'red', at: performance.now() - 60_000 })
		talk.frame(0.1, () => false)
		expect(talk.mapPings).toMatchObject([{ x: 5, z: 5 }])
		// a mark the game draws itself, still going as the game is left
		let disposed = 0
		;(talk as unknown as { ownPings: { update(): boolean; dispose(): void }[] }).ownPings.push({ update: () => true, dispose: () => disposed++ })
		talk.dispose()
		expect(disposed).toBe(1)
		expect(talk.mapPings).toEqual([])
	})

	it('is nothing for a kind that has no def', async () => {
		const { talk, ui, heard, rings } = await setup()
		talk.events.ping!({ type: 'ping', player: ENEMY, kind: 'nonesuch', x: 30, z: 31, to: 'all' } as never)
		expect([ui.chatLines(), heard, rings, talk.mapPings]).toEqual([[], [], [], []])
	})
})

describe('chat, messages, objectives and lines (talk.dom.test.ts, lite)', () => {
	it('shows a line of chat in the speaker’s colour, with the game’s say over it: reworded, or none', async () => {
		const plain = await setup({ sounds: { chat: 'ding' } as never })
		plain.talk.events.chat!({ type: 'chat', player: ENEMY, text: 'hi', to: 'all' } as never)
		expect(plain.ui.chatLines()).toMatchObject([{ text: 'hi', to: 'all' }])
		expect(plain.sounds).toEqual([['ding', undefined, 0.5, 0, 'interface']])
		const reworded = await setup({
			hud: { chatFor: (said: { text: string; name: string }) => (said.text === 'spam' ? null : `${said.name}: ${said.text.toUpperCase()}`) }
		} as never)
		reworded.talk.events.chat!({ type: 'chat', player: ENEMY, text: 'hi', to: 'allies' } as never)
		reworded.talk.events.chat!({ type: 'chat', player: ENEMY, text: 'spam', to: 'allies' } as never)
		expect(reworded.ui.chatLines().map((line) => line.text)).toEqual([expect.stringMatching(/: HI$/)])
	})

	it('shows a line or a ping of one who watches by their name, in no player’s colour, marked for who watches (RV86)', async () => {
		const { talk, ui } = await setup()
		talk.events.chat!({ type: 'chat', player: 0, text: 'west wins this', to: 'observers', by: 'Ada' } as never)
		talk.events.ping!({ type: 'ping', player: 0, kind: 'danger', x: 30, z: 31, to: 'observers', by: 'Ada' } as never)
		expect(ui.chatLines()).toMatchObject([
			{ name: 'Ada', color: '#b9b4a6', text: 'west wins this', to: 'observers' },
			{ name: 'Ada', color: '#b9b4a6', to: 'observers' }
		])
	})

	it('puts a message in the words of the game, its own over the client’s', async () => {
		const { talk, ui } = await setup()
		talk.events.message!({ type: 'message', message: { key: 'queueFull' }, kind: 'error' } as never)
		expect(texts(ui)).toEqual(['The queue is full'])
		const own = await setup({
			hud: { messages: { queueFull: 'No room in the line' } }
		} as never)
		own.talk.events.message!({ type: 'message', message: { key: 'queueFull' }, kind: 'info' } as never)
		expect(texts(own.ui)).toEqual(['No room in the line'])
	})

	it('announces an objective given, done or failed, and not one that only moved on', async () => {
		const { talk, ui } = await setup({
			hud: { messages: { held: 'Hold the gate' } }
		} as never)
		const objective = (status: ObjectiveState['status']): ObjectiveState => ({ id: 'a', text: { key: 'held' } as never, required: true, status })
		const event = (status: ObjectiveState['status'], was?: ObjectiveState['status']) =>
			talk.events.objective!({ type: 'objective', objective: objective(status), was } as never)
		event('open')
		event('open', 'open')
		event('done', 'open')
		event('failed', 'open')
		expect(texts(ui)).toEqual(['New objective: Hold the gate', 'Objective done: Hold the gate', 'Objective failed: Hold the gate'])
		expect(ui.log().map((line) => line.kind)).toEqual(['info', 'info', 'error'])
	})

	it('says a line of the rules’ through the dialog: shown at once, and the player’s Enter tells the rules to skip it', async () => {
		const { talk, ui, sent } = await setup({
			hud: { messages: { hello: 'Greetings' } }
		} as never)
		talk.events.line!({ type: 'line', line: { id: 7, speaker: 'elder', text: { key: 'hello' }, seconds: Infinity } } as never)
		expect(ui.line()).toMatchObject({ id: 7, speaker: 'elder', text: 'Greetings', from: 'rules', waits: true })
		talk.dialog.next()
		expect(sent).toEqual([{ type: 'skipLine' }])
		talk.events.line!({ type: 'line', line: { id: 8, speaker: 'elder', text: { key: 'hello' }, seconds: 2 } } as never)
		talk.events.lineEnded!({ type: 'lineEnded', id: 8 } as never)
		expect(ui.line()).toBeNull()
	})

	it('shows a rules’ line said by a unit with its face, framed as the speaker’s portrait says, in its mood (DL1)', async () => {
		const { talk, ui } = await setup({
			cinematics: { speakers: { elder: { name: 'The Elder', portrait: { type: 'elder', zoom: 1.4 } }, crier: { name: 'Crier', portrait: 'crier.png' } } }
		} as never)
		talk.events.line!({ type: 'line', line: { id: 9, speaker: 'elder', text: { key: 'hi' }, seconds: 3, unit: 'gatekeeper', emotion: 'angry' } } as never)
		expect(ui.line()).toMatchObject({ speaker: 'The Elder', face: { type: 'elder', zoom: 1.4, unit: 'gatekeeper' }, emotion: 'angry' })
		talk.events.lineEnded!({ type: 'lineEnded', id: 9 } as never)
		// a speaker of a picture: the unit's face, no more
		talk.events.line!({ type: 'line', line: { id: 10, speaker: 'crier', text: { key: 'hi' }, seconds: 3, unit: 4 } } as never)
		expect(ui.line()).toMatchObject({ face: { unit: 4 } })
		expect(ui.line()!.portrait).toBeUndefined()
	})

	it('hands on no words over the world while nothing floats', async () => {
		const { talk } = await setup()
		expect(talk.frame(0.1, () => false).count).toBe(0)
	})
})
