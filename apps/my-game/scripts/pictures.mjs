#!/usr/bin/env node
/**
 * The campaign's placeholder pictures (`book-one.md` D11, `assets.md` §10): a flat card of a colour with the title on
 * it, for each chapter (1024×512) and each mission (512×256) of `src/campaign.json`, until painted ones come. Writes
 * `public/images/chapters/<id>.svg` and `public/images/missions/<id>.svg`, and the file's `picture` of each to them.
 * `node scripts/pictures.mjs`
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const file = join(project, 'src/campaign.json')
const campaign = JSON.parse(readFileSync(file, 'utf8'))

/** A card: a ground of a colour, a line of gold, the title, and its words under it */
const card = (
	width,
	height,
	ground,
	title,
	words = ''
) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
	<defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${ground}"/><stop offset="1" stop-color="#0d0f13"/></radialGradient></defs>
	<rect width="${width}" height="${height}" fill="url(#g)"/>
	<rect x="${width * 0.06}" y="${height * 0.5 + height * 0.12}" width="${width * 0.88}" height="2" fill="#c9a86a" opacity="0.7"/>
	<text x="${width / 2}" y="${height * 0.5}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${height * 0.13}" font-weight="bold" fill="#e8d2a0">${escape(title)}</text>
	<text x="${width / 2}" y="${height * 0.5 + height * 0.24}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${height * 0.055}" fill="#c9bfa8">${escape(words)}</text>
</svg>
`
function escape(text) {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** The missions' grounds: the sea's grey, the meadow's green, night, the hills */
const GROUNDS = ['#2d3c48', '#4a5a38', '#5a4a36', '#2e3a3c', '#3a1f1a', '#2c3540', '#33403a', '#3c4a40']

mkdirSync(join(project, 'public/images/chapters'), { recursive: true })
mkdirSync(join(project, 'public/images/missions'), { recursive: true })
for (const chapter of campaign.chapters ?? []) {
	writeFileSync(join(project, `public/images/chapters/${chapter.id}.svg`), card(1024, 512, '#4a3a26', chapter.name, 'The Warden of the Lowmarch'))
	chapter.picture = `chapters/${chapter.id}.svg`
}
campaign.missions.forEach((mission, i) => {
	writeFileSync(
		join(project, `public/images/missions/${mission.id}.svg`),
		card(512, 256, GROUNDS[i % GROUNDS.length], mission.name, mission.id.startsWith('b2') ? `Book II · ${i - 7}` : `Book I · ${i + 1}`)
	)
	mission.picture = `missions/${mission.id}.svg`
	if (mission.briefing && 'text' in mission.briefing) mission.briefing.picture = `missions/${mission.id}.svg`
})
writeFileSync(file, `${JSON.stringify(campaign, null, '\t')}\n`)
console.log(`${campaign.chapters?.length ?? 0} chapter and ${campaign.missions.length} mission pictures written, and named in campaign.json`)

// ---- the loading screens' pictures (`book-two.md` D19): a scene of each mission, larger, painted in shapes until art comes

/**
 * Each mission's scene: its sky from the top to the horizon, the land's layers from far to near (a height and a colour
 * each, rough as hills or flat as the Reclaimed), the sea before them or not, a light (the sun, the moon, a fire) and mist
 */
const SCENES = {
	'b1-firstship': {
		sky: ['#0d1118', '#2a3440'],
		light: { x: 0.72, y: 0.3, color: '#cfe0ff', size: 40 },
		land: [['#141a20', 0.58, 1]],
		sea: '#1a2630',
		storm: true
	},
	'b1-saltground': {
		sky: ['#6d7f93', '#e8c9a0'],
		light: { x: 0.25, y: 0.62, color: '#ffd9a0', size: 90 },
		land: [
			['#7d7f6c', 0.6, 0.3],
			['#5a5c4c', 0.7, 0.1]
		],
		sea: '#59707a',
		mist: true
	},
	'b1-herd': {
		sky: ['#4e5a74', '#e2a878'],
		light: { x: 0.8, y: 0.58, color: '#ffc27a', size: 80 },
		land: [
			['#5d5a68', 0.5, 1.4],
			['#58603a', 0.66, 0.4],
			['#3e4628', 0.8, 0.2]
		]
	},
	'b1-fever': {
		sky: ['#101826', '#3a4a5a'],
		light: { x: 0.5, y: 0.3, color: '#e8f0ff', size: 30 },
		land: [['#2a3038', 0.45, 2.6]],
		sea: '#1d2a33',
		mist: true,
		tower: true
	},
	'b1-fire': {
		sky: ['#07080c', '#2a1a14'],
		light: { x: 0.62, y: 0.6, color: '#ff8a3a', size: 140 },
		land: [
			['#171412', 0.62, 0.4],
			['#0e0c0b', 0.75, 0.2]
		],
		fire: true
	},
	'b1-gift': {
		sky: ['#2a3038', '#6a7480'],
		light: { x: 0.4, y: 0.35, color: '#e0e6ec', size: 50 },
		land: [
			['#4a5058', 0.6, 0.2],
			['#3a4048', 0.7, 0.1]
		],
		sea: '#2c3840',
		sleet: true
	},
	'b1-flood': {
		sky: ['#222a30', '#59656e'],
		light: { x: 0.3, y: 0.35, color: '#c8d4dc', size: 60 },
		land: [
			['#3c4436', 0.55, 1.2],
			['#2a3a40', 0.7, 0.05]
		],
		sea: '#3a4c52',
		storm: true
	},
	'b1-compact': {
		sky: ['#5a7a9a', '#f0d8a8'],
		light: { x: 0.5, y: 0.25, color: '#fff2d0', size: 100 },
		land: [
			['#6a7848', 0.6, 0.6],
			['#4a6070', 0.72, 0.05],
			['#56663a', 0.82, 0.2]
		]
	},
	'b2-fences': {
		sky: ['#5a7088', '#ead2a8'],
		light: { x: 0.72, y: 0.52, color: '#ffdca0', size: 90 },
		land: [
			['#6e7a52', 0.6, 0.3],
			['#8a9a5a', 0.72, 0.1]
		],
		posts: true
	},
	'b2-well': {
		sky: ['#6a7c90', '#e8d8b8'],
		light: { x: 0.3, y: 0.4, color: '#fff0d0', size: 70 },
		land: [
			['#5a5a48', 0.52, 1.2],
			['#6a7a4a', 0.66, 0.3]
		],
		mist: true
	},
	'b2-thirdship': {
		sky: ['#3a4452', '#9aa4ac'],
		light: { x: 0.6, y: 0.35, color: '#e8eef0', size: 50 },
		land: [['#2a3238', 0.62, 0.15]],
		sea: '#3a4a52',
		mist: true,
		ship: true
	},
	'b2-dykecut': {
		sky: ['#06080c', '#1c2430'],
		light: { x: 0.2, y: 0.25, color: '#dfe8ff', size: 26 },
		land: [['#1a1e22', 0.6, 0.05]],
		sea: '#121a20',
		torches: true
	},
	'b2-spire': {
		sky: ['#8a9aa8', '#f2dcc0'],
		light: { x: 0.35, y: 0.6, color: '#ffe0b0', size: 80 },
		land: [['#2a3036', 0.38, 3.2]],
		sea: '#7a8a8c',
		mist: true,
		tower: true
	},
	'b2-moot': {
		sky: ['#06060a', '#241820'],
		light: { x: 0.5, y: 0.42, color: '#ff9a40', size: 70 },
		land: [
			['#181418', 0.45, 2.2],
			['#100e10', 0.7, 0.6]
		],
		fires: true
	},
	'b2-harvest': {
		sky: ['#7a8ca8', '#ffd8a0'],
		light: { x: 0.2, y: 0.55, color: '#ffe2a8', size: 110 },
		land: [
			['#c8a050', 0.6, 0.15],
			['#a88a40', 0.7, 0.1]
		],
		sea: '#6a8494',
		tower: true
	},
	'b2-after': {
		sky: ['#4a4440', '#8a7a6a'],
		light: { x: 0.5, y: 0.3, color: '#d8c8b0', size: 40 },
		land: [
			['#2a2420', 0.6, 0.15],
			['#1a1614', 0.72, 0.1]
		],
		smoke: true
	},
	'b2-watch': {
		sky: ['#4a5060', '#c89a78'],
		light: { x: 0.78, y: 0.6, color: '#ffb880', size: 70 },
		land: [
			['#4a3e46', 0.55, 0.5],
			['#3a3628', 0.7, 0.2],
			['#2a2a20', 0.82, 0.1]
		],
		mist: true,
		smoke: true
	}
}

/** A ridge of land across the picture: from `y` (a share of the height) up and down by `rough` */
function ridge(width, height, y, rough, seed) {
	const points = []
	for (let i = 0; i <= 40; i++) {
		const x = (i / 40) * width
		const wave = Math.sin(i * 0.37 + seed) * 0.6 + Math.sin(i * 0.11 + seed * 2) * 0.4 + Math.sin(i * 1.3 + seed * 3) * 0.12
		points.push(`${x.toFixed(0)},${(height * y - wave * rough * 40).toFixed(0)}`)
	}
	return `M0,${height} L${points.join(' L')} L${width},${height} Z`
}

/** A mission's scene, 1600 by 900 */
function scene(id) {
	const s = SCENES[id] ?? SCENES['b1-saltground']
	const [W, H] = [1600, 900]
	const parts = []
	parts.push(`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.sky[0]}"/><stop offset="1" stop-color="${s.sky[1]}"/></linearGradient>
<radialGradient id="light" cx="${s.light.x}" cy="${s.light.y}" r="${s.light.size / 400}"><stop offset="0" stop-color="${s.light.color}" stop-opacity=".95"/><stop offset=".4" stop-color="${s.light.color}" stop-opacity=".35"/><stop offset="1" stop-color="${s.light.color}" stop-opacity="0"/></radialGradient>
<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#e8eef0" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="vignette" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/></radialGradient></defs>`)
	parts.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${H}" fill="url(#light)"/>`)
	if (s.storm) parts.push(`<path d="M1050,0 L1010,150 L1060,150 L990,330" stroke="#dfe8ff" stroke-width="4" fill="none" opacity=".8"/>`)
	s.land.forEach(([color, y, rough], i) => parts.push(`<path d="${ridge(W, H, y, rough, i * 1.7 + id.length)}" fill="${color}"/>`))
	if (s.tower)
		parts.push(
			`<path d="M${W * 0.62},${H * 0.62} L${W * 0.635},${H * 0.22} L${W * 0.645},${H * 0.18} L${W * 0.655},${H * 0.22} L${W * 0.67},${H * 0.62} Z" fill="#1c2026"/>`
		)
	if (s.sea)
		parts.push(
			`<rect y="${H * 0.7}" width="${W}" height="${H * 0.3}" fill="${s.sea}"/><rect y="${H * 0.7}" width="${W}" height="3" fill="#fff" opacity=".18"/>`
		)
	if (s.ship)
		parts.push(
			`<path d="M${W * 0.4},${H * 0.73} h160 l-20,26 h-120 z" fill="#14181c"/><path d="M${W * 0.4 + 70},${H * 0.73} v-120 l60,90 z" fill="#c8c0b0" opacity=".85"/>`
		)
	if (s.posts)
		for (let i = 0; i < 24; i++) parts.push(`<rect x="${120 + i * 60}" y="${H * 0.7 + (i % 2) * 4}" width="6" height="34" fill="#efe8da"/>`)
	if (s.fire || s.fires)
		for (const [x, y, r] of s.fires
			? [
					[0.5, 0.45, 60],
					[0.2, 0.68, 14],
					[0.32, 0.7, 12],
					[0.7, 0.69, 13],
					[0.84, 0.7, 12]
				]
			: [[0.62, 0.62, 90]])
			parts.push(
				`<circle cx="${W * x}" cy="${H * y}" r="${r}" fill="#ff9a3a" opacity=".55"/><circle cx="${W * x}" cy="${H * y}" r="${r * 0.45}" fill="#ffd27a"/>`
			)
	if (s.torches)
		for (let i = 0; i < 14; i++)
			parts.push(
				`<circle cx="${200 + i * 90}" cy="${H * 0.6 - (i % 3) * 3}" r="6" fill="#ffb04a"/><circle cx="${200 + i * 90}" cy="${H * 0.6}" r="18" fill="#ff8a2a" opacity=".25"/>`
			)
	if (s.smoke)
		for (let i = 0; i < 5; i++)
			parts.push(
				`<ellipse cx="${W * (0.3 + i * 0.12)}" cy="${H * (0.4 - i * 0.04)}" rx="${120 + i * 30}" ry="${50 + i * 10}" fill="#2a2420" opacity="${0.35 - i * 0.04}"/>`
			)
	if (s.mist) parts.push(`<rect y="${H * 0.5}" width="${W}" height="${H * 0.35}" fill="url(#mist)"/>`)
	if (s.sleet)
		for (let i = 0; i < 160; i++)
			parts.push(
				`<line x1="${(i * 97) % W}" y1="${(i * 53) % H}" x2="${((i * 97) % W) - 8}" y2="${((i * 53) % H) + 22}" stroke="#e8eef4" stroke-opacity=".5"/>`
			)
	parts.push(`<rect width="${W}" height="${H}" fill="url(#vignette)"/>`)
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">\n${parts.join('\n')}\n</svg>\n`
}

mkdirSync(join(project, 'public/images/loading'), { recursive: true })
for (const mission of campaign.missions) writeFileSync(join(project, `public/images/loading/${mission.id}.svg`), scene(mission.id))
console.log(`${campaign.missions.length} loading pictures written to public/images/loading`)
