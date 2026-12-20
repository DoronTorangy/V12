import type { CutUiContent } from '@v12-engine/client'

/*
 * A page of the Ledger (`campaign.md` Part 4, "Every Aldaren intro opens on a page of the Ledger in Edrin's hand"): the
 * cinematics' `ui` lane puts it up for a page's line (`{ ui: 'ledgerPage', props: { key, text } }`), a sheet of parchment
 * over the picture with the line in a hand, faded in and out. The words are the line's message (`key`), in the player's
 * language with the cinematic's params in it (`{recovered}`), or its `text`. A long page scrolls (`props.scroll`: the
 * seconds it takes to pass, II.8's ninety names): the sheet stays, the writing on it rises past
 */

/** The page's look: parchment, a dark ink, a hand that is not the HUD's */
const PAGE =
	'position:absolute;left:50%;top:46%;transform:translate(-50%,-50%) rotate(-1.2deg);width:min(640px,78%);padding:16px 26px 14px;' +
	// the look's parchment, its worn edge (`look/ui/warden.css`, `public/images/ui/parchment.svg`)
	"border-style:solid;border-width:22px;border-image:url('/images/ui/parchment.svg') 40 fill stretch;color:#3a2a18;" +
	'filter:drop-shadow(0 18px 40px rgba(0,0,0,.6));' +
	"font-family:'Segoe Script','Snell Roundhand','Apple Chancery','URW Chancery L',cursive;font-size:22px;line-height:1.45;" +
	'opacity:0;transition:opacity .9s ease;pointer-events:none;white-space:pre-wrap'
/** A page that scrolls: a window on the writing, its top and bottom fading into the parchment */
const WINDOW = 'max-height:min(52vh,420px);overflow:hidden;mask-image:linear-gradient(transparent,#000 12%,#000 88%,transparent)'

export const ledgerPage: CutUiContent = {
	mount(element, { cut, props }) {
		const key = typeof props.key === 'string' ? props.key : undefined
		// the cinematic's params that a message can say: numbers and words
		const params = Object.fromEntries(
			Object.entries(cut.params).filter(([, value]) => typeof value === 'number' || typeof value === 'string')
		) as Record<string, string | number>
		const words = key ? cut.dialog.words({ key, params }) : undefined
		const page = document.createElement('div')
		page.setAttribute('data-ledger-page', '')
		page.style.cssText = PAGE
		const text = words && words !== key ? words : String(props.text ?? '')
		const scroll = typeof props.scroll === 'number' ? props.scroll : 0
		if (scroll > 0) {
			const view = document.createElement('div')
			view.style.cssText = WINDOW
			const writing = document.createElement('div')
			writing.textContent = text
			writing.style.cssText = `transform:translateY(${Math.round(420 * 0.7)}px);transition:transform ${scroll - 2}s linear 1s`
			view.append(writing)
			page.append(view)
			// it rises until its last line is in the middle of the window
			requestAnimationFrame(() => (writing.style.transform = `translateY(-${Math.max(0, writing.scrollHeight - 300)}px)`))
		} else page.textContent = text
		element.append(page)
		requestAnimationFrame(() => (page.style.opacity = '1'))
		return () => page.remove()
	}
}
