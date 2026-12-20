/**
 * A part of the HUD in plain HTML: no framework, an element the HUD gives (`HudWidgetDef.mount`) and the part fills,
 * keeps up to date and empties again when it is taken away. A roster of the player's army: a row a unit, its health
 * as a bar, the selected ones lit. A click on a row selects the unit and looks at it. What it shows it reads from the
 * snapshot (the units) and from the HUD's own state (`client.ui.watch(() => client.ui.selection(), …)`)
 */
import type { GameClientApi, HudWidgetDef } from '@v12-engine/client'

const STYLE = `
.gui-roster { pointer-events: auto; width: 230px; padding: 10px 10px 8px; border-radius: 8px; background: rgba(12, 14, 20, 0.88);
	border: 1px solid #3c4252; color: #e8e2d0; font: 13px/1.2 system-ui, sans-serif; box-shadow: 0 6px 18px rgba(0,0,0,.45) }
.gui-roster h3 { margin: 0 0 2px; font: 600 15px system-ui, sans-serif; color: #f2d58a }
.gui-roster small { display: block; margin-bottom: 8px; color: #8a8f9c; font-size: 11px }
.gui-roster ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; max-height: 360px; overflow: auto }
.gui-roster li { display: grid; grid-template-columns: 1fr 70px; gap: 8px; align-items: center; padding: 4px 6px; border-radius: 5px; cursor: pointer }
.gui-roster li:hover { background: #262b38 }
.gui-roster li.picked { background: #33405e; box-shadow: inset 0 0 0 1px #6f8fd6 }
.gui-roster .bar { height: 6px; border-radius: 3px; background: #1b1d24; overflow: hidden }
.gui-roster .bar i { display: block; height: 100%; background: linear-gradient(90deg, #3fae5a, #7fdc6e) }
.gui-roster li.low .bar i { background: linear-gradient(90deg, #c0392b, #e67e22) }
`

/** The roster as a part of the HUD: on the left over the map */
export function rosterPart(client: GameClientApi): HudWidgetDef {
	return {
		id: 'gui.roster',
		place: 'left',
		mount(element) {
			const style = document.createElement('style')
			style.textContent = STYLE
			const panel = document.createElement('div')
			panel.className = 'gui-roster'
			panel.innerHTML = '<h3>Roster</h3><small>Plain HTML: a click selects and looks</small><ol></ol>'
			const list = panel.querySelector('ol')!
			element.append(style, panel)

			/** The rows by unit, made as units come and taken away as they go */
			const rows = new Map<number, { row: HTMLLIElement; fill: HTMLElement }>()
			let picked = new Set<number>()

			const draw = () => {
				const mine = client.session.snapshot().entities.filter((each) => each.owner === client.session.playerId && each.health > 0)
				const seen = new Set<number>()
				for (const unit of mine) {
					seen.add(unit.id)
					let shown = rows.get(unit.id)
					if (!shown) {
						const row = document.createElement('li')
						const name = document.createElement('span')
						name.textContent = unit.name === 'hero' ? 'Sir Aldwin' : (client.session.registry.unit(unit.type)?.name ?? unit.type)
						const bar = document.createElement('div')
						bar.className = 'bar'
						const fill = document.createElement('i')
						bar.append(fill)
						row.append(name, bar)
						row.onclick = () => {
							client.controller.select([unit.id])
							const now = client.session.snapshot().entities.find((each) => each.id === unit.id)
							if (now) client.camera.lookAt({ x: now.x, z: now.z }, { seconds: 0.5 })
						}
						list.append(row)
						shown = { row, fill }
						rows.set(unit.id, shown)
					}
					const share = unit.health / Math.max(1, unit.maxHealth ?? unit.health)
					shown.fill.style.width = `${share * 100}%`
					shown.row.classList.toggle('low', share < 0.35)
					shown.row.classList.toggle('picked', picked.has(unit.id))
				}
				for (const [id, shown] of rows) {
					if (seen.has(id)) continue
					shown.row.remove()
					rows.delete(id)
				}
			}

			// the health from the snapshot, four times a second; the selection as the HUD's state changes
			draw()
			const timer = setInterval(draw, 250)
			const stop = client.ui.watch(
				() => client.ui.selection(),
				(selection) => {
					picked = new Set(selection.map((item) => item.id))
					draw()
				}
			)
			return () => {
				clearInterval(timer)
				stop()
				panel.remove()
				style.remove()
			}
		}
	}
}
