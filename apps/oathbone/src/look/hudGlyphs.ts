/**
 * The small signs of the interface as pictures, in the place of the client's line drawings: what lies in the purse, the plates at the top and beside
 * the chart, what a tooltip counts, a unit's stats. They are painted beside the other icons (`packages/folk/public/images/icons`)
 */
import { registerGlyph } from '@v12-engine/client/hud'

const SIGNS = {
	resources: ['gold', 'lumber', 'supply'],
	hud: [
		...[
			'ping',
			'terrain',
			'allyColors',
			'formation',
			'chat',
			'sound',
			'muted',
			'settings',
			'allies',
			'fullscreen',
			'fullscreenOff',
			'idle',
			'save',
			'leave',
			'legend'
		],
		...['day', 'night', 'quickCast', 'objectives', 'mana', 'health', 'cooldown', 'range']
	],
	// what a unit is good at, beside its number
	stats: ['attackDamage', 'attackSpeed', 'attackRange', 'armor', 'magicResist', 'manaRegen', 'moveSpeed', 'sight']
}

/** Every sign's picture, by the name the client asks for it by */
export const signs: Record<string, string> = Object.fromEntries(
	Object.entries(SIGNS).flatMap(([kind, names]) => names.map((name) => [name, `/images/icons/${kind}/${name}.webp`]))
)

for (const [name, src] of Object.entries(signs))
	registerGlyph(name, (props) => {
		const picture = Object.assign(new Image(), { src, alt: '', draggable: false })
		// (a little larger than the drawing it stands for: a painted thing has an edge of its own)
		const size = Number(props.size ?? 20) * 1.3
		Object.assign(picture.style, { width: `${size}px`, height: `${size}px` })
		picture.className = `oathbone-sign ${props.class ?? ''}`
		return picture
	})
