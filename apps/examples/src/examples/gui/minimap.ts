/**
 * A minimap of the game's own, two ways:
 *
 * - In the client's place: the client's hidden (`client.hud.hide('minimap')`) and a widget of the game's own with a
 *   `mount`, drawing a canvas of its own every frame (the field, the units as dots in their side's colour, the frame
 *   of what the camera sees) and turning a click into a look at that spot
 * - Over the client's: a layer drawn on the client's own minimap (`client.hud.addMinimapLayer`), here the two camps'
 *   grounds and a ring pulsing round the knight
 */
import type { GameClientApi } from '@v12-engine/client'
import { PLAYER } from '../common/units'

/** The field's size in cells: the examples' field (`exampleField`) */
const SIZE = 48
/** The minimap's size in pixels */
const PIXELS = 220

/** The minimap of the game's own, in the place of the client's; gives back what takes it away */
export function ownMinimap(client: GameClientApi): () => void {
	// the client's minimap and its buttons hidden, and the game's own put over the map in the bottom left
	client.hud.hide('minimap')
	const remove = client.hud.widgets.add({
		id: 'gui.minimap',
		place: 'bottom-left',
		mount(element) {
			const canvas = document.createElement('canvas')
			canvas.width = canvas.height = PIXELS * devicePixelRatio
			canvas.style.cssText = `width:${PIXELS}px;height:${PIXELS}px;border-radius:50%;cursor:crosshair;pointer-events:auto;display:block;
				box-shadow:0 0 0 3px #0e1118,0 0 0 5px #c9a35a,0 8px 20px rgba(0,0,0,.6)`
			element.append(canvas)
			const context = canvas.getContext('2d')!
			const scale = canvas.width / SIZE
			// north up: the map's z grows up the minimap
			const toMap = (x: number, z: number) => ({ x: x * scale, y: canvas.height - z * scale })

			let frame = 0
			const draw = () => {
				frame = requestAnimationFrame(draw)
				const { width, height } = canvas
				context.save()
				context.clearRect(0, 0, width, height)
				// round, like a radar
				context.beginPath()
				context.arc(width / 2, height / 2, width / 2, 0, Math.PI * 2)
				context.clip()
				const ground = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2)
				ground.addColorStop(0, '#3d6b2e')
				ground.addColorStop(1, '#1d3418')
				context.fillStyle = ground
				context.fillRect(0, 0, width, height)
				// a grid every 8 cells
				context.strokeStyle = 'rgba(255,255,255,.07)'
				context.lineWidth = 1
				for (let cell = 8; cell < SIZE; cell += 8) {
					context.beginPath()
					context.moveTo(cell * scale, 0)
					context.lineTo(cell * scale, height)
					context.moveTo(0, cell * scale)
					context.lineTo(width, cell * scale)
					context.stroke()
				}
				// the units: a dot each, bigger for the knights
				for (const unit of client.session.snapshot().entities) {
					if (unit.health <= 0) continue
					const at = toMap(unit.x, unit.z)
					context.fillStyle = unit.owner === PLAYER ? '#5fb0ff' : '#ff5a44'
					context.beginPath()
					context.arc(at.x, at.y, (unit.type === 'knight' ? 4.5 : 2.6) * devicePixelRatio, 0, Math.PI * 2)
					context.fill()
				}
				// what the camera sees, near enough: a box round where it looks, as wide as it is far away
				const pose = client.camera.pose()
				const half = pose.distance * 0.62
				const corner = toMap(pose.x - half, pose.z + half * 0.6)
				context.strokeStyle = '#fff'
				context.lineWidth = 1.5 * devicePixelRatio
				context.strokeRect(corner.x, corner.y, half * 2 * scale, half * 1.2 * scale)
				context.restore()
			}
			draw()

			// a click: the camera looks there
			canvas.onpointerdown = (event) => {
				const box = canvas.getBoundingClientRect()
				const x = ((event.clientX - box.left) / box.width) * SIZE
				const z = (1 - (event.clientY - box.top) / box.height) * SIZE
				client.camera.lookAt({ x, z }, { seconds: 0.4 })
			}
			return () => {
				cancelAnimationFrame(frame)
				canvas.remove()
			}
		}
	})
	return () => {
		remove()
		client.hud.hide('minimap', false)
	}
}

/** A layer on the client's own minimap: the camps' grounds, and a ring round the knight; gives back what takes it away */
export function minimapLayer(client: GameClientApi): () => void {
	return client.hud.addMinimapLayer({
		id: 'gui.camps',
		at: 'units',
		draw: (context, frame) => {
			const zone = (x: number, z: number, color: string) => {
				const at = frame.toMap(x, z)
				context.fillStyle = color
				context.beginPath()
				context.ellipse(at.x, at.y, 8 * frame.scale.x, 6 * frame.scale.y, 0, 0, Math.PI * 2)
				context.fill()
			}
			zone(24, 16, 'rgba(80,160,255,.28)')
			zone(24, 32, 'rgba(255,80,60,.28)')
			const hero = frame.client.session.snapshot().entities.find((each) => each.name === 'hero')
			if (!hero) return
			const at = frame.toMap(hero.x, hero.z)
			const pulse = (frame.now / 1000) % 1
			context.strokeStyle = `rgba(255,220,90,${1 - pulse})`
			context.lineWidth = 2
			context.beginPath()
			context.arc(at.x, at.y, (3 + pulse * 6) * frame.scale.x, 0, Math.PI * 2)
			context.stroke()
		}
	})
}
