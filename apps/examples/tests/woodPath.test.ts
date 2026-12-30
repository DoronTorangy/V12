/** The path through a wood: the party walks past the camp and never sees it, until the trees between them are down */
import { createWorldFromMap } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { expect, it } from 'vitest'
import { ENEMY, PLAYER } from '../src/examples/common/units'
import { fellTrees, walkPath, woodPath } from '../src/examples/mechanics/woodPath'
import { game } from '../src/game'

it('hides a camp from who walks past it, and shows it once the trees between are felled', async () => {
	const map = await woodPath.map!()
	const world = await createWorldFromMap({ map, rules: game.toRules(), seed: 1 })
	await woodPath.start!(world, { map, player: PLAYER })
	const { team } = world.player(PLAYER)
	const seen = () => [...world.units.values()].filter((unit) => unit.owner === ENEMY && world.isVisibleTo(unit, team)).length
	const party = () => [...world.units.values()].filter((unit) => unit.owner === PLAYER)
	world.issue({ ...walkPath.make({}), player: PLAYER })
	let most = 0
	run(world, 60, () => ((most = Math.max(most, seen())), party().some(({ pos }) => pos.z > 25)))
	expect(party().some(({ pos }) => pos.z > 25)).toBe(true)
	expect(most).toBe(0)
	world.issue({ ...fellTrees.make({}), player: PLAYER })
	run(world, 0.5)
	expect(seen()).toBeGreaterThan(0)
	world.dispose()
})
