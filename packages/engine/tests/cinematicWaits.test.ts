/** What a sequence waits for once it plays a cinematic: the screens of those who play, and nobody else's */
import { expect, it } from 'vitest'
import { cinematic, createMap, createWorldFromMap, defineSequence, LocalSession, type MapPlayer } from '#engine/index'
import { cinematicPlayed } from '#engine/engineEvents'
import { fixtureGame } from '#engine/testing'

const PLAYER = 1
const OTHER = 2

let wentOn = false
const intro = defineSequence({ id: 'test.intro', steps: [...cinematic('intro', { hold: true, wait: 'ended' }), () => void (wentOn = true)] })
const game = { ...fixtureGame(), id: 'test-cinematic-waits', sequences: [intro] }

/** Whether a film's sequence went on, in a world of two players, once the first said they had seen its end */
async function goesOn(controller: MapPlayer['controller']) {
	const map = createMap({ width: 64, depth: 64, players: 2 })
	map.players.find(({ id }) => id === OTHER)!.controller = controller
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	wentOn = false
	world.events.on(cinematicPlayed, ({ id }) => world.issue({ type: 'cinematic', player: PLAYER, cinematic: id, outcome: 'ended' }))
	world.sequences.start(intro)
	for (let i = 0; i < 10; i++) world.step()
	return wentOn
}

it('waits for everybody who plays', async () => {
	expect(await goesOn('person')).toBe(false)
})

it('does not wait for a seat nobody plays', async () => {
	expect(await goesOn('nobody')).toBe(true)
})

it('plays a film the world begins with once there is a screen to see it, and once', async () => {
	const map = createMap({ width: 64, depth: 64, players: 1 })
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	wentOn = false
	world.sequences.start(intro)
	const session = new LocalSession(world, PLAYER)
	const films: string[] = []
	for (let i = 0; i < 10; i++)
		for (const snapshot of session.update(world.dt))
			for (const event of snapshot.events)
				if (event.type === 'cinematic') {
					films.push(event.cinematic)
					session.send({ type: 'cinematic', cinematic: event.cinematic, outcome: 'ended' })
				}
	expect(films).toEqual(['intro'])
	expect(wentOn).toBe(true)
})
