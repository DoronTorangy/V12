/**
 * A made thing of the scenery on a menu's stage (`public/models/harrowfell`: a war table, a lever, a ship's wheel): a model with
 * its own clips, each a second long, shown wherever between its start and its end a mechanism stands (`at`). Models have no
 * part in hearing the pointer: what is pressed is a plate beside them or a zone about them (`plate.ts`, `zone.ts`)
 */
import type { CutProp } from '@v12-engine/client'
import type { Point } from './motion'
import type { Parts, Stage } from './stage'

export interface PropDef {
	/** The model's file under `public/models`, without its ending: `harrowfell/war_table` */
	model: string
	at: { x: number; z: number }
	/** Which way its front looks, as the maps say it (radians, 0 to +z) */
	facing: number
	scale?: number
	/** Higher than the ground it stands on, in cells: a small thing on a table */
	raise?: number
}

export interface StageProp {
	readonly prop: CutProp
	/** Shows a clip at a share of its length, 0 to 1 */
	at(clip: string, share: number): void
	/** A point of the model as it was made (x aside, y up, z to its front, in its own metres), in the world */
	point(x: number, y: number, z: number): Point
}

/** A model on the stage; none where its file could not be read */
export async function prop(stage: Stage, { cut }: Parts, def: PropDef): Promise<StageProp | undefined> {
	const scale = def.scale ?? 1
	const made = await cut.prop({ src: `${def.model}.glb`, scale }, def.at, { facing: def.facing })
	if (!made) return undefined
	const ground = stage.ground(def.at.x, def.at.z)
	if (def.raise) made.root.position.y = def.raise
	const [sin, cos] = [Math.sin(def.facing), Math.cos(def.facing)]
	stage.add({ dispose: () => made.remove() })
	return {
		prop: made,
		// (short of its very end: a clip shown at its end is shown at its start)
		at: (clip, share) => made.show(clip, Math.min(1, Math.max(0, share)) * 0.97 * (made.seconds(clip) ?? 1)),
		point: (x, y, z) => ({
			x: def.at.x + (x * cos + z * sin) * scale,
			y: ground + (def.raise ?? 0) + y * scale,
			z: def.at.z + (-x * sin + z * cos) * scale
		})
	}
}
