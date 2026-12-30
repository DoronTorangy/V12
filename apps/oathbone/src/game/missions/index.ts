/** The missions in the order they are played, by the id that is their map's name too */
import type { World } from '@v12-engine/engine'
import { furthest, grownBefore, growTo } from '../lib/grown'
import type { Carried } from './carried'
import { causeway, savedVillages } from './causeway'
import { coldmountain } from './coldmountain'
import { drowned, savedFamilies } from './drowned'
import { gallowmere } from './gallowmere'
import { harbor } from './harbor'
import { mothwood } from './mothwood'
import { stones } from './stones'
import { windsteads } from './windsteads'
import { wood } from './wood'

export const missions = { causeway, wood, stones, gallowmere, drowned, harbor, windsteads, mothwood, coldmountain }
export type MissionId = keyof typeof missions

/** What a mission hands on once it is won, for those that hand something on */
export const carries: Partial<Record<MissionId, (world: World) => Carried>> = {
	causeway: (world) => ({ savedVillages: savedVillages(world) }),
	drowned: (world) => ({ savedFamilies: savedFamilies(world) })
}

/** What a mission is told of the campaign it is played in (the client's `MissionContext`, as much of it as is asked for here) */
export interface Played {
	/** False for a game loaded from a save */
	fresh: boolean
	progress: { data: Carried }
}

/** A mission begins, with its heroes at least as far as those of the chapter before had come */
export function startMission(id: MissionId, world: World, context: Played): void {
	const grown = context.fresh && grownBefore(id, Object.keys(missions), context.progress.data.grown)
	if (grown) growTo(world, grown)
	missions[id].start(world, context)
}

/** What it hands on as it is won */
export const carryOn = (id: MissionId, world: World, { progress }: Pick<Played, 'progress'>): Carried => ({
	...carries[id]?.(world),
	grown: { ...progress.data.grown, [id]: furthest(world) }
})
