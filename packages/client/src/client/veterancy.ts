import { veterancy, type VeterancyState } from '@v12-engine/engine'
import type { EntityView } from './GameState'
import { type DrawWidget, hudData } from './game/unitHud'

/*
 * Veterancy on the screen (master plan OH1): a chevron a rank on a unit's plate (`veterancyMark`), for a game that
 * turned the engine's `veterancyPack` on. The rank is the rules' (`core.veterancy`, told to everyone)
 */

/**
 * What a unit's rank of veterancy is on this screen: 0 for none, or where the game has no veterancy
 *
 * @beta
 */
export function veterancyRank(entity: EntityView): number {
	return hudData<VeterancyState, VeterancyState>(entity, veterancy)?.rank ?? 0
}

/**
 * A widget for a unit's plate (`UnitHudPlate.items`): a gold chevron a rank of veterancy, side by side, as many as
 * the unit has (none for one with no rank). Room for `ranks` of them (3 when left out)
 *
 * @beta
 */
export function veterancyMark(options: { color?: string; size?: number; ranks?: number } = {}): DrawWidget {
	const size = options.size ?? 7
	const color = options.color ?? '#e7b94a'
	return {
		width: (options.ranks ?? 3) * (size + 1) + 1,
		height: size,
		draw(context, entity, box) {
			const rank = veterancyRank(entity)
			if (rank <= 0) return
			context.lineWidth = Math.max(1.5, size / 4)
			context.lineJoin = 'round'
			context.strokeStyle = color
			context.shadowColor = 'rgba(0, 0, 0, 0.8)'
			context.shadowBlur = 2
			for (let i = 0; i < rank; i++) {
				const x = box.x + 1 + i * (size + 1)
				context.beginPath()
				context.moveTo(x, box.y + size * 0.35)
				context.lineTo(x + size / 2, box.y + size)
				context.lineTo(x + size, box.y + size * 0.35)
				context.stroke()
			}
		}
	}
}
