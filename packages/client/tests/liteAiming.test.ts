/**
 * The rest of the lite twin of `aiming.test.ts` (the rest: `liteKit.dom.test.ts`, the aim of an ability counted): the
 * player's hands on lite are the client's own (`Hands`, which `LiteGameClient` makes, steered by `LiteClientInput`), so
 * an ability aimed along two points takes two clicks and sends both, a game's own way of aiming says its pieces, the
 * shapes of what effects cover are aimed as they hit, and a missile the player steers is steered at the pointer, ten a
 * second at the most. Then the lite indicator (`LiteAimIndicator`, on the kit's shapes) draws a ring as its two edges,
 * an arc in pieces along its curve, a rectangle in pieces edged at both ends, a cross as two of them, and a game's
 * pieces each at its place, shape for shape as the client's `AimIndicator`.
 */
import { type AbilityDef, createWorld, defineTargeting, LocalSession, type PlayerCommand, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import type { Indicator } from '#client/client/AimIndicator'
import { createUi } from '#client/client/ui'
import { LiteAimIndicator } from '#client/lite/client/marks'
import { createKitDraw } from '#client/lite/kit/index'
import { flatTerrain, run } from './helpers'

declare module '@v12-engine/engine' {
	interface AbilityTargetings {
		liteWall: true
	}
}

const PLAYER = 1

const wall = defineTargeting({
	id: 'liteWall',
	like: 'point',
	indicator: ({ pointer }) => (pointer ? [{ shape: 'line', length: 4, width: 0.4, at: pointer, heading: Math.PI / 2 }] : undefined)
})

const abilities: AbilityDef[] = [
	{ id: 'ray', name: 'Ray', target: 'vector', range: 6, aim: { shape: 'line', length: 7, width: 0.6 }, effects: [] },
	{ id: 'wall', name: 'Wall', target: 'liteWall', range: 10, effects: [] },
	{ id: 'breath', name: 'Breath', target: 'point', range: 6, effects: [{ type: 'damage', amount: 1, shape: 'cone', length: 6, angle: 1 }] },
	{ id: 'blade', name: 'Blade', target: 'none', effects: [{ type: 'damage', amount: 1, shape: 'ring', radius: 4, width: 2 }] },
	{ id: 'prowl', name: 'Prowl', target: 'direction', range: 20, effects: [{ type: 'missile', speed: 4, distance: 20, steer: { rate: 3 } }] }
]

async function setup() {
	const fixture = fixtureGame()
	const caster: UnitTypeDef = {
		...fixture.units.find((unit) => unit.id === 'soldier')!,
		id: 'aimer',
		abilities: ['ray', 'wall', 'breath', 'blade', 'prowl']
	}
	const rules: Rules = { ...fixture, units: [...fixture.units, caster], abilities: [...(fixture.abilities ?? []), ...abilities], targetings: [wall] }
	const world = await createWorld({
		terrain: flatTerrain(),
		rules,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
		]
	})
	const aimer = world.spawn('aimer', PLAYER, { x: 20, z: 20 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const sent: PlayerCommand[] = []
	const send = session.send.bind(session)
	session.send = (command, seq) => (sent.push(command), send(command, seq))
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const hands = new Hands(session, state, createUi(), { units: { looks: {} } })
	hands.select([aimer.id])
	return { world, hands, sent, aimer, session, state }
}

describe('the hands on lite (aiming.test.ts)', () => {
	it('two points: the first click says where it starts, the second the way it goes: both are sent', async () => {
		const { hands, sent, aimer } = await setup()
		hands.modes.mode = { kind: 'ability', ability: 'ray' }
		expect(hands.indicator()).toMatchObject({ from: { x: 20, z: 20 }, range: 6, at: 'pointer' })
		hands.commands.confirmAbility({ x: 23, z: 20 }, undefined, false)
		expect(sent.filter((command) => command.type === 'cast')).toHaveLength(0)
		expect(hands.indicator()).toMatchObject({ from: { x: 23, z: 20 }, area: { shape: 'line', length: 7 }, at: 'towards' })
		hands.commands.confirmAbility({ x: 23, z: 25 }, undefined, false)
		expect(sent.find((command) => command.type === 'cast')).toMatchObject({
			entities: [aimer.id],
			ability: 'ray',
			point: { x: 23, z: 20 },
			to: { x: 23, z: 25 }
		})
		expect(hands.modes.mode.kind).toBe('normal')
	})

	it('a game’s own way of aiming says its pieces for where the pointer is, and is sent as a point', async () => {
		const { hands, sent } = await setup()
		hands.modes.mode = { kind: 'ability', ability: 'wall' }
		const indicator = hands.indicator()!
		expect(indicator.range).toBe(10)
		expect(indicator.pieces?.({ x: 25, z: 22 })).toEqual([{ shape: 'line', length: 4, width: 0.4, at: { x: 25, z: 22 }, heading: Math.PI / 2 }])
		expect(indicator.pieces?.(null)).toBeUndefined()
		hands.commands.confirmAbility({ x: 25, z: 22 }, undefined, false)
		expect(sent.find((command) => command.type === 'cast')).toMatchObject({ ability: 'wall', point: { x: 25, z: 22 } })
	})

	it('aims the shapes of what effects cover as they hit: a cone from the caster, a ring around it', async () => {
		const { hands } = await setup()
		hands.modes.mode = { kind: 'ability', ability: 'breath' }
		expect(hands.indicator()).toMatchObject({ from: { x: 20, z: 20 }, area: { shape: 'cone', length: 6, angle: 1 }, at: 'pointer' })
		hands.modes.mode = { kind: 'ability', ability: 'blade' }
		expect(hands.indicator()).toMatchObject({ area: { shape: 'ring', radius: 4, width: 2 }, at: 'caster' })
	})

	it('names the ability it aims, or the one looked at in the panel, for a game that aims each in its own colour', async () => {
		const { hands } = await setup()
		expect(hands.indicated()).toBeUndefined()
		hands.hover('blade')
		expect(hands.indicated()).toBe('blade')
		hands.modes.mode = { kind: 'ability', ability: 'ray' }
		expect(hands.indicated()).toBe('ray')
	})

	it('steers a missile at the pointer while it flies: a steer command, ten a second at the most', async () => {
		const { world, hands, sent, aimer, session, state } = await setup()
		expect(hands.steering()).toBe(false)
		hands.send({ type: 'cast', entities: [aimer.id], ability: 'prowl', point: { x: 30, z: 20 } })
		run(world, 0.3)
		state.apply(session.snapshot())
		expect(hands.steering()).toBe(true)
		hands.steer({ x: 25, z: 26 }, 1000)
		hands.steer({ x: 25, z: 28 }, 1050)
		hands.steer({ x: 25, z: 28 }, 1200)
		expect(sent.filter((command) => command.type === 'steer')).toEqual([
			{ type: 'steer', ability: 'prowl', point: { x: 25, z: 26 } },
			{ type: 'steer', ability: 'prowl', point: { x: 25, z: 28 } }
		])
		run(world, 0.5)
		expect(world.missiles[0].dz).toBeGreaterThan(0.5)
	})
})

describe('the lite indicator draws (aiming.test.ts)', () => {
	type Pools = Record<'ring' | 'circle' | 'disc' | 'strip' | 'side', { copies: unknown[] }>
	/** The copies of each of the indicator's shapes once it has shown this */
	const drawn = (indicator: Indicator, pointer: { x: number; z: number }) => {
		const aim = new LiteAimIndicator(createKitDraw(createTestRenderer()), flatTerrain())
		aim.show(indicator, pointer)
		const pools = aim as unknown as Pools
		return Object.fromEntries((['ring', 'circle', 'disc', 'strip', 'side'] as const).map((name) => [name, pools[name].copies.length]))
	}

	it('in the colour it is told, in its own when told none', () => {
		const own: [number, number, number] = [1, 0, 0]
		const aim = new LiteAimIndicator(createKitDraw(createTestRenderer()), flatTerrain(), own)
		const { edge } = aim as unknown as { edge: { colour: number[] } }
		const circle: Indicator = { from: { x: 5, z: 5 }, area: { shape: 'circle', radius: 2 }, at: 'pointer' }
		aim.show(circle, { x: 6, z: 6 }, [0, 0, 1])
		expect(edge.colour).toEqual([0, 0, 1])
		aim.show(circle, { x: 6, z: 6 })
		expect(edge.colour).toEqual(own)
	})

	it('a ring as its two edges, an arc in pieces along its curve', () => {
		expect(drawn({ from: { x: 5, z: 5 }, area: { shape: 'ring', radius: 4, width: 1.5 }, at: 'pointer' }, { x: 10, z: 10 })).toMatchObject({
			circle: 2,
			strip: 0
		})
		// a quarter of a ring of 4 is 6.3 long: four pieces of 2 at most, no edges of their own
		expect(
			drawn({ from: { x: 5, z: 5 }, area: { shape: 'arc', radius: 4, angle: Math.PI / 2, width: 1 }, at: 'towards' }, { x: 5, z: 10 })
		).toMatchObject({
			strip: 4,
			side: 0
		})
	})

	it('a rectangle around the pointer in pieces, edged; a cross as two of them', () => {
		// two pieces, two sides each and its two ends
		expect(drawn({ from: { x: 5, z: 5 }, area: { shape: 'rect', length: 4, width: 1 }, at: 'pointer' }, { x: 5, z: 12 })).toMatchObject({
			strip: 2,
			side: 6
		})
		expect(drawn({ from: { x: 5, z: 5 }, area: { shape: 'cross', length: 4, width: 0.5 }, at: 'pointer' }, { x: 5, z: 12 })).toMatchObject({
			strip: 4
		})
	})

	it('a game’s pieces, each at its place: two circles and a line', () => {
		const shown = drawn(
			{
				from: { x: 5, z: 5 },
				at: 'pointer',
				pieces: (pointer) => [
					{ shape: 'circle', radius: 1, at: pointer! },
					{ shape: 'circle', radius: 1, at: { x: pointer!.x + 3, z: pointer!.z } },
					{ shape: 'line', length: 2, width: 0.3, at: pointer!, heading: 0 }
				]
			},
			{ x: 10, z: 10 }
		)
		expect(shown).toMatchObject({ circle: 2, disc: 2, strip: 1 })
	})
})
