/**
 * Holds on the screen (E2E-PLAN AB15, the holds pack): an ability held to charge is drawn at the pointer as far as it
 * reaches held so long, aimed as the pointer moves (`aim`, ten a second at most), and let go by its key let go or a click
 * (`release`); a channel aimed as it goes is aimed the same way
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, createWorld, holdsPack, LocalSession, type PlayerCommand, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { Hands } from '#client/client/hands/hands'
import { GameState } from '#client/client/GameState'
import { createUi } from '#client/client/ui'
import { flatTerrain, run } from './helpers'

const PLAYER = 1

const abilities: AbilityDef[] = [
	{
		id: 'arrow',
		name: 'Arrow',
		target: 'direction',
		hotkey: 'Q',
		hold: { max: 1, upTo: 4, range: { from: 6, to: 11 } },
		effects: [{ type: 'missile', speed: 30, distance: 20, toPoint: true }]
	},
	{ id: 'ray', name: 'Ray', target: 'point', hotkey: 'W', range: 12, channel: { duration: 3, every: 0.5, aimed: true }, effects: [] }
]

async function setup() {
	const fixture = fixtureGame()
	const caster: UnitTypeDef = { ...fixture.units.find((unit) => unit.id === 'soldier')!, id: 'archer', abilities: ['arrow', 'ray'] }
	const rules: Rules = { ...fixture, units: [...fixture.units, caster], abilities: [...(fixture.abilities ?? []), ...abilities], packs: [...(fixture.packs ?? []), holdsPack()] }
	const world = await createWorld({
		terrain: flatTerrain(),
		rules,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
		]
	})
	const archer = world.spawn('archer', PLAYER, { x: 20, z: 20 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const sent: PlayerCommand[] = []
	const send = session.send.bind(session)
	session.send = (command, seq) => (sent.push(command), send(command, seq))
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const hands = new Hands(session, state, createUi(), { units: { looks: {} } })
	hands.select([archer.id])
	const tick = (seconds: number) => {
		run(world, seconds)
		state.apply(session.snapshot())
	}
	return { world, hands, sent, archer, state, tick }
}

describe('an ability held to charge', () => {
	it('is drawn as far as it reaches held so long, aimed by the pointer, and let go by its key let go', async () => {
		const { hands, sent, tick } = await setup()
		hands.modes.mode = { kind: 'ability', ability: 'arrow' }
		hands.commands.confirmAbility({ x: 30, z: 20 }, undefined, false)
		expect(hands.modes.mode.kind).toBe('normal')
		tick(0.5)
		expect(hands.aiming()).toMatchObject({ ability: 'arrow', held: expect.any(Number) })
		// drawn though nothing is picked: as far as it reaches half held
		const indicator = hands.indicator()!
		expect(indicator.range).toBeGreaterThan(8)
		expect(indicator.range).toBeLessThan(9.5)
		hands.aimHeld({ x: 20, z: 30 }, 1000)
		hands.aimHeld({ x: 20, z: 31 }, 1050)
		expect(sent.filter((command) => command.type === 'aim')).toEqual([{ type: 'aim', ability: 'arrow', point: { x: 20, z: 30 } }])
		// another key let go does nothing; its own lets go of it
		expect(hands.releasesHeld('KeyW')).toBe(false)
		const key = hands.commandCard.buttons().find((button) => button.ability?.id === 'arrow')!.keys![0]
		expect(hands.releasesHeld(key)).toBe(true)
		expect(hands.releaseHeld({ x: 20, z: 32 })).toBe(true)
		expect(sent.at(-1)).toEqual({ type: 'release', ability: 'arrow', point: { x: 20, z: 32 } })
		tick(0.1)
		expect(hands.aiming()).toBeUndefined()
		expect(hands.releaseHeld({ x: 20, z: 32 })).toBe(false)
	})

	it('a channel aimed as it goes is aimed by the pointer too, and not let go by a click', async () => {
		const { hands, sent, tick } = await setup()
		hands.modes.mode = { kind: 'ability', ability: 'ray' }
		hands.commands.confirmAbility({ x: 25, z: 20 }, undefined, false)
		tick(0.4)
		expect(hands.aiming()).toEqual(expect.objectContaining({ ability: 'ray', held: undefined }))
		hands.aimHeld({ x: 20, z: 26 }, 5000)
		expect(sent.at(-1)).toEqual({ type: 'aim', ability: 'ray', point: { x: 20, z: 26 } })
		expect(hands.releaseHeld({ x: 20, z: 26 })).toBe(false)
	})
})
