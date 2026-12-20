/**
 * The interface kit's looks: classes joined as picked, and no look that gives two classes for the same thing (two text
 * colours, two widths), which Tailwind would settle by its own order and not by which was meant
 */
import { describe, expect, it } from 'vitest'
import { classicTheme } from '#client/client/theme'
import * as kitClasses from '#client/ui/kit/classes'
import { faceButton } from '#client/ui/kit/classes'
import { badge, frame } from '#client/ui/hud/pieces/looks'
import { cn, type Styled, variants } from '#client/ui/kit/cn'

const colours = Object.keys(classicTheme).filter((name) => !['radius', 'typeface-display', 'typeface-text', 'motion'].includes(name))

/** What a class sets, when it is one that two of could fight over: a colour of text, border or background, or a width */
function group(name: string): string | undefined {
	const plain = name.replace(/^(hover|focus|focus-visible|disabled|placeholder):/, (prefix) => prefix)
	const [variant, utility] = plain.includes(':') ? [plain.slice(0, plain.lastIndexOf(':') + 1), plain.slice(plain.lastIndexOf(':') + 1)] : ['', plain]
	for (const kind of ['text', 'border', 'bg']) {
		const colour = utility.startsWith(`${kind}-`) ? utility.slice(kind.length + 1).replace(/!$/, '') : undefined
		if (colour && (colours.includes(colour) || colour === 'transparent' || colour.startsWith('[color-mix'))) return `${variant}${kind}-colour`
	}
	if (/^w-/.test(utility)) return `${variant}width`
	return undefined
}

describe('the interface kit', () => {
	it('joins what is there, and picks a look by its choices and defaults', () => {
		expect(cn('a', false, undefined, 'b', null, '')).toBe('a b')
		const look = variants({ base: 'x', variants: { size: { sm: 's', md: 'm' }, on: { true: 'yes', false: 'no' } }, defaults: { size: 'md' } })
		expect(look()).toBe('x m')
		expect(look({ size: 'sm', on: true, class: 'extra' })).toBe('x s yes extra')
		expect(look({ on: false })).toBe('x m no')
		expect(look.definition.variants.size.sm).toBe('s')
	})

	it('never gives two classes for the same thing, whatever is picked', () => {
		// the kit's, and the HUD's pieces'
		const classes = { ...kitClasses, frame, faceButton, badge }
		// (the looks with choices: a menu's title is one string)
		for (const [name, look] of (Object.entries(classes) as [string, Styled][]).filter(([, look]) => typeof look === 'function')) {
			const { variants: choices } = look.definition
			// every option of every choice, the others as their defaults
			const picks: Record<string, unknown>[] = [{}]
			for (const [choice, options] of Object.entries(choices)) {
				for (const option of Object.keys(options)) picks.push({ [choice]: option === 'true' ? true : option === 'false' ? false : option })
			}
			for (const picked of picks) {
				const seen = new Map<string, string>()
				for (const each of look(picked as Parameters<Styled>[0]).split(' ')) {
					const kind = group(each)
					if (!kind) continue
					expect(seen.get(kind), `${name}(${JSON.stringify(picked)}): ${seen.get(kind)} and ${each}`).toBeUndefined()
					seen.set(kind, each)
				}
			}
		}
	})
})
