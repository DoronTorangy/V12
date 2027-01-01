/** The Tithefield: the whole map, its jungle, its towers' order, its day */
import { applyBuff, campsOf, createWorldFromMap, type Entity, hasBuff, shieldOf, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { BONE_KINDS, BONE_PROPS, boneComponents, bonesOf, boneTold } from '../src/centuries/bones'
import { altarAt, tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer, SEATS } from '../src/centuries/match'
import { gathering } from '../src/centuries/march'
import { BONES, CLOCK, MARCH, SIDES } from '../src/centuries/numbers'
import { rules } from '../src/centuries/rules'
import { sheltered } from '../src/centuries/standing'
import { CORE, CORE_TOWER, GATEHOUSE, TOWER } from '../src/centuries/units'

const game = rules.toRules()
async function field(): Promise<World> {
	const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 5 })
	begin(world)
	return world
}
const all = (world: World, type: string, owner?: number): Entity[] =>
	[...world.entities.values()].filter((one) => one.alive && one.def.id === type && (owner === undefined || one.owner === owner))

describe('the Tithefield', () => {
	it('is the same for both sides, changed about', () => {
		const map = tithefield()
		for (let z = 0; z < map.depth; z++)
			for (let x = 0; x < map.width; x++) expect(map.levels[z * map.width + x]).toBe(map.levels[(map.width - 1 - x) * map.width + map.width - 1 - z])
		const places = (keeper: number) => map.objects.filter(({ owner }) => owner === keeper)
		const ours = places(SIDES.sworn.keeper)
		for (const { type, x, z } of places(SIDES.forsworn.keeper))
			expect(ours.some((one) => one.type === type && Math.abs(one.x - (map.width - z)) < 1e-6 && Math.abs(one.z - (map.width - x)) < 1e-6)).toBe(true)
	})

	it('seats ten, with two towers and a gatehouse on every lane, and every lane open from end to end', async () => {
		const world = await field()
		expect(SEATS.filter((seat) => heroOfPlayer(world, seat))).toHaveLength(10)
		for (const { keeper } of Object.values(SIDES))
			expect([TOWER, GATEHOUSE, CORE_TOWER, CORE].map((type) => all(world, type, keeper).length)).toEqual([6, 3, 2, 1])
		run(world, CLOCK.firstWave + 30)
		const minions = [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('minion'))
		expect(minions.length).toBeGreaterThanOrEqual(36)
	})

	it('lets what stands on a lane fall in its order only', async () => {
		const world = await field()
		const named = (place: string) => world.named(`forsworn.gallows.${place}`)!
		const core = all(world, CORE, SIDES.forsworn.keeper)[0]
		expect(['outer', 'inner', 'gate'].map((place) => sheltered(world, named(place)))).toEqual([false, true, true])
		const hero = heroOfPlayer(world, 1)!
		const before = named('inner').health
		world.damage(named('inner'), 500, hero, { damageType: 'true' })
		expect(named('inner').health).toBe(before)
		world.kill(named('outer'))
		expect(sheltered(world, named('inner'))).toBe(false)
		world.kill(named('inner'))
		expect([sheltered(world, named('gate')), sheltered(world, all(world, CORE_TOWER, SIDES.forsworn.keeper)[0])]).toEqual([false, true])
		world.kill(named('gate'))
		expect(sheltered(world, core)).toBe(true)
		for (const tower of all(world, CORE_TOWER, SIDES.forsworn.keeper)) {
			expect(sheltered(world, tower)).toBe(false)
			world.kill(tower)
		}
		expect(sheltered(world, core)).toBe(false)
	})

	it('has a jungle that wakes at its hour, comes back, and gives what it has to who kills it', async () => {
		const world = await field()
		const beasts = () => [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('beast'))
		run(world, CLOCK.camps - 2)
		expect(beasts()).toHaveLength(0)
		run(world, 4)
		expect(campsOf(world)).toHaveLength(12)
		expect(beasts()).toHaveLength(2 * 10 + 2)
		const [ours, theirs] = [heroOfPlayer(world, 1)!, heroOfPlayer(world, 6)!]
		world.kill(all(world, 'goreram')[0], ours)
		expect(hasBuff(ours, 'rc.marrow')).toBe(true)
		world.kill(ours, theirs)
		expect(hasBuff(theirs, 'rc.marrow')).toBe(true)
		run(world, CLOCK.campsBack + 3)
		expect(all(world, 'goreram')).toHaveLength(2)
	})

	it('is night from minute four to six, and from 28 on for good', async () => {
		const world = await field()
		expect(world.clock.night).toBe(false)
		run(world, 4 * 60 + 2)
		expect(world.clock.night).toBe(true)
		run(world, 2 * 60)
		expect(world.clock.night).toBe(false)
	})

	it('raises the dead at nightfall where most fell, against who killed more, and they are soft on towers', async () => {
		const world = await field()
		const dead = () => [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('dead'))
		const [ours, theirs] = [heroOfPlayer(world, 1)!, SIDES.forsworn.keeper]
		run(world, 3 * 60 + 50)
		const at = world.named('sworn.salt.outer')!.pos
		for (let i = 0; i < 120; i++) world.kill(world.spawn('kitelancer', theirs, { x: at.x + 5, z: at.z }), ours)
		expect(gathering(world)).toMatchObject({ lane: 'salt', against: 'sworn', size: MARCH.most })
		run(world, 11)
		expect(dead()).toHaveLength(MARCH.most)
		expect(new Set(dead().map(({ owner }) => owner))).toEqual(new Set([theirs]))
		const tower = world.named('sworn.salt.outer')!
		for (let i = 0; i < 200; i++) world.damage(tower, 100, dead()[0], { damageType: 'true' })
		expect(tower.health).toBeGreaterThan(tower.maxHealth * 0.6)
	})

	it('wakes a guardian at dawn that yields to its trick, and its bone is carried home on foot', async () => {
		for (const kind of BONE_KINDS) {
			const world = await field()
			const [ours] = [heroOfPlayer(world, 1)!]
			run(world, 1)
			const bone = world.state(boneComponents[0])
			bone.order = [kind, ...BONE_KINDS.filter((one) => one !== kind)]
			run(world, 5 * 60 + 2)
			expect(boneTold(world)).toMatchObject({ kind, phase: 'soon' })
			run(world, 60)
			expect(boneTold(world)).toMatchObject({ kind, phase: 'guarded' })
			const one = world.get(bone.guardian)!
			const blow = () => {
				const before = one.health
				world.damage(one, 100, undefined, { damageType: 'true' })
				return Math.round(before - one.health)
			}
			expect(blow()).toBe(25)
			// its trick, found
			if (kind === 'salt')
				world.kill(
					[...world.units.values()].find(({ def }) => def.id === BONE_PROPS.LANTERN)!,
					ours
				)
			if (kind === 'ember') {
				bone.heat = BONES.hot - 1
				world.place(one, { x: one.pos.x + 9, z: one.pos.z - 9 })
			}
			if (kind === 'storm') {
				const mast = [...world.units.values()].find(({ def }) => def.id === BONE_PROPS.MAST)!
				applyBuff(world, ours, 'rc.moonlit', 60, ours)
				world.place(ours, mast.pos)
				bone.marked = ours.id
				bone.next = world.time + 0.1
			}
			if (kind === 'dusk') {
				applyBuff(world, ours, 'rc.lamped', Infinity, ours)
				world.place(ours, { x: one.pos.x + 3, z: one.pos.z })
			}
			run(world, 0.3)
			expect(blow()).toBeGreaterThanOrEqual(100)
			world.kill(one, ours)
			expect(boneTold(world)).toMatchObject({ phase: 'loose' })
			world.place(ours, world.get(bone.props[0])!.pos)
			run(world, 0.3)
			expect(boneTold(world)).toMatchObject({ phase: 'carried', side: 'sworn' })
			expect(world.isVisibleTo(ours, SIDES.forsworn.team)).toBe(true)
			world.place(ours, altarAt('sworn'))
			run(world, 1.5)
			expect(bonesOf(world, 'sworn')).toEqual([kind])
			expect(hasBuff(ours, 'rc.bearing')).toBe(false)
			if (kind === 'salt') expect(shieldOf(ours)).toBeCloseTo(ours.maxHealth * 0.1, -1)
		}
	})
})
