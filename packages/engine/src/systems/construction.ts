import { constructionCancelled, constructionFinished, constructionStarted, worked } from '#engine/engineEvents'
import { defineComponent, snapshotOf } from '#engine/components'
import { constructionOf } from '#engine/defs'
import type { ConstructionState, Entity } from '#engine/entity'
import type { EntityState } from '#engine/session/protocol'
import type { System } from '#engine/registry'
import { replicateEvent } from '../replication'

/** Whether two parts done of a whole say the same to a screen: to a hundredth, what a bar shows and the wire sends */
export const sameHundredth = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100)

/**
 * A structure being built: how far it is, how long it takes, who works on it (`UnitTypeDef.construction`). Set as a
 * site is put down (`SpawnOptions.underConstruction`), taken off once it stands; a structure's only (a unit given it is
 * not seen as one). Everyone who sees it is told how far it is (0..1)
 *
 * @beta
 */
export const constructionSite = defineComponent<ConstructionState, number>({ id: 'core.construction', replicate: 'everyone',
	snapshot: (site) => site.progress,
	// a delta sent for every hundredth, not every tick
	same: sameHundredth })

/**
 * What a structure being built has done and needs: none once it stands, or for what was put down whole (`constructionSite`)
 *
 * @beta
 */
export const underConstruction = (entity: Entity): ConstructionState | undefined => entity.get(constructionSite)

/**
 * How far a structure in a snapshot is built, 0..1: undefined for one that stands (a screen's, a computer player's view)
 *
 * @beta
 */
export const builtSoFar = (state: EntityState): number | undefined => snapshotOf(state, constructionSite)

export const constructionSystem: System = {
	name: 'construction',
	phase: 'resolve',
	// only the sites: not every unit and building of the map (OB5)
	over: constructionSite,
	each(world, entity, dt) {
		const site = entity.isStructure ? underConstruction(entity) : undefined
		if (!site || !entity.alive) return
		// what goes up on its own does so as with one builder at it
		if (constructionOf(entity.def) === 'self') site.builders = 1
		if (site.builders > 0) {
			const { buildRate } = entity.def
			const rate = buildRate ? buildRate(site.builders, world, entity) : world.settings.production.buildRate(world, entity, site.builders)
			const step = Math.min((dt * rate) / site.buildTime, 1 - site.progress)
			site.progress += step
			// sites start with a part of their health (`RuleSettings.production.constructionHealth`) and gain the rest while being built
			entity.health = Math.min(entity.health + step * entity.maxHealth * (1 - world.settings.production.constructionHealth), entity.maxHealth)
			site.builders = 0
		}
		if (site.progress >= 1 - 1e-9) {
			// what adding up the steps fell short of by rounding: a site nobody hurt is whole when it is done
			if (entity.maxHealth - entity.health < 1e-6 * entity.maxHealth) entity.health = entity.maxHealth
			entity.remove(constructionSite)
			world.events.emit(constructionFinished, entity)
		}
	}
}

/** A structure begun, to those who see it: with how long it takes */
export const toldConstructionStarted = replicateEvent(constructionStarted, 'constructionStarted', (entity, view) =>
	view.knows(entity) ? { type: 'constructionStarted', id: entity.id, buildTime: underConstruction(entity)?.buildTime ?? 0 } : undefined
)

/** A structure finished, to those who see it */
export const toldBuilt = replicateEvent(constructionFinished, 'built', (entity, view) =>
	view.knows(entity) ? { type: 'built', id: entity.id } : undefined
)

/** A structure called off while being built, to those who see it */
export const toldConstructionCancelled = replicateEvent(constructionCancelled, 'constructionCancelled', (entity, view) =>
	view.knows(entity) ? { type: 'constructionCancelled', id: entity.id } : undefined
)

/** A blow of a builder's hammer, to those who see the builder */
export const toldWork = replicateEvent(worked, 'work', ({ worker }, view) => (view.knows(worker) ? { type: 'work', id: worker.id } : undefined))
