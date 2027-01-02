/** The colours each hero's abilities are made in: their own stuff, so that who did what is read off a fight. A builder of a hero may change theirs here */
import { type Palette, hex } from 'folk/fx/parts'

const mixed = (color: string, to: number, share: number): string =>
	`#${hex(color)
		.map((part) =>
			Math.round((part * (1 - share) + to * share) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`
/** A palette out of its one colour */
export const paletteOf = (body: string): Palette => ({ deep: mixed(body, 0, 0.62), body, light: mixed(body, 1, 0.5), heart: mixed(body, 1, 0.9) })

export const PALETTES = {
	// the top: the sea and brass, drowned steel under a dead king's light, a dead reef, glaze over clay, the moon on cloth
	tidesworn: { deep: '#0d3f72', body: '#2391cf', light: '#8fe6ff', heart: '#f4fdff' },
	aldrec: { deep: '#123c46', body: '#3fa9a0', light: '#a8f0dc', heart: '#f2fff8' },
	reefpiker: { deep: '#7a2434', body: '#f0705a', light: '#ffc0a0', heart: '#fff4ea' },
	glazewarden: { deep: '#6a2a0c', body: '#e08a2c', light: '#ffd27a', heart: '#fff6dc' },
	veildancer: { deep: '#46307c', body: '#a48fd8', light: '#e8def6', heart: '#fffaf2' },
	// the jungle
	herdfather: { deep: '#2a4a1c', body: '#8ab84a', light: '#dcf0a0', heart: '#fbffe8' },
	cinderhart: { deep: '#a01c08', body: '#ff6414', light: '#ffc04a', heart: '#fff3c8' },
	silkreaver: { deep: '#5a0c24', body: '#e02c50', light: '#ff9ab0', heart: '#fff0f2' },
	thornmantle: { deep: '#1c4a34', body: '#58b070', light: '#c0f0b4', heart: '#f6ffee' },
	motherrend: { deep: '#3c0c10', body: '#b03a2c', light: '#f0a070', heart: '#fff0dc' },
	// the middle
	stormshepherd: { deep: '#2a3f9e', body: '#5a8cff', light: '#cfe2ff', heart: '#ffffff' },
	krakenbride: { deep: '#1c1050', body: '#5a4ad8', light: '#b0a0ff', heart: '#f2f0ff' },
	fusewick: { deep: '#a02008', body: '#ff7a1c', light: '#ffd05a', heart: '#fff6d4' },
	duskregent: { deep: '#4a1a80', body: '#b85ae0', light: '#f0b8ff', heart: '#fff4ff' },
	skarneth: { deep: '#24407a', body: '#86b4f4', light: '#d6e9ff', heart: '#ffffff' },
	// the bottom
	whalebane: { deep: '#1c4a5c', body: '#4aa8c0', light: '#b8ecf4', heart: '#f6ffff' },
	skyquiver: { deep: '#3a5a8a', body: '#8ac0f0', light: '#e0f2ff', heart: '#ffffff' },
	slagbarrel: { deep: '#8a1c08', body: '#ff5a1c', light: '#ffb05a', heart: '#fff0cc' },
	hawkflint: { deep: '#7a4a18', body: '#e0a850', light: '#ffe4a8', heart: '#fffbec' },
	spitejaw: { deep: '#3a4a0c', body: '#a8c02c', light: '#e8f08a', heart: '#fdffe0' },
	// the support
	glazemother: { deep: '#8a3a10', body: '#f0a040', light: '#ffdc98', heart: '#fff9e8' },
	palewing: { deep: '#504090', body: '#b8a8ec', light: '#eee6ff', heart: '#ffffff' },
	deepcaller: { deep: '#0c3a50', body: '#2cb0b8', light: '#a0f4e8', heart: '#f0fffc' },
	drumcaller: { deep: '#6a4a10', body: '#f0c040', light: '#fff0a0', heart: '#fffdec' },
	liarmouth: { deep: '#3a1c4a', body: '#9a5ac0', light: '#e0b0f0', heart: '#fff2ff' }
} satisfies Record<string, Palette>
export type HeroName = keyof typeof PALETTES

/** What is nobody's: items and vows, healing, gold */
export const gold: Palette = { deep: '#8a5a18', body: '#e8b040', light: '#ffe6a0', heart: '#fffdf0' }
export const mending: Palette = { deep: '#1c5a34', body: '#5ad07a', light: '#c4ffc8', heart: '#f8fff4' }
export const plain: Palette = { deep: '#4a5a6a', body: '#a8c0d4', light: '#e4f0fa', heart: '#ffffff' }
/** Blows and shots that hurt more than they should */
export const fierce: Palette = { deep: '#8a1408', body: '#ff4a20', light: '#ffc060', heart: '#fffae0' }
