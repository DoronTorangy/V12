/**
 * Markers, cues, hooks and the rules hearing back (cinematic plan A4): a def's markers fire the view's hooks and a
 * script waits for them; code and the rules cue a cinematic; what happens in one (start, end, skip, pause, a shot, a
 * line, a lane's clip) is heard by its hooks; and the rules hear how a cinematic they played ended, as a command, so a
 * sequence waits for it
 */
import { cinematicEnded } from '@v12-engine/engine'
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import {
	type CameraPose,
	type Cinematic,
	type CinematicEntry,
	type CinematicHost,
	CinematicPlayer,
	type CutEvent,
	readCinematic
} from '@v12-engine/client'
import {
	cinematic,
	cueCinematic,
	createWorld,
	decodeSave,
	defineSequence,
	encodeSave,
	type Rules,
	loadWorld,
	LocalSession,
	Logger,
	type PlayerCommand,
	saveWorld,
	type SessionEvent,
	waitFor,
	type World
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { meleeBrain } from '@v12-engine/engine/ai'
import { ENEMY, flatTerrain, PLAYER, run } from './helpers'

const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/** The intro as the td's could be made in the editor: the road flown, the commander's line, a marker at the gate */
const intro = () =>
	readCinematic({
		id: 'td.intro',
		length: 6,
		lanes: [
			{
				id: 'camera',
				kind: 'camera',
				items: [
					{ at: 0, value: pose(0) },
					{ at: 4, value: pose(40) }
				]
			},
			{ id: 'dialog', kind: 'dialog', items: [{ at: 1, for: 2, speaker: 'td.commander', text: 'Hold the road.' }] },
			{ id: 'hooks', kind: 'hooks', items: [{ at: 5, hook: 'flare', params: { size: 2 } }] }
		],
		markers: [{ at: 4, name: 'gate' }]
	})

/** A director on a host of plain data: what reached the stage is written down, and the commands it sent */
function host(entries: Record<string, CinematicEntry> = {}, send?: (command: PlayerCommand) => void) {
	let at = pose(0)
	const sent: PlayerCommand[] = []
	const log = new Logger({ level: 'error' })
	const errors = vi.spyOn(log, 'error').mockImplementation(() => {})
	const fake: CinematicHost = {
		stage: {
			...nullCinematicStage(),
			camera: { pose: () => at, setPose: (next) => (at = next), shake: () => {} },
			where: () => undefined,
			playClip: () => true,
			say: () => () => {},
			send: (command) => (sent.push(command), send?.(command))
		},
		log,
		entry: (id) => entries[id],
		hold: () => () => {},
		lockInput: () => () => {},
		hideHud: () => () => {},
		frame: () => {},
		camera: { pose: () => at, setPose: (next) => (at = next), easeTo: () => {} },
		held: () => false,
		preload: () => Promise.resolve()
	}
	const player = new CinematicPlayer(fake)
	/** Moves the director on by `seconds` of frames, letting promises settle between */
	const play = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			player.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 5; i++) await Promise.resolve()
	}
	return { player, play, sent, errors, x: () => at.x }
}

describe('markers and hooks', () => {
	it('fires the view’s hook at the td intro’s marker, and a script waits for the marker', async () => {
		const heard: string[] = []
		const { player, play } = host({
			'td.intro': {
				def: intro(),
				hooks: {
					'marker:gate': (cut, event) => void heard.push(`gate at ${event.marker?.at} (${cut.at('gate')})`),
					flare: (_cut, event) => void heard.push(`flare ${JSON.stringify(event.params)}`)
				}
			}
		})
		const playing = player.play('td.intro')
		await play(3.9)
		expect(heard).toEqual([])
		await play(0.2)
		expect(heard).toEqual(['gate at 4 (4)'])
		await play(1)
		expect(heard).toEqual(['gate at 4 (4)', 'flare {"size":2}'])
		await play(1.1)
		expect(await playing.done).toBe('ended')

		// in code: a script plays the def and waits for its marker
		const steps: string[] = []
		const script: Cinematic = async (cut) => {
			const flown = cut.play(intro())
			await cut.untilMarker('gate')
			steps.push(`gate ${cut.time.toFixed(1)}`)
			await flown
			// one passed already is no wait at all
			await cut.untilMarker('gate')
			steps.push('done')
		}
		const second = host()
		const scripted = second.player.play(script)
		await second.play(7)
		expect(steps).toEqual(['gate 4.0', 'done'])
		expect(await scripted.done).toBe('ended')
	})

	it('hears no marker a seek jumps past, hears it again after a seek back, and seeks to one by name', async () => {
		const heard: number[] = []
		const { player, play, x } = host({ 'td.intro': { def: intro(), hooks: { 'marker:gate': (_cut, event) => void heard.push(event.time) } } })
		const playing = player.play('td.intro')
		await play(1)
		playing.seek(4.5)
		await play(0.1)
		expect(heard).toEqual([])
		playing.seek(3.5)
		await play(0.6)
		expect(heard).toHaveLength(1)
		// to the marker itself: the moment is reached, and heard
		expect(playing.cut.seekTo('gate')).toBe(true)
		expect(x()).toBeCloseTo(40)
		await play(0.05)
		expect(heard).toHaveLength(2)
		expect(playing.cut.seekTo('nowhere')).toBe(false)
		playing.stop()
	})

	it('runs every hook at its moment: start, a shot, a line, a lane’s clip, pause, seek, skip, end with how', async () => {
		const heard: string[] = []
		const note = (_cut: unknown, event: CutEvent) =>
			void heard.push(event.hook + (event.text ? ` ${event.text}` : '') + (event.outcome ? ` ${event.outcome}` : ''))
		const names = ['start', 'end', 'skip', 'pause', 'resume', 'seek', 'shot', 'line', 'lane:dialog:clip', 'lane:camera:key']
		const { player, play } = host({ 'td.intro': { def: intro(), hooks: Object.fromEntries(names.map((name) => [name, note])) } })
		const playing = player.play('td.intro')
		await play(1.1)
		expect(heard).toEqual(['start', 'shot', 'lane:camera:key', 'line Hold the road.', 'lane:dialog:clip'])
		heard.length = 0
		playing.pause()
		playing.resume()
		playing.seek(2)
		// a seek into the line shows it again, with what is left of it
		expect(heard).toEqual(['pause', 'resume', 'seek', 'line Hold the road.'])
		heard.length = 0
		playing.stop('skipped')
		expect(await playing.done).toBe('skipped')
		expect(heard).toEqual(['skip', 'end skipped'])
	})

	it('waits for what a hook returns before the cinematic is over, and says in the log a hook that throws', async () => {
		const { player, play, errors } = host({
			'td.intro': {
				def: intro(),
				hooks: {
					'marker:gate': () => {
						throw new Error('no flare here')
					},
					// a hook that wants time on screen takes it on the cut
					flare: async (cut) => {
						await cut.wait(3)
					}
				}
			}
		})
		const playing = player.play('td.intro')
		let over = false
		void playing.done.then(() => (over = true))
		await play(6.2)
		// the def is over at 6, the flare's wait at 8
		expect(over).toBe(false)
		await play(2)
		expect(over).toBe(true)
		expect(errors).toHaveBeenCalledWith('cinematic', 'the hook "marker:gate" failed', expect.anything())
	})

	it('hears hooks given in code, and lanes of its own say their own', async () => {
		const heard: string[] = []
		const script: Cinematic = async (cut) => {
			const off = cut.on('custom', (_cut, event) => void heard.push(`custom ${String(event.params?.n)}`))
			cut.emit('custom', { params: { n: 1 } })
			off()
			cut.emit('custom', { params: { n: 2 } })
			await cut.camera({ at: { x: 3, z: 0 } }, 0.5)
		}
		const { player, play } = host()
		const playing = player.play(script)
		playing.cut.on('shot', () => void heard.push('shot'))
		await play(0.6)
		expect(heard).toEqual(['custom 1', 'shot'])
	})
})

describe('cues', () => {
	it('lets a script wait for a cue, kept when it came first, with a time it gives up at', async () => {
		const steps: string[] = []
		const script: Cinematic = async (cut) => {
			await cut.untilCue('gateOpen')
			steps.push(`open ${cut.time.toFixed(1)}`)
			// one that came before the wait is kept for it
			await cut.untilCue('early')
			steps.push('early')
			await cut.untilCue('never', 1)
			steps.push(`gave up ${cut.time.toFixed(1)}`)
		}
		const heard: unknown[] = []
		const { player, play } = host({ 'td.waits': { play: script, hooks: { 'cue:gateOpen': (_cut, event) => void heard.push(event.params) } } })
		const playing = player.play('td.waits')
		await play(2)
		expect(steps).toEqual([])
		player.cue('early')
		player.cue('gateOpen', { by: 'rules' })
		await play(0.1)
		expect(steps).toEqual(['open 2.0', 'early'])
		expect(heard).toEqual([{ by: 'rules' }])
		await play(1.1)
		expect(steps).toEqual(['open 2.0', 'early', 'gave up 3.0'])
		expect(await playing.done).toBe('ended')
		// none playing: nothing to hear it
		expect(player.cue('gateOpen')).toBe(false)
	})

	it('takes the rules’ cue to the cinematic playing on the screens it is for', async () => {
		const world = await setup([PLAYER, ENEMY])
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		mine.snapshot()
		theirs.snapshot()
		cueCinematic(world, 'gateOpen', { to: PLAYER, params: { gate: 3 } })
		const cues = (session: LocalSession) => session.snapshot().events.filter((event) => event.type === 'cinematicCue')
		expect(cues(mine)).toEqual([{ type: 'cinematicCue', cue: 'gateOpen', params: { gate: 3 } }])
		expect(cues(theirs)).toEqual([])
		// and on the screen, the script waiting for it goes on
		const steps: string[] = []
		const { player, play } = host({
			'td.waits': async (cut) => {
				await cut.untilCue('gateOpen')
				steps.push('open')
			}
		})
		player.play('td.waits')
		await play(0.5)
		cueCinematic(world, 'gateOpen')
		for (const event of mine.snapshot().events) if (event.type === 'cinematicCue') player.cue(event.cue, event.params)
		await play(0.1)
		expect(steps).toEqual(['open'])
	})
})

const ended: string[] = []
const intoTheWoods = defineSequence({
	id: 'test.intoTheWoods',
	steps: [cinematic('td.intro', { hold: true, wait: 'ended' }), () => void ended.push('after the intro')]
})
const everyone = defineSequence({ id: 'test.everyone', steps: [cinematic('td.intro', { wait: 'all' }), () => void ended.push('all saw it')] })
const anyone = defineSequence({ id: 'test.anyone', steps: [cinematic('td.intro', { wait: 'any' }), () => void ended.push('one saw it')] })
const heard = defineSequence({
	id: 'test.heard',
	steps: [
		cinematic('td.intro'),
		waitFor(cinematicEnded, (_world, event) => event.cinematic === 'td.intro' && event.outcome === 'skipped'),
		() => void ended.push('skipped')
	]
})
const nobody = defineSequence({
	id: 'test.nobody',
	steps: [cinematic('td.intro', { to: ENEMY, wait: 'all' }), () => void ended.push('nobody to wait for')]
})
const game: Rules = {
	...fixtureGame(),
	brains: [meleeBrain],
	id: 'test-cinematic-hooks',
	sequences: [intoTheWoods, everyone, anyone, heard, nobody]
}

function setup(players: number[]): Promise<World> {
	return createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 1,
		players: players.map((id) => ({ id, name: `P${id}`, team: id, color: [0, 0, 1] as [number, number, number] }))
	})
}

/** The cinematics the rules sent a session's screen */
const cued = (session: LocalSession) =>
	session.snapshot().events.filter((event): event is Extract<SessionEvent, { type: 'cinematic' }> => event.type === 'cinematic')

describe('the rules hearing back', () => {
	it('goes on with a sequence once the screen’s cinematic is over, as a command of the player’s', async () => {
		ended.length = 0
		const world = await setup([PLAYER])
		const session = new LocalSession(world, PLAYER)
		// (before the first tick the cinematic would wait for it)
		world.step()
		session.snapshot()
		world.sequences.start(intoTheWoods)
		const [event] = cued(session)
		expect(event).toMatchObject({ cinematic: 'td.intro', hold: true })
		const { player, play, sent } = host({ 'td.intro': intro() }, (command) => session.send(command))
		const playing = player.fromRules(event)
		await play(3)
		run(world, 1)
		expect(ended).toEqual([])
		await play(3.2)
		expect(await playing.done).toBe('ended')
		expect(sent).toEqual([{ type: 'cinematic', cinematic: 'td.intro', outcome: 'ended' }])
		world.step()
		expect(ended).toEqual(['after the intro'])
	})

	it('hears a skip as the end it is, and lets a sequence tell skipped from ended', async () => {
		ended.length = 0
		const world = await setup([PLAYER])
		const session = new LocalSession(world, PLAYER)
		// (before the first tick the cinematic would wait for it)
		world.step()
		session.snapshot()
		world.sequences.start(heard)
		const { player, play } = host({ 'td.intro': intro() }, (command) => session.send(command))
		const playing = player.fromRules(cued(session)[0])
		await play(1)
		playing.stop('skipped')
		await play(0.1)
		world.step()
		expect(ended).toEqual(['skipped'])
	})

	it('waits for all the players it went to, or any of them, and keeps the count in a save', async () => {
		ended.length = 0
		const world = await setup([PLAYER, ENEMY])
		world.sequences.start(everyone)
		world.sequences.start(anyone)
		world.issue({ type: 'cinematic', player: PLAYER, cinematic: 'td.intro', outcome: 'ended' })
		world.step()
		expect(ended).toEqual(['one saw it'])
		// another cinematic's end is not this one's
		world.issue({ type: 'cinematic', player: ENEMY, cinematic: 'td.boss', outcome: 'ended' })
		world.step()
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		loaded.issue({ type: 'cinematic', player: ENEMY, cinematic: 'td.intro', outcome: 'skipped' })
		loaded.step()
		expect(ended).toEqual(['one saw it', 'all saw it'])
	})

	it('waits for no computer player: one only the computer sees goes on at once', async () => {
		ended.length = 0
		const world = await setup([PLAYER, ENEMY])
		world.computers.seat(ENEMY, { difficulty: 'easy' })
		world.sequences.start(nobody)
		expect(ended).toEqual(['nobody to wait for'])
	})

	it('refuses an outcome no screen says', async () => {
		const world = await setup([PLAYER])
		const events: unknown[] = []
		world.events.on(cinematicEnded, (event) => events.push(event))
		world.issue({ type: 'cinematic', player: PLAYER, cinematic: 'td.intro', outcome: 'won' } as never)
		world.step()
		expect(events).toEqual([])
	})
})
