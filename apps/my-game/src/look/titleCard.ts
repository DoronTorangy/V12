import type { CutUiContent } from '@v12-engine/client'

/*
 * A title card (`book-two.md` §7: the design's _Title card:_ and _Title:_ lines): the cinematics' `ui` lane puts it up
 * over black (`{ ui: 'titleCard', props: { key, text } }`), the words in the game's serif, faded in slowly, held, and
 * faded out before the clip ends. _Year 8, the Red Harvest_; _BOOK III — THE PROTECTOR'S BALANCE_
 */

/** Black over the whole picture, the words in its middle */
const CARD =
	'position:absolute;inset:0;display:grid;place-content:center;background:#050506;pointer-events:none;' + 'opacity:0;transition:opacity 1.6s ease'
const WORDS =
	"font-family:var(--vg-typeface-display,'Alegreya'),'Cinzel',Georgia,serif;font-size:clamp(26px,4.2vw,54px);" +
	'letter-spacing:.14em;color:#e9d9b0;text-align:center;text-shadow:0 0 24px rgba(233,190,110,.25);padding:0 8%;' +
	'opacity:0;transform:translateY(6px);transition:opacity 2.2s ease .5s,transform 2.6s ease .5s'

export const titleCard: CutUiContent = {
	mount(element, { cut, props }) {
		const key = typeof props.key === 'string' ? props.key : undefined
		const said = key ? cut.dialog.words(key) : undefined
		const card = document.createElement('div')
		card.setAttribute('data-title-card', '')
		card.style.cssText = CARD
		const words = document.createElement('div')
		words.style.cssText = WORDS
		// a brass rule over the words and under them, as the look's ornaments are
		const rule = () => {
			const line = document.createElement('div')
			line.style.cssText =
				'height:2px;margin:18px auto;width:min(420px,50%);background:linear-gradient(90deg,transparent,#c9a14e 20%,#f3dc9a 50%,#c9a14e 80%,transparent)'
			return line
		}
		const text = document.createElement('div')
		text.textContent = said && said !== key ? said : String(props.text ?? '')
		words.append(rule(), text, rule())
		card.append(words)
		element.append(card)
		requestAnimationFrame(() => {
			card.style.opacity = '1'
			words.style.opacity = '1'
			words.style.transform = 'none'
		})
		// gone a second and a half before the clip is: the black stays, the words leave first
		const length = typeof props.for === 'number' ? props.for : 6
		const out = setTimeout(() => (words.style.opacity = '0'), Math.max(0, (length - 1.8) * 1000))
		return () => {
			clearTimeout(out)
			card.remove()
		}
	}
}
