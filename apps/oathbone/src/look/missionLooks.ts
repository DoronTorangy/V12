/** How the unit types look that one mission alone has (its rules register them): each mission's maker adds their own, by type */
import type { UnitLook } from '@v12-engine/client'
import { causewayLooks } from './causeway'
import { coldmountainLooks } from './coldmountain'
import { drownedLooks } from './drowned'
import { gallowmereLooks } from './gallowmere'
import { harborLooks } from './harbor'
import { mothwoodLooks } from './mothwood'
import { stonesLooks } from './stones'
import { windsteadsLooks } from './windsteads'
import { woodLooks } from './wood'

export const missionLooks: Record<string, UnitLook> = {
	...causewayLooks,
	...coldmountainLooks,
	...drownedLooks,
	...gallowmereLooks,
	...harborLooks,
	...mothwoodLooks,
	...stonesLooks,
	...windsteadsLooks,
	...woodLooks
}
