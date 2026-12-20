/**
 * The Oathbound (`src/examples/showcase/paladin`), tested with no page: the Paladin's shield, his fall and rise, the
 * swordsman's two stances and his guard, and the brains that play both sides
 */
import { abilityCast, applyBuff, createWorldFromMap, environmentChanged, type Entity, hasBuff, moving, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { ENEMY, PLAYER } from '../src/examples/common/units'
import { FALLEN_SECONDS, PALADIN_BUFF } from '../src/examples/showcase/paladin/abilities'
import { paladinWord } from '../src/examples/showcase/paladin/feats'
import { paladinCharge, paladinExample } from '../src/examples/showcase/paladin/index'
import { PALADIN_START } from '../src/examples/showcase/paladin/map'
import { DAY } from '../src/examples/showcase/paladin/sky'
import { tunePaladin } from '../src/examples/showcase/paladin/tuning'
import { PALADIN_ABILITY, PALADIN_UNIT, PARTY_ABILITY, STANCE } from '../src/examples/showcase/paladin/units'
import { game } from '../src/game'

/** The example's world: started as its page starts it, or bare (nothing on its map, nobody playing) */
async function worldOf(started: boolean): Promise<World> {
	const map = await paladinExample.map!()
	const world = await createWorldFromMap({ map, rules: game.toRules(), seed: 1 })
	if (started) await paladinExample.start!(world, { map, player: PLAYER })
	return world
}

const unitOf = (world: World, type: string): Entity | undefined => [...world.units.values()].find((unit) => unit.alive && unit.def.id === type)
const send = (world: World, command: object) => world.issue({ ...command, player: PLAYER } as never)

/** What was said over the fight, word by word */
function words(world: World): string[] {
	const said: string[] = []
	world.events.on(paladinWord, ({ word }) => said.push(word))
	return said
}

describe('the Paladin', () => {
	/** He alone, facing south, and a footman of the party's struck at him from a side */
	async function alone() {
		const world = await worldOf(false)
		const paladin = world.spawn(PALADIN_UNIT.showcasePaladin, { at: PALADIN_START, owner: ENEMY, facing: Math.PI })
		run(world, 0.1)
		return { world, paladin }
	}
	const blows = (world: World, paladin: Entity, from: { x: number; z: number }, count: number) => {
		const striker = world.spawn(PALADIN_UNIT.showcaseVanguard, { at: from, owner: PLAYER })
		let taken = 0
		for (let i = 0; i < count; i++) {
			const before = paladin.health
			world.damage(paladin, 100, striker)
			taken += before - paladin.health
			paladin.health = paladin.maxHealth
		}
		return taken
	}

	it('blocks blows at his front now and then, never those from behind, and each block is Zeal', async () => {
		const { world, paladin } = await alone()
		const said = words(world)
		const front = blows(world, paladin, { x: PALADIN_START.x, z: PALADIN_START.z - 2 }, 60)
		const blocked = said.filter((word) => word === 'blocked').length
		expect(blocked).toBeGreaterThan(8)
		expect(blocked).toBeLessThan(40)
		expect(said).toContain('zeal')
		said.length = 0
		const back = blows(world, paladin, { x: PALADIN_START.x, z: PALADIN_START.z + 2 }, 60)
		expect(said).not.toContain('blocked')
		expect(back).toBeGreaterThan(front)
	})

	it('blocks nothing while his shield is thrown', async () => {
		const { world, paladin } = await alone()
		applyBuff(world, paladin, PALADIN_BUFF.shieldAway, 60, paladin)
		const said = words(world)
		blows(world, paladin, { x: PALADIN_START.x, z: PALADIN_START.z - 2 }, 40)
		expect(said).not.toContain('blocked')
	})

	it('struck down, falls, and rises again with half his health as the sky clears; and the next time he dies', async () => {
		const { world, paladin } = await alone()
		const said = words(world)
		let sky: unknown
		world.events.on(environmentChanged, ({ environment }) => (sky = (environment as { sky?: unknown }).sky))
		const striker = world.spawn(PALADIN_UNIT.showcaseVanguard, { at: { x: PALADIN_START.x, z: PALADIN_START.z + 2 }, owner: PLAYER })
		world.damage(paladin, 100000, striker)
		expect(paladin.alive).toBe(true)
		expect(hasBuff(paladin, PALADIN_BUFF.fallen)).toBe(true)
		expect(said).toContain('guardian')
		// down, nothing reaches him
		world.damage(paladin, 100000, striker)
		expect(paladin.alive).toBe(true)
		run(world, FALLEN_SECONDS + 0.5)
		expect(hasBuff(paladin, PALADIN_BUFF.fallen)).toBe(false)
		expect(paladin.health / paladin.maxHealth).toBeGreaterThan(0.45)
		expect(said).toContain('risen')
		expect(sky).toEqual(DAY.sky)
		world.damage(paladin, 100000, striker)
		expect(paladin.alive).toBe(false)
	})
})

describe('the swordsman', () => {
	it('changes stance and back, each with its own abilities and stats, and says which', async () => {
		const world = await worldOf(true)
		const said = words(world)
		const guard = unitOf(world, STANCE.defensive)!
		const armor = guard.def.stats.armor!
		send(world, { type: 'cast', entities: [guard.id], ability: PARTY_ABILITY.swordsmanStance, point: { ...guard.pos } })
		run(world, 0.5)
		const fury = unitOf(world, STANCE.aggressive)!
		expect(fury).toBeDefined()
		expect(fury.def.stats.armor).toBeLessThan(armor)
		expect(fury.abilities.map((ability) => ability.id)).toContain(PARTY_ABILITY.swordsmanLunge)
		expect(said).toContain('aggressive')
		run(world, 3.5)
		send(world, { type: 'cast', entities: [fury.id], ability: PARTY_ABILITY.swordsmanStance, point: { ...fury.pos } })
		run(world, 0.5)
		expect(unitOf(world, STANCE.defensive)).toBeDefined()
		expect(said).toContain('defensive')
	})

	it('shield up, keeps facing his foe as he walks away from it', async () => {
		const world = await worldOf(false)
		const foe = world.spawn(PALADIN_UNIT.showcasePaladin, { at: { x: 72, z: 50 }, owner: ENEMY })
		const guard = world.spawn(STANCE.defensive, { at: { x: 72, z: 44 }, owner: PLAYER })
		world.issue({ type: 'stop', player: ENEMY, entities: [foe.id] })
		run(world, 0.2)
		send(world, { type: 'order', entities: [guard.id], order: { type: 'move', point: { x: 72, z: 36 } } })
		let away = 0
		run(world, 3, () => {
			const to = Math.atan2(foe.pos.x - guard.pos.x, foe.pos.z - guard.pos.z)
			if (
				guard.get(moving)!.status === 'moving' &&
				guard.get(moving)!.faces !== undefined &&
				Math.abs(Math.atan2(Math.sin(guard.facing - to), Math.cos(guard.facing - to))) > 0.4
			)
				away++
			return false
		})
		expect(guard.pos.z).toBeLessThan(41)
		expect(away).toBeLessThan(4)
	})
})

describe('the fight', () => {
	it('is played by both brains once charged: each side casts, and the Paladin uses what is switched on alone', async () => {
		const world = await worldOf(true)
		send(world, tunePaladin.make({ setting: 'judgementLeap', on: false }))
		const casts = new Map<string, Set<string>>()
		world.events.on(abilityCast, ({ caster, ability }) => {
			const side = caster.owner === ENEMY ? 'paladin' : 'party'
			if (!casts.has(side)) casts.set(side, new Set())
			casts.get(side)!.add(ability.id)
		})
		send(world, paladinCharge.make({ played: true }))
		run(world, 40)
		expect(casts.get('party')?.size).toBeGreaterThan(4)
		expect(casts.get('paladin')?.size).toBeGreaterThan(2)
		expect(casts.get('paladin')?.has(PALADIN_ABILITY.paladinJudgementLeap)).toBe(false)
	})
})
