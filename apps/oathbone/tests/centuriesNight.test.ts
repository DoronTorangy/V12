/** What the days and nights of a match bring: the Dead March, the Oathbones, the Gaol and the Last Door */
import { applyBuff, createWorldFromMap, type Entity, hasBuff, laneMinion, shieldOf, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { BONE_KINDS, BONE_PROPS, boneComponents, bonesOf, boneTold } from '../src/centuries/bones'
import { doorTold, HOST } from '../src/centuries/door'
import { GAOL_TYPE } from '../src/centuries/gaol'
import { altarAt, tithefield } from '../src/centuries/maps/tithefield'
import { begin, heroOfPlayer, SEATS } from '../src/centuries/match'
import { gathering } from '../src/centuries/march'
import { BONES, DOOR, GAOL, MARCH, SIDES } from '../src/centuries/numbers'
import { rules } from '../src/centuries/rules'
import { WAVES } from '../src/centuries/units'

const game = rules.toRules()
async function field(): Promise<World> {
	const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 5 })
	// (always the same ten: who else they are is drawn)
	const ten = ['tidesworn', 'skyquiver', 'stormshepherd', 'palewing', 'tidesworn']
	begin(world, Object.fromEntries(SEATS.map((seat, i) => [seat, { hero: ten[i % 5] }])))
	return world
}
describe('the nights of the Tithefield', () => {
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
		const before = tower.health
		for (let i = 0; i < 200; i++) world.damage(tower, 100, dead()[0], { damageType: 'true' })
		expect(tower.health).toBeGreaterThanOrEqual(before - tower.maxHealth * MARCH.ofTower - 1)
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

	it('walks the Gaol down the river: who is inside is out of reach, and its killers get the Keys', async () => {
		const world = await field()
		const [ours, theirs] = [heroOfPlayer(world, 1)!, heroOfPlayer(world, 6)!]
		run(world, 10 * 60 + GAOL.after + 1)
		const gaol = [...world.units.values()].find(({ def }) => def.id === GAOL_TYPE)!
		const from = { ...gaol.pos }
		run(world, 8)
		expect(Math.abs(gaol.pos.x - from.x)).toBeGreaterThan(3)
		applyBuff(world, ours, 'rc.moonlit', 60, ours)
		world.place(ours, gaol.pos)
		run(world, GAOL.swallows - 7)
		expect(hasBuff(ours, 'rc.inside')).toBe(true)
		const before = ours.health
		world.damage(ours, 50, theirs, { damageType: 'true' })
		expect(ours.health).toBe(before)
		const hurtBy = (who: Entity) => {
			const was = gaol.health
			world.damage(gaol, 100, who, { damageType: 'true' })
			return Math.round(was - gaol.health)
		}
		expect(hurtBy(ours)).toBe(200)
		expect(hurtBy(theirs)).toBe(100)
		const at = { ...gaol.pos }
		run(world, GAOL.holds + 1)
		// it carries them, they do not push it
		expect(Math.abs(gaol.pos.x - at.x)).toBeLessThan(2 * (GAOL.holds + 1))
		expect(hasBuff(ours, 'rc.inside')).toBe(false)
		expect(ours.health).toBeLessThan(before * 0.75)
		world.kill(gaol, ours)
		// (what it pays may bring a level, and more health with it)
		expect(ours.health).toBeGreaterThan(before * 0.74)
		const giants = () => [...world.units.values()].filter(({ def, owner }) => def.id === WAVES.sworn.giant && owner === SIDES.sworn.keeper).length
		const were = giants()
		run(world, 1)
		expect(giants()).toBe(were + 3)
	})

	it('opens the Last Door to who stands by it, and sends the Host down the lane of the arch somebody walks into', async () => {
		const world = await field()
		const ours = heroOfPlayer(world, 1)!
		run(world, DOOR.at[0] + 0.5)
		expect(doorTold(world)).toMatchObject({ phase: 'lit' })
		const arch = world.map.points.find(({ name }) => name === 'door.ash')!
		// (the minions at home may have had him down just now)
		run(world, 60, () => ours.alive)
		applyBuff(world, ours, 'rc.moonlit', 60, ours)
		// standing in an arch as it opens is not walking in
		// (told to hold: one who goes for a minion that passes and is put back has walked in)
		for (let i = 0; i < DOOR.stand * 2 + 2; i++) {
			world.place(ours, arch)
			order(world, [ours], { type: 'hold' })
			run(world, 0.5)
		}
		expect(doorTold(world)).toMatchObject({ phase: 'open', side: 'sworn' })
		// (nobody plays here: by now minions have been at home and everybody else is down, so a friend is put there)
		const friend = world.spawn('palewing', 2, { x: arch.x + 6, z: arch.z })
		world.place(ours, { x: arch.x + 3, z: arch.z - 3 })
		run(world, 0.4)
		world.place(ours, arch)
		run(world, 0.4)
		expect(ours.hidden).toBe(true)
		expect(doorTold(world)).toBeUndefined()
		const host = [...world.units.values()].find(({ def }) => def.id === HOST)!
		expect(host.owner).toBe(SIDES.sworn.keeper)
		expect(host.get(laneMinion)?.lane).toBe('ash')
		expect(hasBuff(friend, 'rc.left')).toBe(true)
		run(world, DOOR.gone + 1)
		expect(ours.hidden).toBe(false)
		// (whole again, but for what minions at home did to him since)
		expect(ours.health).toBeGreaterThan(ours.maxHealth * 0.9)
	})
})
