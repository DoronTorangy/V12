import type { EntityView } from './GameState'
import type { PoolBar } from './ui'

/** The id the resources pack's `pools` component goes by in a snapshot (`EntityState.components`) */
const POOLS = 'core.pools'

/**
 * A unit's pools beside mana as the screen shows them (`UnitTypeDef.pools`, the resources pack): what its type says of
 * each and how much it holds now, as its snapshot says; none for a unit without pools, or one it is not told of
 *
 * @internal
 */
export function poolBars(entity: EntityView): PoolBar[] | undefined {
	const defs = entity.def.pools
	if (!defs) return undefined
	const values = entity.state.components?.[POOLS] as Record<string, number> | undefined
	if (!values) return undefined
	const bars: PoolBar[] = []
	for (const id in defs) {
		const def = defs[id]
		bars.push({ id, name: def.name ?? id, value: values[id] ?? 0, max: def.max, ...(def.color && { color: def.color }) })
	}
	return bars
}

/**
 * How full one of a unit's pools is, 0..1, as its snapshot says: for its bar over it
 *
 * @internal
 */
export function poolFullness(entity: EntityView, id: string): number {
	const max = entity.def.pools?.[id]?.max
	const values = entity.state.components?.[POOLS] as Record<string, number> | undefined
	return max && values ? Math.min(Math.max((values[id] ?? 0) / max, 0), 1) : 0
}
