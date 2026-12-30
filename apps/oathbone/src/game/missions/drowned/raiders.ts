/** The raiders of the Coldforge along the road: who stands where. They are cold and wet and a long way from their kilns, and they burn boats */
import { type Entity, exactMath, type Mission, type World } from '@v12-engine/engine'
import { ENEMY } from '../../../ids'
import { type Band, reinforce } from '../../lib/index'

const RAIDS = {
	/** Warming their hands at a burning boat, their backs to the road: the first fight */
	boats: { shardrunner: 3 },
	/** On watch where the road turns to the bay: they come as they see who fights at the weir */
	corner: { shardrunner: 3, slagbarrel: 1 },
	/** Going through the houses of Low Haven, and at the door of the net loft */
	village: { shardrunner: 3, slagbarrel: 2 },
	loft: { shardrunner: 2, embermaw: 1 },
	/** Climbed up to see the bell; one of them would melt it */
	bell: { shardrunner: 2, slagbarrel: 1 },
	/** Round the last ship, and the engine behind them that has been breaking it up */
	wreck: { shardrunner: 4, slagbarrel: 1 },
	engine: { kilnhurler: 1, shardrunner: 1 },
	/** Across the salt road, twice, while the sea runs */
	west: { shardrunner: 3, embermaw: 1 },
	east: { shardrunner: 3, slagbarrel: 1 },
	/** Fusewick's own */
	yard: { shardrunner: 3, slagbarrel: 1, emberwright: 1 }
} satisfies Record<string, Band>
export type Raid = keyof typeof RAIDS

export function theRaiders(mission: Mission) {
	const bands = mission.component<Partial<Record<Raid, number[]>>>({ id: 'raiders', default: () => ({}) })

	const alive = (world: World, raid: Raid): Entity[] =>
		(world.state(bands)[raid] ?? []).flatMap((id) => world.get(id) ?? []).filter((one) => one.alive)
	return {
		/** Puts a band at its point of the map (`raid-<name>`), looking the way that looks */
		stand(world: World, raid: Raid): Entity[] {
			const { x, z, facing } = world.map.point(`raid-${raid}`)
			const units = reinforce(world, { player: ENEMY, units: RAIDS[raid], at: { x, z }, facing })
			// (round a fire, not in a rank)
			if (raid === 'boats')
				units.forEach((unit, i) => {
					const turn = facing + (i - (units.length - 1) / 2) * 1.1
					world.place(unit, { x: x - exactMath.sin(turn) * 2.4, z: z - exactMath.cos(turn) * 2.4 })
					unit.facing = turn
				})
			world.setState(bands, { ...world.state(bands), [raid]: units.map(({ id }) => id) })
			return units
		},
		alive,
		/** Whether a band that stood there is no more */
		beaten:
			(raid: Raid) =>
			(world: World): boolean =>
				!!world.state(bands)[raid] && !alive(world, raid).length
	}
}
export type Raiders = ReturnType<typeof theRaiders>
