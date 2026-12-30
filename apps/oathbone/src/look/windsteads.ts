/** How what walks in the high grass alone looks (`game/missions/windsteads/herd.ts`): the rams of Bram's herd */
import type { ModelDef, UnitLook } from '@v12-engine/client'
import { looks } from 'folk/view'

const { model, ...ram } = looks.thunderram

export const windsteadsLooks: Record<string, UnitLook> = {
	// a head smaller than the ones that are ridden to war
	herdram: { ...ram, model: { ...(model as ModelDef), scale: (model as ModelDef).scale * 0.72 } }
}
