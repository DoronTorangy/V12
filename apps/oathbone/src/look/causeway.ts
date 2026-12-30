/** How what only the causeway has looks (`game/missions/causeway/headland.ts`): the door that is broken in is seen as a part of the gate house */
import type { UnitLook } from '@v12-engine/client'

export const causewayLooks: Record<string, UnitLook> = {
	gatedoor: { height: 3, blood: false, death: { corpse: { lie: 0, fade: 0.05 } }, shapes: [] }
}
