/** What the tests of the heroes of The Red Centuries share: two of them on the one lane, face to face */
import { castRange, createWorldFromMap, type Entity, learn, setHeroLevel, type Vec2, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { expect, it } from 'vitest'
import type { HeroPart } from '../src/centuries/heroes/part'
import { laneMap } from '../src/centuries/maps/lane'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { LAST_LEVEL, SIDES } from '../src/centuries/numbers'
import { rules } from '../src/centuries/rules'

export const game = rules.toRules()
export const [US, THEM] = [SIDES.sworn.seats[0], SIDES.forsworn.seats[0]]

export async function match(ours = 'tidesworn', theirs = 'skyquiver', level = LAST_LEVEL): Promise<{ world: World; us: Entity; them: Entity }> {
	const world = await createWorldFromMap({ map: laneMap(), rules: game, seed: 3 })
	begin(world, { [US]: { hero: ours }, [THEM]: { hero: theirs } })
	const [us, them] = [heroOfPlayer(world, US)!, heroOfPlayer(world, THEM)!]
	for (const hero of [us, them]) {
		setHeroLevel(world, hero, level)
		for (let spent = true; spent;) spent = hero.def.hero!.learns.map((id) => learn(world, hero, id)).some(Boolean)
	}
	return { world, us, them }
}
/** Face to face in the middle of the lane, so far apart, with nobody else about */
export function meet(world: World, us: Entity, them: Entity, apart: number): void {
	world.place(us, { x: 56 - apart / 2, z: 22 })
	world.place(them, { x: 56 + apart / 2, z: 22 })
	world.step()
}
export const cast = (world: World, caster: Entity, ability: string, target: Entity) => {
	const def = world.registry.ability(ability)
	if (def.target === 'none') order(world, [caster], { type: 'cast', ability })
	else if (def.target === 'unit') order(world, [caster], { type: 'cast', ability, target: target.id })
	else if (def.target === 'vector') {
		// from short of them, on through them
		const { x, z } = target.pos
		draw(world, caster, ability, { x: (caster.pos.x + x) / 2, z: (caster.pos.z + z) / 2 }, { x, z })
	} else order(world, [caster], { type: 'cast', ability, point: { x: target.pos.x, z: target.pos.z } })
}
/** One drawn on the ground: from a point, the way of another */
export const draw = (world: World, caster: Entity, ability: string, point: Vec2, to: Vec2, queue = false) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point, to, queue })

/** Every ability of these heroes does something to an enemy or for its own, and goes on cooldown. `but` names those that need more than one enemy near */
export function everyAbilityWorks(heroes: readonly HeroPart[], but: readonly string[] = []): void {
	for (const { unit } of heroes)
		it.each(unit.hero!.learns.filter((id) => !but.includes(id)))(`has ${unit.name}’s %s do something`, async (ability) => {
			const { world, us, them } = await match(unit.id, unit.id === 'tidesworn' ? 'skyquiver' : 'tidesworn')
			const def = world.registry.ability(ability)
			const level = us.abilities.find(({ id }) => id === ability)!.level
			expect(level).toBe(def.maxLevel)
			meet(world, us, them, def.target === 'none' ? 2.5 : Math.min(castRange(world, us, def, level), 6) - 1)
			order(world, [them], { type: 'hold' })
			us.health = us.maxHealth / 2
			const before = { them: them.health, us: us.health, at: us.pos.x, buffs: us.buffs.length }
			cast(world, us, ability, them)
			let gained = false
			run(world, 2, () => ((gained ||= us.buffs.length > before.buffs || them.buffs.length > 0), false))
			const changed = gained || them.health < before.them - 30 || us.health > before.us + 40 || Math.abs(us.pos.x - before.at) > 2
			expect(changed).toBe(true)
			expect(us.abilities.find(({ id }) => id === ability)!.cooldown).toBeGreaterThan(0)
			world.dispose()
		})
}
