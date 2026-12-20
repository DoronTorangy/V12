import type { ShotContext, ShotDrawing } from '@v12-engine/client'

/**
 * A shot drawn as a beam from where it left to where it is, glowing, in a colour: a shot of the game's own drawing
 * (`ShotDef.draw`), which the client flies and tells where it is.
 *
 * What draws it is said by the view as it is fetched (`beamLite.ts`, with `index.ts`), so that the looks name no
 * renderer
 */
export type BeamMaker = (color: [number, number, number]) => (shot: ShotContext) => ShotDrawing

let drawn: BeamMaker | undefined

/** Says what draws the beams: once, by the view as it is fetched */
export function drawBeamsWith(make: BeamMaker): void {
	drawn = make
}

export function beam(color: [number, number, number]) {
	return (shot: ShotContext): ShotDrawing => {
		if (!drawn) throw new Error('beam: no view said what draws it (beamLite.ts)')
		return drawn(color)(shot)
	}
}
