/**
 * A renderer of one's own, a `LiteRendererFactory` under the view's `lite.renderers`, handed the renderer's kit (`LiteRenderKit`: shapes drawn
 * in copies, the state the screen knows, where each unit is drawn). A ring under every unit coloured by its
 * health, flaring at a blow, and a line from each attacker to what it attacks: the rings copies of one torus, the
 * lines copies of one thin bar stretched between the two (the kit has no lines a few pixels wide: these are as thick
 * near as far)
 */
import { box, type KitCopy, type KitRgb, type LiteRendererFactory, torus } from '@v12-engine/client/lite'
import { button, type ExampleLook, toggle } from '../../shell/look'
import { ENEMY } from '../common/units'
import { withRenderer } from '../common/drawn'
import { clash, lineUpAgain } from '../fx/blood'
import { aim } from '../fx/stage'

/** Whether the card shows what the renderer draws */
const shown = { rings: true, lines: true }

const GREEN: KitRgb = [0.2, 1, 0.35]
const YELLOW: KitRgb = [1, 0.85, 0.2]
const RED: KitRgb = [1, 0.15, 0.1]
const WHITE: KitRgb = [1, 1, 1]

const mix = (a: KitRgb, b: KitRgb, t: number): KitRgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** Green when whole, yellow at half, red near none */
const healthColor = (share: number): KitRgb => (share > 0.5 ? mix(YELLOW, GREEN, (share - 0.5) * 2) : mix(RED, YELLOW, share * 2))

/** Out of sight: where a copy not shown is put */
const AWAY = { x: 0, y: -1000, z: 0, scale: 0 }

const ringsAndLines: LiteRendererFactory = (kit) => {
	// unlit in their colours
	const ringShapes = kit.draw.shape('customFx.healthRing', () => torus({ diameter: 1.25, thickness: 0.07, tessellation: 32 }), { unlit: true })
	const barShapes = kit.draw.shape('customFx.threat', () => box({ width: 0.04, height: 0.04, depth: 1 }), { unlit: true, seenThrough: true })
	const rings = new Map<number, { copy: KitCopy; flare: number }>()
	const lines: { copy: KitCopy; from: number; to: number; age: number; colour: KitRgb }[] = []
	const ringOf = (id: number) => {
		let ring = rings.get(id)
		if (ring) return ring
		ring = { copy: ringShapes.add(AWAY), flare: 0 }
		rings.set(id, ring)
		return ring
	}
	/** Where a unit's line ends: over its head, so the line reads above the crowd */
	const middle = (id: number) => {
		const drawn = kit.drawn(id)
		return drawn && drawn.visible ? { x: drawn.x, y: drawn.y + 2.3, z: drawn.z } : undefined
	}
	/** A bar from one point to another */
	const stretch = (copy: KitCopy, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => {
		const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z]
		const flat = Math.hypot(dx, dz)
		copy.set({
			x: (a.x + b.x) / 2,
			y: (a.y + b.y) / 2,
			z: (a.z + b.z) / 2,
			yaw: Math.atan2(dx, dz),
			pitch: -Math.atan2(dy, flat),
			scale: [1, 1, Math.hypot(flat, dy)]
		})
	}
	return {
		sync(changes) {
			for (const event of changes.events) {
				// a blow: the ring of the struck flares
				if (event.type === 'damage') ringOf(event.id).flare = 1
				// an attack begun: a line from the attacker to its target, its side's colour
				if (event.type === 'attack' && event.target !== undefined) {
					const a = middle(event.id)
					const b = middle(event.target)
					if (!a || !b) continue
					const colour: KitRgb = kit.state.entities.get(event.id)?.owner === ENEMY ? [1, 0.35, 0.3] : [0.4, 0.8, 1]
					const copy = barShapes.add(AWAY, { colour })
					stretch(copy, a, b)
					lines.push({ copy, from: event.id, to: event.target, age: 0, colour })
				}
			}
			for (const gone of changes.removed) {
				rings.get(gone.id)?.copy.remove()
				rings.delete(gone.id)
			}
		},
		frame(_alpha, dt) {
			for (const entity of kit.state.entities.values()) {
				const drawn = kit.drawn(entity.id)
				const ring = ringOf(entity.id)
				const share = entity.health / Math.max(entity.maxHealth, 1)
				// a blow flares it white and wide, fading back in a third of a second
				ring.flare = Math.max(ring.flare - dt * 3, 0)
				if (!shown.rings || !drawn?.visible || entity.health <= 0) {
					ring.copy.set(AWAY)
					continue
				}
				ring.copy.set({ x: drawn.x, y: drawn.y + 0.05, z: drawn.z, scale: 1 + ring.flare * 0.35 })
				ring.copy.paint({ colour: mix(healthColor(share), WHITE, ring.flare) })
			}
			for (let i = lines.length - 1; i >= 0; i--) {
				const line = lines[i]!
				line.age += dt
				const a = middle(line.from)
				const b = middle(line.to)
				if (line.age > 0.8 || !a || !b) {
					line.copy.remove()
					lines.splice(i, 1)
					continue
				}
				if (shown.lines) stretch(line.copy, a, b)
				else line.copy.set(AWAY)
				line.copy.paint({ colour: line.colour, alpha: 1 - line.age / 0.8 })
			}
		},
		dispose() {
			for (const ring of rings.values()) ring.copy.remove()
			for (const line of lines) line.copy.remove()
			rings.clear()
			lines.length = 0
		}
	}
}

export const rendererLook: ExampleLook = {
	view: (view) => withRenderer(view, ringsAndLines),
	controls: [
		button(
			'Fight',
			(client) => client.session.send(clash.make({})),
			'Both sides go at each other: the rings redden as they are hurt, lines join each attacker to its target'
		),
		button('Line them up again', (client) => client.session.send(lineUpAgain.make({})), 'Everyone back in line, whole, their rings green again'),
		toggle(
			'Health rings',
			true,
			(_client, on) => (shown.rings = on),
			'The ring under each unit, green to red as it is hurt, flaring white at a blow'
		),
		toggle('Attack lines', true, (_client, on) => (shown.lines = on), 'A fading line from each attacker to what it attacks, as it strikes')
	],
	ready: (client) => {
		shown.rings = shown.lines = true
		aim(client, { x: 24, z: 24 }, 18, 0.8)
		const go = window.setTimeout(() => client.session.send(clash.make({})), 1200)
		return () => window.clearTimeout(go)
	}
}
