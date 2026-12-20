import type { QualityPreset } from '@v12-engine/client'
import { QUALITY_PRESETS, triangleBudgets } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { Named } from '#editor/editor/map/types'
import { byKind } from '#editor/editor/parts/selection'
import { type MapStatistics, mapStatistics } from '#editor/editor/statistics'

/**
 * What the statistics part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type StatisticsHost = Pick<EditorClient, 'framing' | 'map' | 'registry' | 'say' | 'scene' | 'selection' | 'setTool' | 'tool' | 'view'>

/**
 * The triangles drawn now, against what a frame may draw at each preset (`QualityLook.triangles`)
 *
 * @beta
 */
export interface TriangleStatistics {
	/** The triangles of the frame drawn last: what is in view, the ground and the water too */
	drawn: number
	/** What a frame may draw at each preset, the game's over `TRIANGLE_BUDGETS` */
	budgets: Record<QualityPreset, number>
	/** The lightest preset the frame fits: none where it is over even the highest */
	fits?: QualityPreset
}

/**
 * What is on the map, counted (campaign plan EQ7): each player's units, buildings and supply, the resources in reach of
 * each start, the shares of the ground walked and built on (`mapStatistics`), and the triangles drawn against the
 * quality's budget; `select` selects what a count counts. What the Statistics panel shows, in code
 *
 * A part of the editor, as it gives it (`editor.statistics`)
 *
 * @beta
 */
export class EditorStatistics {
	/** @internal */
	constructor(private readonly host: StatisticsHost) {}

	/** The map counted as it is now: worked out at each call, the ground walked once */
	map(): MapStatistics {
		return mapStatistics(this.host.map, this.host.registry)
	}

	/** The triangles of the frame drawn last, against the game's budget at each preset */
	triangles(): TriangleStatistics {
		const drawn = Math.round(this.host.scene.getActiveIndices() / 3)
		const budgets = triangleBudgets(this.host.view.world?.quality)
		const fits = QUALITY_PRESETS.find((preset) => drawn <= budgets[preset])
		return { drawn, budgets, ...(fits && { fits }) }
	}

	/** Selects these, alone, with the select tool, and looks at the first of them (unless `look` is false); says how many */
	select(things: readonly Named[], look = true): void {
		if (this.host.tool.picked.kind !== 'select') this.host.setTool({ kind: 'select' })
		this.host.selection.replace(byKind(things))
		const at = look && things.length ? this.host.selection.whereIs(things[0]) : undefined
		if (at) this.host.framing.focusOn(at)
		this.host.say(things.length === 1 ? 'One selected' : `${things.length} selected`)
	}
}
