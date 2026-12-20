import type { GameView, MinimapLayer } from '@v12-engine/client'
import { wallGate, wallGateCommand } from '@v12-engine/engine'
import { blightLayer } from '../blight'

/** The game's buttons of the command card, as the view takes them */
type CardButtons = NonNullable<NonNullable<GameView['hud']>['cardButtons']>

/**
 * The button of a gate of the player's (`wallsPack`, `wall.gate`): Open while it is shut, Shut while it is open, for
 * everyone (`wallGateCommand`). On the card of the gate picked first, once it stands
 */
export const gateButtons: CardButtons = ({ primary }) => {
	const gate = primary?.own ? (primary.state.components?.[wallGate.id] as { open: boolean } | undefined) : undefined
	if (!primary || !gate) return []
	return [
		{
			id: 'gate',
			label: gate.open ? 'Shut' : 'Open',
			description: gate.open ? 'Shut the gate: nobody walks through' : 'Open the gate: anyone walks through, friend or foe',
			hotkey: gate.open ? 'S' : 'O',
			command: wallGateCommand.make({ entity: primary.id, open: !gate.open })
		}
	]
}

/** The game's card buttons together, in order */
export const cardButtons =
	(...parts: readonly CardButtons[]): CardButtons =>
	(context) =>
		parts.flatMap((part) => part(context))

/**
 * The blight on the minimap (`blightLayer`): its cells tinted in its colour on the ground, under the dots and the fog,
 * as it spreads. A run of cells a row is one rectangle
 */
export function blightMinimapLayer(): MinimapLayer {
	const [r, g, b] = blightLayer.color ?? [0.45, 0.3, 0.55]
	const fill = `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, 0.6)`
	return {
		id: 'blight',
		at: 'ground',
		draw(context, { toMap, scale, client }) {
			const { terrain } = client.cellLayers
			const cells = terrain.cells[blightLayer.id]
			if (!cells) return
			context.fillStyle = fill
			for (let z = 0; z < terrain.depth; z++) {
				const row = z * terrain.width
				for (let x = 0; x < terrain.width; x++) {
					if (!cells[row + x]) continue
					const from = x
					while (x + 1 < terrain.width && cells[row + x + 1]) x++
					const at = toMap(from, z)
					context.fillRect(at.x, at.y, (x + 1 - from) * scale.x, scale.y)
				}
			}
		}
	}
}
