/**
 * A wood on fire. The ground's part is `burnLand` (`withering.ts`): a line of fire that creeps on and leaves ash and bare trees. This is the
 * rest of it: the trees that can be felled burn as the line comes to them and are gone, and along the line the scenery's trees stand in
 * flames for a while.
 *
 *     woodFire(world, { id: 'north', from: 'great-tree-2', reach: 46, speed: 0.9 })   // as `burnLand`, and the trees with it
 *
 * Its flames are the view's effect `forest-fire` (`look/forestFire.ts`): a few new ones each second, so that no more than some dozens burn at once
 */
import { burningPack, defineComponent, type GamePack, type MapDoodad, setAlight, type World } from '@v12-engine/engine'
import { alightAt, burnLand, type Withers } from './withering'

const RULE = {
	/** Seconds between two looks at where the line is, and how many trees it lights at each */
	step: 0.5,
	most: 5,
	/** Seconds a tree that can be felled burns before it is gone */
	burns: 14
} as const

interface Fire {
	/** Whether anything has been lit here, and the scenery's trees that have had their flames */
	lit: boolean
	had: number[]
}
const fire = defineComponent<Fire>({ id: 'oathbone.forestFire', default: () => ({ lit: false, had: [] }) })

const isTree = ({ model }: MapDoodad): boolean => /^moth\/(oak|bare_tree)|^wilds\/(oak|pine|fir|bare_tree)|(moth_tree|tree_old)/.test(model)

export function woodFire(world: World, what: Withers): void {
	burnLand(world, what)
	world.setState(fire, { ...world.state(fire), lit: true })
}

const system = {
	name: 'oathbone.forestFire',
	phase: 'cleanup' as const,
	every: RULE.step * 30,
	update(world: World) {
		const { lit, had } = world.state(fire)
		if (!lit) return
		for (const tree of world.find({ type: 'tree' })) if (tree.alive && alightAt(world, tree.pos)) setAlight(world, tree, { seconds: RULE.burns })
		const known = new Set(had)
		const now = world.map.doodads.filter((one) => isTree(one) && !known.has(one.id) && alightAt(world, one))
		if (!now.length) return
		// (every one of them counts as burnt; a few of them, spread over all, are seen in flames)
		const every = Math.max(1, Math.ceil(now.length / RULE.most))
		for (const [i, { x, z, scale }] of now.entries()) if (i % every === 0) world.fx('forest-fire', { at: { x, z }, params: { size: scale[1] } })
		world.setState(fire, { lit, had: [...had, ...now.map(({ id }) => id)] })
	}
}

export const forestFirePacks: GamePack[] = [
	burningPack({ seconds: RULE.burns, leaves: 'nothing' }),
	{ id: 'oathbone.forestFire', components: [fire], systems: [system] }
]
