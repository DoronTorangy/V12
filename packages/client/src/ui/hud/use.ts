import { type Accessor, createMemo, getOwner, onCleanup } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { heroPanelShown } from './widget'
import type { HudEventListener, HudEventName } from '#client/client/hudEvents'
import type { SubgroupInfo } from '#client/client/ui'

/**
 * What the bottom of the HUD is about now: a hero of the player's alone (its panel), one unit or building alone (its
 * sheet), several (the group panel), or nothing
 *
 * @beta
 */
export type HudFocus = 'hero' | 'unit' | 'group' | 'none'

/**
 * The HUD's model for a Solid component, read where it is used (`client.ui`'s signals) and what is worked out of it:
 * what the bottom is about (`focus`), the subgroup the card is about, and the moves a HUD makes (`pickSubgroup`,
 * `select`). The client's own parts are made with it. Without Solid: `client.ui.watch`, `client.ui.snapshot()` and
 * `client.hud.on`
 *
 * @beta
 */
export function useHud(client: HudClient) {
	const { ui, controller } = client
	const focus = createMemo<HudFocus>(() => {
		// a game that wants the card for its heroes too (the part `heroPanel` not drawn) gives them the unit's sheet
		if (heroPanelShown(client)) return 'hero'
		const count = ui.selection().length
		return count > 1 ? 'group' : count === 1 ? 'unit' : 'none'
	})
	const activeSubgroup: Accessor<SubgroupInfo | undefined> = createMemo(() => ui.subgroups().find((group) => group.active))
	return {
		selection: ui.selection,
		subgroups: ui.subgroups,
		activeSubgroup,
		hero: () => ui.slot('hero') ?? null,
		heroes: () => ui.slot('heroes') ?? [],
		commands: ui.commands,
		resources: ui.resources,
		clock: ui.clock,
		title: ui.title,
		idleWorkers: ui.idleWorkers,
		groups: ui.groups,
		objectives: ui.objectives,
		stats: ui.stats,
		focus,
		/** Has the card be about a subgroup: the type's id, as a chip says it */
		pickSubgroup(type: string) {
			const group = ui.subgroups().find((each) => each.id === type)
			if (group) controller.activateSubgroup(group.first)
		},
		/** Selects these, or adds them (`add`) */
		select(ids: number[], add = false) {
			controller.select(ids, { add })
		}
	}
}

/** What `useHud` gives @beta */
export type HudModelAccess = ReturnType<typeof useHud>

/**
 * Listens to a HUD event (`client.hud.on`) for as long as the component that asked lives: stopped with it. Outside
 * a component, it gives back what stops it, as `client.hud.on` does
 *
 * @beta
 */
export function onHudEvent<K extends HudEventName>(client: HudClient, name: K, listener: HudEventListener<K>): () => void {
	const stop = client.hud.on(name, listener)
	if (getOwner()) onCleanup(stop)
	return stop
}
