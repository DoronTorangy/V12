/**
 * What the units on the renderer read of a look: the client's `UnitLook` (its parts, its model, how it moves, how it
 * dies), its functions handed a **placement**: the numbers a unit stands by, written in place.
 */
import type { ConstructionLook, ModelDef, MotionLook, Placement, ShapeDef, UnitLook } from '#client/client/looks'

/** A colour of the units' (the renderer's maths' `Rgb`: one type of colour in the lite views) */
export type { Rgb } from '../maths/rgb'

export type { ConstructionLook, Placement }

/** How a unit moves as it is drawn (`MotionLook`): its going up written on a placement */
export type UnitMotionLook = MotionLook

/**
 * A unit's or a building's look as the renderer's units draw it: the look itself (`UnitLook`)
 *
 * @beta
 */
export type UnitVisual = UnitLook

export type { ModelDef, ShapeDef }
