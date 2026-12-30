/**
 * The pointer: a splinter of bone ground to a blade, its grip bound in leather, and what it turns to over what can be pressed, attacked,
 * aimed at, cast on, gathered and carried.
 *
 *	node art/ui/cursors.mjs [<sheet.png>]
 *
 * Writes `public/images/ui/cursors/<name>.png` and `<name>@2x.png`, 44 and 88 pixels a side; `src/look/cursors.css` says where each points.
 * A sheet, if asked for, shows them all large on light and on dark.
 */
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const OUT = fileURLToPath(new URL('../../public/images/ui/cursors/', import.meta.url))
const SIDE = 44

const INKS = `
<linearGradient id="lit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6de"/><stop offset=".55" stop-color="#dccda6"/><stop offset="1" stop-color="#a48d63"/></linearGradient>
<linearGradient id="shade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8946c"/><stop offset="1" stop-color="#57452c"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e4e7e6"/><stop offset=".5" stop-color="#9aa1a3"/><stop offset=".52" stop-color="#5d6568"/><stop offset="1" stop-color="#363c40"/></linearGradient>
<linearGradient id="iron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d8a86"/><stop offset=".45" stop-color="#4b4846"/><stop offset="1" stop-color="#1f1c1b"/></linearGradient>
<linearGradient id="leather" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7c4a2a"/><stop offset=".5" stop-color="#5a3119"/><stop offset="1" stop-color="#2a150a"/></linearGradient>
<linearGradient id="blood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d32a1c"/><stop offset="1" stop-color="#6d0d0a"/></linearGradient>
<radialGradient id="ember"><stop offset="0" stop-color="#fff0b8"/><stop offset=".35" stop-color="#ffa53c"/><stop offset=".75" stop-color="#c8390f"/><stop offset="1" stop-color="#c8390f" stop-opacity="0"/></radialGradient>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.6"/></filter>
<filter id="drop" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="1.6" dy="2.4" stdDeviation="1.7" flood-color="#000" flood-opacity=".7"/></filter>`

/** The bone blade, its point at 0 0 and its grip down from it */
const splinter = (blood = '') => `
<path d="M0 0 L13 34 L10 45 L5 47 L-5 47 L-10 45 L-13 34 Z" fill="none" stroke="#120b07" stroke-width="6" stroke-linejoin="round"/>
<path d="M0 0 L0 47 L-5 47 L-10 45 L-13 34 L-9 25 L-9.6 21 Z" fill="url(#lit)"/>
<path d="M0 0 L9 23 L8 27 L13 34 L10 45 L5 47 L0 47 Z" fill="url(#shade)"/>
<path d="M-7 33 L-3.4 21 M-3.6 42 L-2.4 31" stroke="#7f6b45" stroke-width="1.1" fill="none" stroke-linecap="round"/>
${blood}
<path d="M-5.5 46 L5.5 46 L5 74 L-5 74 Z" fill="url(#leather)" stroke="#120b07" stroke-width="3.4" stroke-linejoin="round"/>
<path d="M-5.4 52 L5.4 48.5 M-5.3 58.5 L5.3 55 M-5.2 65 L5.2 61.5 M-5.1 71.5 L5.1 68" stroke="#1d0d06" stroke-width="1.7"/>
<path d="M-12 43 Q0 49 12 43 L12.6 47.6 Q0 54 -12.6 47.6 Z" fill="url(#iron)" stroke="#120b07" stroke-width="2.6" stroke-linejoin="round"/>
<circle cx="0" cy="77" r="5.6" fill="url(#lit)" stroke="#120b07" stroke-width="3"/>`

const WET = `<path d="M0 0 L5.6 14.6 Q4.4 18 3.2 14.5 Q2.4 22 .9 21.6 Q-.6 21 -.8 15.8 Q-2.4 19.6 -3.4 17.4 Q-4 15.8 -5.9 13.2 Z" fill="url(#blood)"/>`

const held = (what) => `<g filter="url(#drop)"><g transform="translate(7 6) rotate(-33) scale(1.16)">${what}</g></g>`
const middle = (what) => `<g filter="url(#drop)"><g transform="translate(48 48)">${what}</g></g>`
const round = (count, what, from = 0) =>
	Array.from({ length: count }, (_, i) => `<g transform="rotate(${from + (i * 360) / count})">${what}</g>`).join('')

/** A tooth of bone that points at the middle, from `far` in to `near` */
const tooth = (near, far, half) => `
<path d="M0 ${-near} L${half} ${-far} L${-half} ${-far} Z" fill="none" stroke="#120b07" stroke-width="5" stroke-linejoin="round"/>
<path d="M0 ${-near} L${-half} ${-far} L0 ${-far} Z" fill="url(#lit)"/><path d="M0 ${-near} L${half} ${-far} L0 ${-far} Z" fill="url(#shade)"/>`

const sword = `
<path d="M0 -44 L5 -36 L4.4 14 L-4.4 14 L-5 -36 Z" fill="url(#steel)" stroke="#120b07" stroke-width="3" stroke-linejoin="round"/>
<path d="M0 -44 L5 -36 L4.8 -22 Q3 -17 2 -22 Q.6 -12 -.8 -20 Q-3 -16 -4.9 -27 L-5 -36 Z" fill="url(#blood)"/>
<path d="M-14 13 Q0 18 14 13 L14 18 Q0 23 -14 18 Z" fill="url(#iron)" stroke="#120b07" stroke-width="2.6"/>
<path d="M-3.6 20 L3.6 20 L3.4 35 L-3.4 35 Z" fill="url(#leather)" stroke="#120b07" stroke-width="2.6"/><circle cy="38" r="4.4" fill="url(#iron)" stroke="#120b07" stroke-width="2.6"/>`

const ring = (radius, ink, width = 5) =>
	`<circle r="${radius}" fill="none" stroke="#120b07" stroke-width="${width + 4}"/><circle r="${radius}" fill="none" stroke="${ink}" stroke-width="${width}"/>`

const CURSORS = {
	arrow: held(splinter(WET)),
	// the same blade in the same place, hot from the fire: something can be pressed
	press: held(
		`<path d="M0 0 L13 34 L10 45 L-10 45 L-13 34 Z" fill="#ff7a1c" stroke="#ff7a1c" stroke-width="9" stroke-linejoin="round" filter="url(#glow)"/>${splinter()}
		<path d="M0 0 L9.6 24 L4 33 L0 37 L-4 33 L-9.6 24 Z" fill="#ff8a2a" opacity=".55"/><path d="M0 0 L5 13 L0 20 L-5 13 Z" fill="#fff0b8"/>`
	),
	attack: middle(`<g transform="rotate(45)">${sword}</g><g transform="rotate(-45)">${sword}</g>`),
	target: middle(`${round(4, tooth(9, 40, 7.5))}${ring(27, '#7d756c', 3.6)}<circle r="3" fill="#d32a1c" stroke="#120b07" stroke-width="2"/>`),
	spell: middle(`${ring(31, '#5a5450', 5)}${round(6, tooth(17, 35, 5))}<circle r="17" fill="url(#ember)"/><circle r="3.4" fill="#fff6d8"/>`),
	gather: middle(`<g transform="rotate(42)"><path d="M-4 -30 L4 -30 L4.6 42 L-4.6 42 Z" fill="url(#leather)" stroke="#120b07" stroke-width="3"/>
		<path d="M-34 -12 Q-22 -34 0 -35 Q22 -34 34 -12 Q18 -23 0 -23 Q-18 -23 -34 -12 Z" fill="url(#steel)" stroke="#120b07" stroke-width="3.2" stroke-linejoin="round"/>
		<path d="M-6 -38 L6 -38 L6.6 -19 L-6.6 -19 Z" fill="url(#iron)" stroke="#120b07" stroke-width="2.6"/></g>`),
	// (carried: four teeth outward from a ring of iron)
	carry: middle(`${round(4, tooth(43, 24, 9))}${ring(13, '#7d756c', 5)}`)
}

const picture = (name, side) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="${side}" height="${side}" style="display:block"><defs>${INKS}</defs>${CURSORS[name]}</svg>`

const browser = await chromium.launch({ channel: 'chrome' })
for (const [times, tail] of [
	[1, ''],
	[2, '@2x']
]) {
	const page = await (await browser.newContext({ viewport: { width: SIDE, height: SIDE }, deviceScaleFactor: times })).newPage()
	for (const name of Object.keys(CURSORS)) {
		await page.setContent(`<body style="margin:0;background:none">${picture(name, SIDE)}</body>`)
		await page.screenshot({ path: `${OUT}${name}${tail}.png`, omitBackground: true })
	}
}
const sheet = process.argv[2]
if (sheet) {
	const page = await (await browser.newContext({ viewport: { width: 1190, height: 420 } })).newPage()
	const row = (side) =>
		Object.keys(CURSORS)
			.map((name) => `<div style="width:170px;display:grid;place-items:center">${picture(name, side)}</div>`)
			.join('')
	const band = (ink) => `<div style="display:flex;height:140px;align-items:center;background:${ink}">`
	await page.setContent(
		`<body style="margin:0">${band('#3b3a2c')}${row(130)}</div>${band('#8f8a68')}${row(SIDE)}</div>${band('#15100d')}${row(SIDE)}</div></body>`
	)
	await page.screenshot({ path: sheet })
}
await browser.close()
