/**
 * What of the page lies over a film's picture (a line of dialog, a title card, what a cinematic mounts with `cut.ui`), as
 * a picture of its own. The bars, a fade and a flash are not here: the renderer draws those itself.
 *
 * A page may not read its own pixels, but it may draw an SVG picture with HTML in it. So the elements that show are
 * copied as they stand, with the page's styles, the fonts they use and their pictures put in the copy (nothing is
 * fetched by a picture), and that is drawn. It is made again only when something of it changed. What reads the pixels
 * under it (`backdrop-filter`, `mix-blend-mode` against the canvas) finds none here.
 */

/** Never in a film: how to skip it, what shows while a game loads, what the client says for itself */
const NOT_FILMED = ['[data-cinematic-frame]', '[data-loading]', '[data-toasts]', '[data-tooltip]', 'script', 'style', 'link']
/** The lines said, for a film without them */
const CAPTIONS = ['[data-subtitle]', '[data-dialog-layer]', '[data-hud-part="dialog"]']
/** The styles that may name a picture */
const PICTURED = ['background-image', 'mask-image', 'border-image-source', 'list-style-image'] as const

interface Fetched {
	element: Element
	/** The style that names it, or an image's own address */
	style?: string
	value: string
}

export class PageLayer {
	private readonly without: string
	private readonly watcher: MutationObserver
	private changed = true
	/** Whether what it shows moves by itself: a canvas, a video, an animation */
	private alive = false
	private last?: string
	private css?: { of: string; text: Promise<string> }
	private readonly files = new Map<string, Promise<string>>()

	constructor(
		/** The game's element, whose children lie over the picture */
		private readonly root: HTMLElement,
		private readonly width: number,
		private readonly height: number,
		/** Elements of it that are not the page's to add: the game's own canvases */
		private readonly beneath: ReadonlySet<Element>,
		captions: boolean
	) {
		this.without = [...NOT_FILMED, ...(captions ? [] : CAPTIONS)].join()
		this.watcher = new MutationObserver(() => (this.changed = true))
		this.watcher.observe(root, { subtree: true, childList: true, characterData: true, attributes: true })
		this.watcher.observe(document.documentElement, { attributes: true })
	}

	/**
	 * What lies over the picture as the page stands: copied now, drawn after. Undefined where it is as it was the last
	 * time, null where nothing lies there
	 */
	take(): Promise<OffscreenCanvas | null | undefined> | undefined {
		if (this.watcher.takeRecords().length) this.changed = true
		if (!this.changed && !this.alive) return undefined
		this.changed = false
		// (laid out now: a font first used by what just came up is asked for by that, and waited for in `draw`)
		void this.root.offsetWidth
		const moving = this.moving()
		this.alive = moving.size > 0
		const fetched: Fetched[] = []
		const shown = this.copy(this.root, moving, fetched)
		if (!shown) {
			const had = this.last !== ''
			this.last = ''
			return had ? Promise.resolve(null) : undefined
		}
		return this.draw(this.placed(shown), fetched)
	}

	dispose(): void {
		this.watcher.disconnect()
	}

	/** Which styles of which elements an animation has now: a copy has no animations, and is given where they are */
	private moving(): Map<Element, Set<string>> {
		const moving = new Map<Element, Set<string>>()
		for (const { effect } of document.getAnimations?.() ?? []) {
			if (!(effect instanceof KeyframeEffect) || !effect.target || effect.pseudoElement || !this.root.contains(effect.target)) continue
			const styles = moving.get(effect.target) ?? new Set()
			for (const frame of effect.getKeyframes())
				for (const name of Object.keys(frame))
					if (!['offset', 'computedOffset', 'easing', 'composite'].includes(name))
						styles.add(name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))
			moving.set(effect.target, styles)
		}
		return moving
	}

	/** An element that shows, and what of it does; none for one that shows nothing */
	private copy(from: Element, moving: Map<Element, Set<string>>, fetched: Fetched[]): Element | undefined {
		const own = from === this.root
		if (!own && (this.beneath.has(from) || from.matches(this.without))) return undefined
		const style = getComputedStyle(from)
		if (style.display === 'none' || style.opacity === '0') return undefined
		const copy = from.cloneNode(false) as Element
		const visible = style.visibility === 'visible'
		let shows = false
		if (!own && visible) {
			for (const name of PICTURED) {
				const value = style.getPropertyValue(name)
				if (!value || value === 'none') continue
				shows = true
				if (/url\("(?!data:)/.test(value)) fetched.push({ element: copy, style: name, value })
			}
			shows ||=
				!/^(transparent|rgba\(\d+, \d+, \d+, 0\))$/.test(style.backgroundColor) ||
				style.boxShadow !== 'none' ||
				['Top', 'Right', 'Bottom', 'Left'].some((side) => Number.parseFloat(style[`border${side}Width` as 'borderTopWidth']) > 0) ||
				['::before', '::after'].some((part) => !/^(none|normal|)$/.test(getComputedStyle(from, part).content))
		}
		if (from instanceof HTMLImageElement) {
			const at = from.currentSrc || from.src
			shows ||= visible && !!at
			copy.removeAttribute('srcset')
			copy.removeAttribute('loading')
			if (at && !at.startsWith('data:')) fetched.push({ element: copy, value: at })
		} else if (from instanceof HTMLCanvasElement || from instanceof HTMLVideoElement) {
			this.alive = true
			const still = pictureOf(from)
			if (!still) return undefined
			still.setAttribute('class', from.className)
			still.setAttribute('style', `${from.getAttribute('style') ?? ''};width:${style.width};height:${style.height}`)
			return visible ? still : undefined
		} else if (from instanceof SVGElement) {
			for (const child of from.childNodes) copy.append(child.cloneNode(true))
			return visible ? copy : undefined
		}
		for (const child of from.childNodes) {
			if (child.nodeType === Node.TEXT_NODE) {
				copy.append(child.cloneNode())
				shows ||= visible && !!child.nodeValue?.trim()
			} else if (child instanceof Element) {
				const inside = this.copy(child, moving, fetched)
				if (inside) copy.append(inside)
				shows ||= !!inside
			}
		}
		if (!shows) return undefined
		for (const name of moving.get(from) ?? []) (copy as HTMLElement).style.setProperty(name, style.getPropertyValue(name), 'important')
		return copy
	}

	/** The copy in the elements it stands in on the page, for the styles they hand down: each the whole picture, with nothing of its own drawn */
	private placed(shown: Element): Element {
		const fill =
			'position:absolute!important;inset:0!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;background:none!important;box-shadow:none!important;opacity:1!important;filter:none!important'
		const size = `width:${this.width}px!important;height:${this.height}px!important;max-width:none!important;max-height:none!important`
		const over = (element: Element) => element.setAttribute('style', `${element.getAttribute('style') ?? ''};${fill};${size}`)
		over(shown)
		let inner = shown
		for (let at = this.root.parentElement; at; at = at.parentElement) {
			const outer = at.cloneNode(false) as Element
			over(outer)
			outer.append(inner)
			inner = outer
		}
		return inner
	}

	private async draw(html: Element, fetched: readonly Fetched[]): Promise<OffscreenCanvas | undefined> {
		await Promise.all(
			fetched.map(async ({ element, style, value }) => {
				if (!style) return element.setAttribute('src', await this.file(value))
				;(element as HTMLElement).style.setProperty(style, await this.inlined(value), 'important')
			})
		)
		await document.fonts.ready
		const { width, height } = this
		const page = document.documentElement
		// (what the page's `:root` says is said of the picture's own root: it is given the same names)
		const named = [...page.attributes]
			.filter(({ name }) => name === 'class' || name === 'style' || name.startsWith('data-'))
			.map(({ name, value }) => `${name}="${escaped(value)}"`)
			.join(' ')
		// (a control character is none of XML's)
		const body = new XMLSerializer().serializeToString(html).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" ${named}><style><![CDATA[${await this.styles()}]]></style><foreignObject width="100%" height="100%">${body}</foreignObject></svg>`
		if (svg === this.last) return undefined
		this.last = svg
		const image = new Image(width, height)
		// (as a data address: a picture with HTML in it from anywhere else may not be read back)
		image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
		await image.decode()
		// (through a canvas: the card takes no picture with HTML in it straight from its element)
		const canvas = new OffscreenCanvas(width, height)
		canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
		return canvas
	}

	/** The page's styles as one text, with the fonts it has loaded; gathered again where a sheet or a font came */
	private styles(): Promise<string> {
		const sheets = [...document.styleSheets, ...document.adoptedStyleSheets]
		const of = `${sheets.length} ${[...document.fonts].filter(({ status }) => status === 'loaded').length}`
		if (this.css?.of !== of) this.css = { of, text: this.gathered(sheets) }
		return this.css.text
	}

	private async gathered(sheets: readonly CSSStyleSheet[]): Promise<string> {
		const fonts: CSSFontFaceRule[] = []
		const read = (sheet: CSSStyleSheet): string => {
			try {
				return [...sheet.cssRules]
					.map((rule) => {
						if (rule instanceof CSSImportRule) return rule.styleSheet ? read(rule.styleSheet) : ''
						if (rule instanceof CSSFontFaceRule) return (fonts.push(rule), '')
						return rule.cssText
					})
					.join('\n')
			} catch {
				// a sheet of another address keeps its rules to itself
				return ''
			}
		}
		const text = sheets.map(read).join('\n')
		const plain = (name: string) => name.replace(/["']/g, '')
		const loaded = [...document.fonts].filter(({ status }) => status === 'loaded')
		const faces = await Promise.all(
			fonts
				.filter(({ style }) =>
					loaded.some(
						(font) =>
							plain(font.family) === plain(style.getPropertyValue('font-family')) &&
							font.weight === (style.getPropertyValue('font-weight') || 'normal') &&
							font.style === (style.getPropertyValue('font-style') || 'normal') &&
							same(font.unicodeRange, style.getPropertyValue('unicode-range'))
					)
				)
				.map(({ cssText, parentStyleSheet }) => this.inlined(cssText, parentStyleSheet?.href ?? undefined))
		)
		// (what moves is given where it is: nothing in a still picture moves by itself)
		const still = '*,*::before,*::after{animation:none!important;transition:none!important}'
		return `${faces.join('\n')}\n${text}\n${still}`.replaceAll(']]>', '')
	}

	/** A style with the files it names put in it */
	private async inlined(value: string, base = document.baseURI): Promise<string> {
		const named = [...value.matchAll(/url\((["']?)(?!data:)([^"')]+)\1\)/g)]
		const files = await Promise.all(named.map(([, , at]) => this.file(new URL(at, base).href)))
		return named.reduce((text, [whole], i) => text.replace(whole, `url("${files[i]}")`), value)
	}

	/** A file as an address that holds it; an empty one where it is not to be had */
	private file(at: string): Promise<string> {
		let file = this.files.get(at)
		if (!file) {
			file = fetch(at)
				.then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
				.then(
					(blob) =>
						new Promise<string>((done, failed) => {
							const reader = new FileReader()
							reader.onload = () => done(reader.result as string)
							reader.onerror = () => failed(reader.error)
							reader.readAsDataURL(blob)
						})
				)
				.catch(() => 'data:,')
			this.files.set(at, file)
		}
		return file
	}
}

const escaped = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** Whether two unicode ranges are the same, however they are written */
function same(a: string, b: string): boolean {
	const bare = (range: string) =>
		range
			.toLowerCase()
			.replace(/\s|u\+/g, '')
			.split(',')
			.map((part) => part.replace(/\b0+(?=[0-9a-f])/g, ''))
			.join()
	return bare(a || 'U+0-10FFFF') === bare(b || 'U+0-10FFFF')
}

/** A canvas or a video as it stands, as a picture: none for an empty one, or one of another address */
function pictureOf(from: HTMLCanvasElement | HTMLVideoElement): HTMLImageElement | undefined {
	const [width, height] = from instanceof HTMLVideoElement ? [from.videoWidth, from.videoHeight] : [from.width, from.height]
	if (!width || !height) return undefined
	const still = document.createElement('canvas')
	still.width = width
	still.height = height
	try {
		still.getContext('2d')!.drawImage(from, 0, 0)
		const image = document.createElement('img')
		image.setAttribute('src', still.toDataURL())
		return image
	} catch {
		return undefined
	}
}
