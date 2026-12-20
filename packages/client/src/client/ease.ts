/*
 * Easing from one look of the map to another (`world.setEnvironment(change, { over })`): `blendLook` (blendLook.ts),
 * the picture's look blended as the client's picture blends it
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { blendLook } from './blendLook'
import { blendPicture } from './picture'

/**
 * A look of the map part of the way from one to another, `t` from 0 (the first) to 1 (the second)
 *
 * @beta
 */
export function blendEnvironment(from: MapEnvironment, to: MapEnvironment, t: number): MapEnvironment {
	return blendLook(from, to, t, blendPicture)
}
