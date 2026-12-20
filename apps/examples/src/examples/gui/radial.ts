/**
 * A radial menu of orders, the game's own: a right-click on the ground with units selected opens a ring of buttons
 * where the click was (an element pinned to that spot of the world, `client.attach`), in place of the smart order
 * (`GameView.input.onRightClick` says it is the game's). Each button sends an order for the selected units, as the
 * HUD's card would: a command (`{ type: 'order', entities, order }`), or one of the game's own (`gather`)
 */
import type { GameClientApi, GameView, Pin } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { gather } from './index'

/** What a right-click on the map is given (the client's `ClickContext`: the spot, what is under it, what is selected) */
type ClickContext = Parameters<NonNullable<NonNullable<GameView['input']>['onRightClick']>>[0]

/** The ring's buttons: a glyph, a word, and the order sent for the selected units at the spot */
const ORDERS: { glyph: string; label: string; order: (ids: number[], at: Vec2, client: GameClientApi) => void }[] = [
	{
		glyph: '➜',
		label: 'Move',
		order: (ids, at, client) => client.session.send({ type: 'order', entities: ids, order: { type: 'move', point: at } })
	},
	{
		glyph: '⚔',
		label: 'Attack',
		order: (ids, at, client) => client.session.send({ type: 'order', entities: ids, order: { type: 'attackMove', point: at } })
	},
	{ glyph: '⛨', label: 'Hold', order: (ids, _at, client) => client.session.send({ type: 'order', entities: ids, order: { type: 'hold' } }) },
	{ glyph: '■', label: 'Stop', order: (ids, _at, client) => client.session.send({ type: 'order', entities: ids, order: { type: 'stop' } }) },
	{ glyph: '✺', label: 'Gather', order: (_ids, at, client) => client.session.send(gather.make({ at })) }
]

const STYLE = `
.gui-radial { position: relative; width: 190px; height: 190px; pointer-events: none; animation: guiRadialIn .14s ease-out }
.gui-radial::before { content: ''; position: absolute; inset: 52px; border-radius: 50%; border: 2px dashed rgba(242, 213, 138, .55) }
.gui-radial button { pointer-events: auto; position: absolute; width: 58px; height: 58px; margin: -29px; border-radius: 50%; cursor: pointer;
	border: 2px solid #c9a35a; background: radial-gradient(circle at 35% 30%, #3b3326, #15120c); color: #f6e3ae;
	display: grid; place-items: center; font: 20px/1 system-ui; box-shadow: 0 4px 12px rgba(0,0,0,.6); transition: transform .08s }
.gui-radial button span { position: absolute; bottom: -17px; font: 600 11px system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px #000 }
.gui-radial button:hover { transform: scale(1.14); border-color: #fff2c4; background: radial-gradient(circle at 35% 30%, #5a4a2a, #241c0e) }
@keyframes guiRadialIn { from { transform: scale(.5); opacity: 0 } to { transform: scale(1); opacity: 1 } }
`

/** The ring open now, and what closes it */
let open: { pin: Pin; close: () => void } | undefined

/** Closes the ring, if one is open */
export function closeRadial(): void {
	open?.close()
}

/** Opens the ring at a spot of the world, for the units selected now */
function openRadial(client: GameClientApi, at: Vec2, ids: number[]): void {
	closeRadial()
	const ring = document.createElement('div')
	ring.className = 'gui-radial'
	const style = document.createElement('style')
	style.textContent = STYLE
	ring.append(style)
	ORDERS.forEach((each, i) => {
		const angle = -Math.PI / 2 + (i / ORDERS.length) * Math.PI * 2
		const button = document.createElement('button')
		button.type = 'button'
		button.style.left = `${95 + Math.cos(angle) * 70}px`
		button.style.top = `${95 + Math.sin(angle) * 70}px`
		button.innerHTML = `${each.glyph}<span>${each.label}</span>`
		button.onpointerdown = (event) => {
			event.stopPropagation()
			each.order(ids, at, client)
			client.ping(at.x, at.z, [1, 0.85, 0.3])
			closeRadial()
		}
		ring.append(button)
	})
	const pin = client.attach(ring, at, { anchor: 'center' })
	// a click anywhere else, or Esc, closes it
	const away = (event: Event) => {
		if (event instanceof KeyboardEvent && event.key !== 'Escape') return
		if (event instanceof PointerEvent && ring.contains(event.target as Node)) return
		closeRadial()
	}
	setTimeout(() => {
		window.addEventListener('pointerdown', away, true)
		window.addEventListener('keydown', away, true)
	})
	open = {
		pin,
		close: () => {
			window.removeEventListener('pointerdown', away, true)
			window.removeEventListener('keydown', away, true)
			pin.remove()
			open = undefined
		}
	}
}

/**
 * What the view does with a right-click (`GameView.input.onRightClick`): with the player's own units selected, opens
 * the ring at the spot and says the click is the game's (true), so no smart order goes
 */
export function radialRightClick(click: ClickContext): boolean {
	const mine = click.selected.filter((unit) => unit.owner === click.client.session.playerId).map((unit) => unit.id)
	if (!mine.length) return false
	openRadial(click.client, click.point, mine)
	return true
}
