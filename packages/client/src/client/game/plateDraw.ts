import type { PlateSprites } from './plateSprites'
import type { DrawOp } from './unitHud'

/*
 * How a plate's shapes are drawn on a 2D context: the overlay's canvas (the plates drawn there, `render: 'canvas'`) and
 * Babylon GUI's texture (`render: 'gui'`) draw them the same way, from the same ops
 */

/** Pictures by their address: loaded once, drawn once they are. Kept for the page's life: a game's icons are few */
const images = new Map<string, HTMLImageElement>()

/** A picture by its address, loading the first time it is asked for */
export function imageOf(src: string): HTMLImageElement {
	let image = images.get(src)
	if (!image) {
		image = new Image()
		image.src = src
		images.set(src, image)
	}
	return image
}

/** The context's calls a plate's shapes use: the page's canvas and Babylon GUI's both have them */
export type PlateContext = Pick<
	CanvasRenderingContext2D,
	| 'fillStyle'
	| 'strokeStyle'
	| 'lineWidth'
	| 'lineCap'
	| 'font'
	| 'textAlign'
	| 'fillRect'
	| 'beginPath'
	| 'arc'
	| 'fill'
	| 'stroke'
	| 'strokeText'
	| 'fillText'
	| 'save'
	| 'restore'
	| 'clip'
	| 'drawImage'
	| 'moveTo'
	| 'closePath'
>

/**
 * Draws one of a plate's shapes: a rectangle, a circle, words with their outline, a picture (round or not), a sweep, an
 * arc, the game's own drawing. False for a picture not loaded yet (drawn once it is), true otherwise. The marks by side
 * and the `plate` ops (the context's alpha and scale) are the overlay's to draw. With `sprites` (the overlay's), words
 * and circles are copied from the pictures kept of them where there is one (`PlateSprites`), not drawn as paths again
 */
export function drawOp(c: PlateContext, op: DrawOp, sprites?: PlateSprites): boolean {
	switch (op.kind) {
		case 'rect':
			c.fillStyle = op.color
			c.fillRect(op.x, op.y, op.width, op.height)
			break
		case 'circle':
			if (sprites?.circle(c, op.radius, op.color, op.border, op.x, op.y)) break
			c.beginPath()
			c.arc(op.x, op.y, op.radius, 0, Math.PI * 2)
			c.fillStyle = op.color
			c.fill()
			if (op.border) {
				c.lineWidth = 1.5
				c.strokeStyle = op.border
				c.stroke()
			}
			break
		case 'text':
			if (sprites?.text(c, op.text, op.font, op.color, op.x, op.y)) break
			c.font = op.font
			c.textAlign = 'center'
			c.lineWidth = 3
			c.strokeStyle = 'rgba(0, 0, 0, 0.8)'
			c.strokeText(op.text, op.x, op.y)
			c.fillStyle = op.color
			c.fillText(op.text, op.x, op.y)
			break
		case 'image': {
			const image = imageOf(op.src)
			if (!image.complete || !image.naturalWidth) return false
			if (op.round) {
				c.save()
				c.beginPath()
				c.arc(op.x + op.size / 2, op.y + op.size / 2, op.size / 2, 0, Math.PI * 2)
				c.clip()
				c.drawImage(image, op.x, op.y, op.size, op.size)
				c.restore()
			} else c.drawImage(image, op.x, op.y, op.size, op.size)
			break
		}
		case 'sweep':
			if (op.fraction <= 0) break
			c.beginPath()
			c.moveTo(op.x, op.y)
			c.arc(op.x, op.y, op.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(op.fraction, 1))
			c.closePath()
			c.fillStyle = op.color
			c.fill()
			break
		case 'arc':
			c.beginPath()
			c.arc(op.x, op.y, op.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(op.fraction, 1))
			c.lineWidth = op.width
			c.lineCap = 'butt'
			c.strokeStyle = op.color
			c.stroke()
			c.lineCap = 'round'
			break
		case 'custom':
			c.save()
			op.draw(c as CanvasRenderingContext2D, op.entity, op.box)
			c.restore()
			break
	}
	return true
}
