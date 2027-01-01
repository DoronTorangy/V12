/**
 * What this mode draws over the field that is no unit's look: the line Maren holds, the line Josk aims along, and the lie
 * Whist tells on the other side's minimap
 */
import type { GameClientApi, GameFramePhase, MinimapLayer } from '@v12-engine/client'
import { snapshotOf } from '@v12-engine/engine'
import { breath } from '../heroes/josk'
import { gap, GAP } from '../heroes/maren'
import type { MatchTold } from '../report'

type Spot = { x: number; z: number }
const SVG = 'http://www.w3.org/2000/svg'
/** The drawn lines of each client, by what they are of */
const sheets = new WeakMap<HTMLElement, { svg: SVGSVGElement; lines: Map<string, SVGLineElement> }>()

function sheetOf(client: GameClientApi) {
	const layer = client.layers.world
	let sheet = sheets.get(layer)
	if (!sheet) {
		const svg = document.createElementNS(SVG, 'svg')
		svg.setAttribute('data-rc-lines', '')
		svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none'
		layer.append(svg)
		sheets.set(layer, (sheet = { svg, lines: new Map() }))
	}
	return sheet
}

/** The lines over the field this frame: each from one spot to another, in its colour */
export const linesPhase: GameFramePhase = {
	name: 'rc.lines',
	after: 'camera',
	run(_frame, client) {
		const { state } = client
		const wanted = new Map<string, { from: Spot; to: Spot; color: string; wide: number }>()
		for (const entity of state.entities.values()) {
			const line = snapshotOf(entity.state, gap)
			if (line) {
				const [x, z] = [line.dz * GAP.half, -line.dx * GAP.half]
				wanted.set(`gap${entity.id}`, {
					from: { x: line.x - x, z: line.z - z },
					to: { x: line.x + x, z: line.z + z },
					color: '#7fe0d0',
					wide: 5
				})
			}
			const aim = snapshotOf(entity.state, breath)
			const target = aim && state.entities.get(aim.target)
			if (target) wanted.set(`aim${entity.id}`, { from: entity.pos, to: target.pos, color: '#ff5140', wide: 2 })
		}
		if (!wanted.size && !sheets.has(client.layers.world)) return
		const { svg, lines } = sheetOf(client)
		for (const [id, line] of lines)
			if (!wanted.has(id)) {
				line.remove()
				lines.delete(id)
			}
		for (const [id, { from, to, color, wide }] of wanted) {
			let line = lines.get(id)
			if (!line) {
				line = document.createElementNS(SVG, 'line')
				line.setAttribute('stroke', color)
				line.setAttribute('stroke-width', String(wide))
				line.setAttribute('stroke-linecap', 'round')
				svg.append(line)
				lines.set(id, line)
			}
			const on = ({ x, z }: Spot) => client.project(x, client.session.terrain.heightAt(x, z) + 0.4, z)
			const [a, b] = [on(from), on(to)]
			line.style.display = a && b ? '' : 'none'
			if (!a || !b) continue
			line.setAttribute('x1', String(a.x))
			line.setAttribute('y1', String(a.y))
			line.setAttribute('x2', String(b.x))
			line.setAttribute('y2', String(b.y))
		}
	}
}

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
