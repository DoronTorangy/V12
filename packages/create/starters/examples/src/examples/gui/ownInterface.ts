/**
 * An interface of the game's own in place of the whole HUD: the client's hidden (`client.hideHud()`, which gives back
 * what shows it again), and a layer of plain HTML over the world in its place (`client.addLayer`). It has a bar across
 * the top with the battle's numbers, a card for what is selected (from the HUD's state: `client.ui.selection()`), order
 * buttons that send what the client's card would, and a log of the fallen. The selection, orders and camera are the
 * client's as ever: only the drawing is the game's
 */
import type { GameClientApi } from '@v12-engine/client'
import { ENEMY, PLAYER } from '../common/units'
import { charge, gather, resetCamp } from './index'

const STYLE = `
.gui-own { position: absolute; inset: 0; pointer-events: none; font: 14px/1.3 'Trebuchet MS', system-ui, sans-serif; color: #eef3f7 }
.gui-own .glass { pointer-events: auto; background: linear-gradient(180deg, rgba(20, 34, 48, .92), rgba(8, 14, 22, .92)); border: 1px solid #4fd1c5;
	box-shadow: 0 0 0 1px rgba(0,0,0,.6), 0 0 18px rgba(79, 209, 197, .25); border-radius: 4px }
.gui-own .top { position: absolute; top: 12px; left: 16px; display: flex; gap: 18px; align-items: center; padding: 8px 16px }
.gui-own .top b { color: #4fd1c5; letter-spacing: .18em; font-size: 13px }
.gui-own .top .num { font: 700 20px 'Trebuchet MS', sans-serif }
.gui-own .top .ours { color: #7cc4ff } .gui-own .top .theirs { color: #ff8b78 }
.gui-own .card { position: absolute; left: 16px; bottom: 16px; width: 300px; padding: 12px 14px }
.gui-own .card h4 { margin: 0 0 6px; font-size: 18px; color: #fff }
.gui-own .card .bar { height: 10px; border-radius: 5px; background: #0b1118; border: 1px solid #27404f; overflow: hidden; margin: 6px 0 }
.gui-own .card .bar i { display: block; height: 100%; background: linear-gradient(90deg, #22c55e, #4fd1c5) }
.gui-own .card small { color: #93a8b8 }
.gui-own .orders { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; gap: 8px; padding: 8px }
.gui-own .orders button { pointer-events: auto; cursor: pointer; width: 74px; height: 64px; border-radius: 4px; border: 1px solid #2c5a66;
	background: #0e1a24; color: #dff; font: 600 12px 'Trebuchet MS', sans-serif; display: grid; place-items: center; gap: 2px }
.gui-own .orders button em { font-style: normal; font-size: 22px; color: #4fd1c5 }
.gui-own .orders button:hover { border-color: #4fd1c5; background: #12303a }
.gui-own .log { position: absolute; right: 16px; bottom: 16px; width: 260px; max-height: 180px; overflow: hidden; padding: 10px 12px;
	display: flex; flex-direction: column-reverse; gap: 3px; font-size: 12px }
.gui-own .log div { color: #b9cad6 } .gui-own .log div.foe { color: #ffb4a6 }
`

/** The card's words for what is selected: the first one's name and health, and how many more */
function cardOf(client: GameClientApi): string {
	const selection = client.ui.selection()
	if (!selection.length) return '<h4>Nothing selected</h4><small>Click a unit, or drag a box round several</small>'
	const first = selection[0]
	const share = first.health / Math.max(1, first.maxHealth)
	const stats = first.stats
		.slice(0, 3)
		.map((line) => `${line.label} ${line.value}`)
		.join(' · ')
	return `<h4>${first.name}${selection.length > 1 ? ` <small>and ${selection.length - 1} more</small>` : ''}</h4>
		<div class="bar"><i style="width:${share * 100}%"></i></div>
		<small>${Math.round(first.health)} / ${Math.round(first.maxHealth)} health${stats ? ` · ${stats}` : ''}</small>`
}

/** Hides the client's HUD and puts the game's own up; gives back what takes it down and shows the client's again */
export function ownInterface(client: GameClientApi): () => void {
	const showHud = client.hideHud()
	const root = document.createElement('div')
	root.className = 'gui-own'
	root.innerHTML = `<style>${STYLE}</style>
		<div class="top glass"><b>ELMBROOK GARRISON</b>
			<span>Yours <span class="num ours" data-ours>0</span></span>
			<span>Theirs <span class="num theirs" data-theirs>0</span></span>
			<span data-time>0:00</span></div>
		<div class="card glass" data-card></div>
		<div class="orders glass" data-orders></div>
		<div class="log glass" data-log><div>The armies stand ready.</div></div>`
	const removeLayer = client.addLayer(root, { under: 'hud' })
	const $ = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!

	/** The selected units of the player's own */
	const mine = () =>
		client.ui
			.selection()
			.filter((item) => item.own)
			.map((item) => item.id)
	const orders: [string, string, () => void][] = [
		['⚔', 'Charge', () => client.session.send(charge.make({}))],
		['■', 'Stop', () => client.session.send({ type: 'order', entities: mine(), order: { type: 'stop' } })],
		['⛨', 'Hold', () => client.session.send({ type: 'order', entities: mine(), order: { type: 'hold' } })],
		[
			'✺',
			'Gather',
			() => {
				const pose = client.camera.pose()
				client.session.send(gather.make({ at: { x: pose.x, z: pose.z } }))
			}
		],
		['↺', 'Again', () => client.session.send(resetCamp.make({}))]
	]
	for (const [glyph, label, run] of orders) {
		const button = document.createElement('button')
		button.type = 'button'
		button.innerHTML = `<em>${glyph}</em>${label}`
		button.onclick = run
		$('orders').append(button)
	}

	// the selection's card, drawn again as the HUD's state changes
	const stopCard = client.ui.watch(
		() => cardOf(client),
		(words) => ($('card').innerHTML = words),
		{ immediate: true }
	)

	// the numbers, the clock and the log, from the snapshot
	let known = new Map<number, { owner: number; name: string }>()
	const tick = () => {
		const { entities, tick } = client.session.snapshot()
		const alive = entities.filter((each) => each.health > 0)
		$('ours').textContent = String(alive.filter((each) => each.owner === PLAYER).length)
		$('theirs').textContent = String(alive.filter((each) => each.owner === ENEMY).length)
		const seconds = Math.floor(tick / client.session.tickRate)
		$('time').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
		const now = new Map(alive.map((each) => [each.id, { owner: each.owner, name: client.session.registry.unit(each.type)?.name ?? each.type }]))
		for (const [id, was] of known) {
			if (now.has(id)) continue
			const line = document.createElement('div')
			line.className = was.owner === PLAYER ? '' : 'foe'
			line.textContent = `${was.owner === PLAYER ? 'Your' : 'An enemy'} ${was.name.toLowerCase()} fell.`
			$('log').prepend(line)
			while ($('log').children.length > 9) $('log').lastElementChild!.remove()
		}
		known = now
	}
	tick()
	const timer = setInterval(tick, 300)
	return () => {
		clearInterval(timer)
		stopCard()
		removeLayer()
		showHud()
	}
}
