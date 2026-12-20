import { type Entity, type GamePack, setWallGate, wallGate, wallsPack, type World } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * Dykes (`book-one.md` §5, §6): the engine's walls (`wallsPack`). A dyke is a piece of the `dyke` family a cell long,
 * laid one at a time or along a drag (`buildLineCommand`: the builder takes the cells of the line in turn), its pieces
 * joined with those beside it; a sluice is the family's gate, shut as it is put up. The tide does not come through a
 * dyke, nor a shut sluice (`tide.ts`, `wallCells`): what a closed ring of them encloses stays dry, and a Pump inside
 * drains it (`terraform.ts`). An open sluice lets the sea in, as I.6's agents know
 */

/** The family the dyke and its sluices are pieces of */
export const DYKE_FAMILY = 'dyke'

/** Whether a sluice stands open */
export const isSluiceOpen = (entity: Entity): boolean => entity.def.id === UNIT.sluice && !!entity.get(wallGate)?.open

/** Opens or shuts a sluice (its owner's order, an agent's work, Sera's hand) */
export const setSluice = (world: World, sluice: Entity, open: boolean): boolean => setWallGate(world, sluice, open)

/** Whether a piece holds the sea out: a dyke, or a sluice that is shut */
export const holdsTheSea = (entity: Entity): boolean =>
	entity.alive && (entity.def.id === UNIT.dyke || (entity.def.id === UNIT.sluice && !isSluiceOpen(entity)))

/** The dykes, as a pack of the rules: the engine's walls */
export const withDykes = (): GamePack => wallsPack()
