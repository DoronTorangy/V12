/** The missions in the order they are played, by the id that is their map's name too */
import type { World } from '@v12-engine/engine'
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
