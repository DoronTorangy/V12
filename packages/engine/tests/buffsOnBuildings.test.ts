/** A buff an ability puts on a building: only where the effect says it is for them (`kinds`) */
import { expect, it } from 'vitest'
import { type EffectDef, hasBuff } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

it.each([
	['with `kinds` that name it', { kinds: ['building'] as const }, true],
	['never without', {}, false]
])('goes on a building %s', async (_, fields, there) => {
	const game = fixtureGame()
	const effect = { type: 'buff', buff: 'guarded', ...fields } as EffectDef
	game.abilities!.push({ id: 'bless', name: 'Bless', target: 'unit', targets: { allies: true, kinds: ['building'] }, range: 10, effects: [effect] })
	game.units.find((unit) => unit.id === 'soldier')!.abilities = ['bless']
	const world = await testWorld(game)
	const [soldier, tower] = [world.spawn('soldier', 1, { x: 10, z: 10 }), world.spawn('supply', 1, { x: 14, z: 10 })]
	run(world, 0.2)
	order(world, [soldier], { type: 'cast', ability: 'bless', target: tower.id })
	run(world, 2)
	expect(hasBuff(tower, 'guarded')).toBe(there)
})
