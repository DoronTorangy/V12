/** What this mode draws on the minimap that is no unit: the lie Whist tells on the other side's */
import type { MinimapLayer } from '@v12-engine/client'
import type { MatchTold } from '../report'

/** Whist where he is not, on the minimap of who lost sight of him: a dot like any enemy's */
export const liesLayer: MinimapLayer = {
	id: 'rc.lies',
	at: 'over',
	draw(context, { toMap, client }) {
		const match = (client.state.report as { match?: MatchTold }).match
		for (const { player, x, z } of match?.lies ?? []) {
			const at = toMap(x, z)
			const [r, g, b] = client.state.player(player).color.map((part) => Math.round(part * 255))
			context.fillStyle = `rgb(${r} ${g} ${b})`
			context.beginPath()
			context.arc(at.x, at.y, 4, 0, Math.PI * 2)
			context.fill()
		}
	}
}
