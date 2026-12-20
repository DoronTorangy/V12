/**
 * Makes the package's groups of models out of the packs the developer gave, as they come: `glb/` holds the first lot
 * (poly.pizza's zips of GLBs, each unpacked into a folder of its own), `glb2/` the second (Quaternius's and
 * KayKit's zips, with their glTF folders; the Stylized Trees' FBX made GLB once into `glb2/trees`, by a script on
 * Babylon.js's FBX loader gone with Babylon: in git's history) and `glb3/` the third (KayKit's Dungeon Pack and
 * Skeletons):
 *
 *   node packages/assets/scripts/packs.mjs <packs>
 *
 * Each model is taken out of what it does not use (its normal maps too), its clips of the keys that add nothing, its pictures made 512
 * square at most and WebP (the nature kit's trees came with 2048 square PNGs, 3 MB a tree), its vertices quantized,
 * made the size the package's models are (a cell is a metre, as `PACKS` says each pack's scale), and named in lower
 * case (`Fantasy House-BH2XHWUNmF.glb` is `fantasy_house_2.glb`: the pack's variants by its ids, in their order;
 * `CommonTree_1.gltf` is `common_tree_1.glb`). A KayKit character takes its rig's clips, which come apart from it, and
 * then the characters of a rig keep them in one file beside them, which each names (`scripts/clips.mjs`).
 * Then `npm run index -w @v12-engine/assets` writes the manifest and the index again.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, getBounds, prune, quantize, resample, textureCompress, weld } from '@gltf-transform/functions'
import sharp from 'sharp'
import { shareClips } from './clips.mjs'

const QUATERNIUS = { author: 'Quaternius (quaternius.com)', licence: 'CC0-1.0' }
const KAYKIT = { author: 'Kay Lousberg (www.kaylousberg.com)', licence: 'CC0-1.0' }

const ADVENTURERS = 'glb2/KayKit_Adventurers_2.0_FREE/KayKit_Adventurers_2.0_FREE'
const ANIMATIONS = 'glb2/KayKit_Character_Animations_1.1/KayKit_Character_Animations_1.1'
/** The clips of KayKit's medium rig each adventurer takes: standing, dying, walking, fighting, shooting, casting, working */
const MEDIUM = ['General', 'MovementBasic', 'CombatMelee', 'CombatRanged', 'Tools'].map(
	(set) => `${ANIMATIONS}/Animations/gltf/Rig_Medium/Rig_Medium_${set}.glb`
)
const LARGE = ['General', 'MovementBasic', 'CombatMelee'].map((set) => `${ANIMATIONS}/Animations/gltf/Rig_Large/Rig_Large_${set}.glb`)
/** The skeletons' clips: the medium rig's, and its Special set, where the skeletons' own are */
const SKELETON = [...MEDIUM, `${ANIMATIONS}/Animations/gltf/Rig_Medium/Rig_Medium_Special.glb`]
const SKELETONS = 'glb3/KayKit_Skeletons_1.1_FREE/KayKit_Skeletons_1.1_FREE'
const DUNGEON = 'glb3/KayKit Dungeon Pack 1.0/Models'
/**
 * The clips a character takes of those sets: what a unit plays (standing, walking and running, hit and dying, each
 * kind of attack, casting, working). Each clip is copied for every unit that plays it, so not all 120 of the sets: the
 * whole of them is the `animations` group, for a game that wants another
 */
const CLIPS = new Set([
	...['Idle_A', 'Idle_B', 'Walking_A', 'Running_A', 'Running_B', 'Hit_A', 'Death_A', 'Death_A_Pose', 'Death_B', 'Spawn_Ground'],
	...['Interact', 'PickUp', 'Throw', 'Use_Item', 'Jump_Full_Short'],
	...['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_1H_Attack_Stab', 'Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice'],
	...['Melee_Dualwield_Attack_Chop', 'Melee_Unarmed_Attack_Punch_A', 'Melee_Block', 'Melee_Blocking'],
	...[
		'Ranged_1H_Shoot',
		'Ranged_2H_Shoot',
		'Ranged_Bow_Release',
		'Ranged_Magic_Shoot',
		'Ranged_Magic_Spellcasting',
		'Ranged_Magic_Spellcasting_Long'
	],
	...['Chop', 'Chopping', 'Pickaxe', 'Pickaxing', 'Hammer', 'Hammering', 'Dig', 'Digging'],
	// the skeletons' own
	...['Skeletons_Idle', 'Skeletons_Walking', 'Skeletons_Death', 'Skeletons_Awaken_Standing', 'Skeletons_Awaken_Floor', 'Skeletons_Taunt'],
	// the large rig's
	...['Melee_1H_Slash', 'Melee_1H_Stab', 'Melee_2H_Attack', 'Melee_2H_Slam', 'Melee_Unarmed_Punch', 'Melee_Unarmed_Smash']
])

/**
 * Each pack: the folder its models are in (under the folder of the unpacked packs: `glb/` for the first lot, `glb2/`
 * for the second), the group it makes, the scale that makes it the package's size, whether it is set on its origin
 * (`ground`: what is held or lies about, whose packs centre it on its middle), and how its files are named (`strip`,
 * a start of each name left out). `models` lists the files of a pack that is not a folder of them, with the clips
 * each takes from other files (a character of KayKit, whose animations come apart from it)
 */
const PACKS = [
	{
		folder: 'glb/Farm Buildings Bundle',
		id: 'farm',
		name: 'Farm',
		description: 'A farm: barns, a chicken coop, silos, a windmill and fences',
		credit: { ...QUATERNIUS, work: 'Farm Buildings Bundle', url: 'https://poly.pizza/bundle/Farm-Buildings-Bundle' },
		scale: 1
	},
	{
		folder: 'glb/Medieval Village Pack',
		id: 'village',
		name: 'Village',
		description: 'A medieval village: houses, an inn, a blacksmith, a mill, a stable, and what lies about it',
		credit: { ...QUATERNIUS, work: 'Medieval Village Pack', url: 'https://poly.pizza/bundle/Medieval-Village-Pack' },
		scale: 1.5
	},
	{
		folder: 'glb/Modular Dungeons Pack',
		id: 'dungeon',
		name: 'Dungeon',
		description: 'Halls of stone to build: walls, floors, arches, columns, and chests, torches and treasure',
		credit: { ...QUATERNIUS, work: 'Modular Dungeons Pack', url: 'https://poly.pizza/bundle/Modular-Dungeons-Pack' },
		scale: 1
	},
	{
		folder: 'glb2/Stylized Nature MegaKit[Standard]/glTF',
		id: 'forest',
		name: 'Forest',
		description: 'Stylized nature: common, pine, dead and twisted trees, bushes, flowers, grass, mushrooms, rocks and paths',
		credit: { ...QUATERNIUS, work: 'Stylized Nature MegaKit (Standard)', url: 'https://quaternius.com' },
		scale: 0.5,
		noVertexColors: true
	},
	{
		folder: 'glb2/trees',
		id: 'trees',
		name: 'Trees',
		description: 'Stylized trees: oaks, pines, columnar trees, swiggly trees and willows',
		credit: {
			author: 'Unknown: the Stylized Trees pack, as the developer gave it',
			licence: 'CC0-1.0',
			work: 'Stylized Trees',
			note: 'FBX made GLB by scripts/fbx.mjs. Its licence is not in the pack: CC0 as the developer said, to be checked'
		},
		strip: 'ST',
		// made in centimetres: an oak 20 m tall, made 6
		scale: 0.003
	},
	{
		folder: 'glb/Ultimate Fantasy RTS',
		id: 'rts',
		name: 'Fantasy RTS',
		description: 'A fantasy RTS in ages: town centres, barracks, archeries, temples, castles, walls, farms, mines, ports',
		credit: { ...QUATERNIUS, work: 'Ultimate Fantasy RTS', url: 'https://poly.pizza/bundle/Ultimate-Fantasy-RTS' },
		scale: 3
	},
	{
		folder: 'glb2/Fantasy Props MegaKit[Standard]/Exports/glTF',
		id: 'props',
		name: 'Props',
		description: 'What fills a house, a shop or a forge: furniture, barrels, crates, books, candles, potions, banners, tools',
		credit: { ...QUATERNIUS, work: 'Fantasy Props MegaKit (Standard)', url: 'https://quaternius.com' },
		scale: 1,
		noVertexColors: true
	},
	{
		folder: 'glb/Ultimate RPG Items Bundle',
		id: 'items',
		name: 'Items',
		description: 'What a hero carries and finds: armour, weapons, shields, potions, books, keys, coins, crowns',
		credit: { ...QUATERNIUS, work: 'Ultimate RPG Items Bundle', url: 'https://poly.pizza/bundle/Ultimate-RPG-Items-Bundle' },
		scale: 0.4,
		ground: true
	},
	{
		folder: 'glb/Weapons.undefined',
		id: 'weapons',
		name: 'Weapons',
		description: 'Blades to hold: axes, a cleaver, a dagger, a talwar, a trident, and a devil’s sword and axe',
		credit: { ...QUATERNIUS, work: 'Weapons', url: 'https://poly.pizza' },
		scale: 1.5,
		ground: true
	},
	{
		folder: 'glb2/KayKit_FantasyWeaponsBits_1.0_FREE/KayKit_FantasyWeaponsBits_1.0_FREE/Assets/gltf',
		id: 'weapon-bits',
		name: 'Weapon bits',
		description: 'Swords, axes, hammers, spears, a halberd, bows and arrows, staffs, a wand, shields and fist weapons',
		credit: { ...KAYKIT, work: 'KayKit Fantasy Weapons Bits 1.0', url: 'https://kaylousberg.com' },
		scale: 1
	},
	{
		folder: `${ADVENTURERS}/Assets/gltf`,
		id: 'gear',
		name: 'Adventurers’ gear',
		description: 'What the adventurers hold: swords, axes, a dagger, bows, crossbows, arrows, shields, a staff, a wand, spellbooks',
		credit: { ...KAYKIT, work: 'KayKit Adventurers 2.0', url: 'https://kaylousberg.com' },
		scale: 1
	},
	{
		folder: `${SKELETONS}/assets/gltf`,
		id: 'skeleton-gear',
		name: 'Skeletons’ gear',
		description: 'What the skeletons hold: a blade, an axe, a crossbow, a staff, shields, a quiver and arrows, broken and whole',
		credit: { ...KAYKIT, work: 'KayKit Skeletons 1.1', url: 'https://kaylousberg.com' },
		strip: 'Skeleton_',
		scale: 1
	},
	{
		folder: `${DUNGEON}/gltf`,
		also: [`${DUNGEON}/Characters/gltf`, `${DUNGEON}/Characters/gltf/extra heads`],
		id: 'dungeon-kit',
		name: 'Dungeon kit',
		description: 'KayKit’s dungeon: floors, walls, gates, stairs, scaffolds, furniture, chests, loot, weapons, and its four heroes (still)',
		credit: { ...KAYKIT, work: 'KayKit Dungeon Pack 1.0', url: 'https://kaylousberg.com' },
		scale: 1
	},
	{
		folder: 'glb2/KayKit_ResourceBits_1.0_FREE/KayKit_ResourceBits_1.0_FREE/Assets/gltf',
		id: 'resources',
		name: 'Resources',
		description: 'Gold, silver, copper and iron as nuggets and bars, wood, planks, stone, bricks, cloth, fuel, parts and pallets',
		credit: { ...KAYKIT, work: 'KayKit Resource Bits 1.0', url: 'https://kaylousberg.com' },
		scale: 1
	},
	{
		id: 'animations',
		name: 'Animations',
		description: 'KayKit’s clips for its characters, every set of the medium and large rigs: a game takes others from here',
		models: ['Medium', 'Large'].flatMap((rig) =>
			['General', 'MovementBasic', 'MovementAdvanced', 'CombatMelee', 'CombatRanged', 'Simulation', 'Special', 'Tools']
				.filter((set) => rig === 'Medium' || !['CombatRanged', 'Tools'].includes(set))
				.map((set) => ({ file: `${ANIMATIONS}/Animations/gltf/Rig_${rig}/Rig_${rig}_${set}.glb`, clips: [] }))
		),
		credits: [
			{
				files: ['models/animations/*.glb'],
				...KAYKIT,
				work: 'KayKit Character Animations 1.1',
				url: 'https://kaylousberg.com',
				note: 'The rigs as they come: a skeleton and its clips, to take onto a character of the same rig'
			}
		],
		scale: 1
	},
	{
		id: 'characters',
		name: 'Characters',
		description:
			'Adventurers and skeletons to play, with their clips: a knight, a barbarian, a mage, a ranger, two rogues, four skeletons, and mannequins',
		models: [
			...['Knight', 'Barbarian', 'Mage', 'Ranger', 'Rogue', 'Rogue_Hooded'].map((name) => ({
				file: `${ADVENTURERS}/Characters/gltf/${name}.glb`,
				clips: MEDIUM
			})),
			...['Skeleton_Minion', 'Skeleton_Warrior', 'Skeleton_Rogue', 'Skeleton_Mage'].map((name) => ({
				file: `${SKELETONS}/characters/gltf/${name}.glb`,
				clips: SKELETON
			})),
			{ file: `${ANIMATIONS}/Mannequin Character/characters/Mannequin_Medium.glb`, clips: MEDIUM },
			{ file: `${ANIMATIONS}/Mannequin Character/characters/Mannequin_Large.glb`, clips: LARGE },
			{
				file: 'glb2/Universal Animation Library[Standard]/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
				as: 'ual_mannequin',
				clips: []
			}
		],
		credits: [
			{
				files: ['models/characters/*.glb'],
				...KAYKIT,
				work: 'KayKit Adventurers 2.0, KayKit Skeletons 1.1, KayKit Character Animations 1.1',
				url: 'https://kaylousberg.com',
				note: "Each plays the clips a unit plays of its rig's sets (scripts/packs.mjs says which), which the characters of the medium rig keep in one file beside them (rig_medium_clips.glb, and the skeletons' own in rig_medium_skeleton_clips.glb: scripts/clips.mjs); every clip of the rig is in the animations group"
			},
			{
				files: ['models/characters/ual_mannequin.glb'],
				...QUATERNIUS,
				work: 'Universal Animation Library (Standard)',
				url: 'https://quaternius.com',
				note: 'A mannequin with its 43 clips, without root motion'
			}
		],
		scale: 1
	}
]

/** What the packs cut short or spelled wrong, as it is called here */
const WORDS = { smal: 'small', le: 'level', leve: 'level', seco: 'second_age', wodden: 'wooden' }

/** `Fantasy House` from `Fantasy House-BH2XHWUNmF.glb` */
const stemOf = (file) => file.replace(/(\.(glb|gltf))+$/i, '').replace(/-[A-Za-z0-9]{10}$/, '')
const plain = (stem) =>
	stem
		.replace(/([a-z0-9])([A-Z])/g, '$1_$2')
		.replace(/([a-zA-Z])(\d)/g, '$1_$2')
		.toLowerCase()
		.replace(/[’']/g, '')
		.split(/[^a-z0-9]+/)
		.filter(Boolean)
		.map((word) => WORDS[word] ?? word)
		.join('_')

/** The names of a pack's files: the plain one first, its variants after by the pack's ids (`pine`, `pine_2`…) */
export function namesOf(files, strip = '') {
	const byStem = new Map()
	for (const file of [...files].sort()) {
		const stem = stemOf(file)
		if (!byStem.has(stem)) byStem.set(stem, [])
		byStem.get(stem).push(file)
	}
	const names = new Map()
	for (const [stem, all] of byStem) {
		const name = plain(stem.startsWith(strip) ? stem.slice(strip.length) : stem)
		// the one with no id first
		all.sort(
			(a, b) =>
				(stemOf(a) === a.replace(/\.(glb|gltf)$/i, '') ? -1 : 0) - (stemOf(b) === b.replace(/\.(glb|gltf)$/i, '') ? -1 : 0) || a.localeCompare(b)
		)
		all.forEach((file, at) => names.set(file, at ? `${name}_${at + 1}` : name))
	}
	return names
}

/** Scales a model where it is rooted, and sets it on its origin when it is `ground` */
function resize(document, scale, ground) {
	for (const scene of document.getRoot().listScenes()) {
		for (const node of scene.listChildren()) {
			const [x, y, z] = node.getTranslation()
			const [sx, sy, sz] = node.getScale()
			node.setTranslation([x * scale, y * scale, z * scale]).setScale([sx * scale, sy * scale, sz * scale])
		}
		if (ground) {
			const { min } = getBounds(scene)
			for (const node of scene.listChildren()) {
				const [x, y, z] = node.getTranslation()
				node.setTranslation([x, y - min[1], z])
			}
		}
	}
}

/**
 * The clips of other files given to a model, by the names of the nodes they move (a KayKit character and its rig's
 * clips share a skeleton). A clip of a name it has already is left out (each set has its T-Pose)
 */
async function withClips(document, files) {
	const nodes = new Map(
		document
			.getRoot()
			.listNodes()
			.map((node) => [node.getName(), node])
	)
	const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer()
	const have = new Set(
		document
			.getRoot()
			.listAnimations()
			.map((clip) => clip.getName())
	)
	const copy = (accessor) =>
		document
			.createAccessor()
			.setType(accessor.getType())
			.setArray(accessor.getArray().slice())
			.setNormalized(accessor.getNormalized())
			.setBuffer(buffer)
	for (const file of files) {
		const rig = await io.read(file)
		for (const clip of rig.getRoot().listAnimations()) {
			if (have.has(clip.getName()) || !CLIPS.has(clip.getName())) continue
			have.add(clip.getName())
			const made = document.createAnimation(clip.getName())
			const samplers = new Map()
			for (const channel of clip.listChannels()) {
				const target = nodes.get(channel.getTargetNode()?.getName())
				if (!target) continue
				const sampler = channel.getSampler()
				let ours = samplers.get(sampler)
				if (!ours) {
					ours = document
						.createAnimationSampler()
						.setInterpolation(sampler.getInterpolation())
						.setInput(copy(sampler.getInput()))
						.setOutput(copy(sampler.getOutput()))
					made.addSampler(ours)
					samplers.set(sampler, ours)
				}
				made.addChannel(document.createAnimationChannel().setTargetNode(target).setTargetPath(channel.getTargetPath()).setSampler(ours))
			}
		}
	}
}

const from = process.argv[2]
if (!from) {
	console.error('usage: node scripts/packs.mjs <folder with glb/ and glb2/, the unpacked packs>')
	process.exit(1)
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger({ debug() {}, info() {}, warn() {}, error: console.error })
for (const pack of PACKS) {
	const group = join(import.meta.dirname, '../groups', pack.id)
	const out = join(group, 'models', pack.id)
	rmSync(out, { recursive: true, force: true })
	mkdirSync(out, { recursive: true })
	const models = pack.models
		? pack.models.map((model) => ({
				path: join(from, model.file),
				name: model.as ?? plain(stemOf(basename(model.file))),
				clips: model.clips.map((clip) => join(from, clip))
			}))
		: (() => {
				// a pack of several folders (a pack's models, and its characters beside them) is one list of their files
				const files = [pack.folder, ...(pack.also ?? [])].flatMap((folder) =>
					readdirSync(join(from, folder))
						.filter((file) => /\.(glb|gltf)$/i.test(file))
						.map((file) => ({ folder, file }))
				)
				const names = namesOf(
					files.map((each) => each.file),
					pack.strip
				)
				return files.map(({ folder, file }) => ({ path: join(from, folder, file), name: names.get(file), clips: [] }))
			})()
	let bytes = 0
	for (const model of models) {
		const document = await io.read(model.path)
		if (model.clips.length) await withClips(document, model.clips)
		// no normal maps: these models are low-poly and flat shaded, and a normal map with the vertex colours some have
		// asks more of a shader than WebGPU allows (16 inputs) once the client's own are added
		for (const material of document.getRoot().listMaterials()) material.setNormalTexture(null)
		// the MegaKits' vertex colours are masks for their makers' shaders (wind, gradients), not colours: drawn as colours
		// they darken the models, and are one more input than a shader on WebGPU has room for
		if (pack.noVertexColors)
			for (const primitive of document
				.getRoot()
				.listMeshes()
				.flatMap((mesh) => mesh.listPrimitives()))
				primitive.setAttribute('COLOR_0', null)
		resize(document, pack.scale, pack.ground)
		await document.transform(
			dedup(),
			prune(),
			weld(),
			// clips with the keys that add nothing taken out
			resample(),
			// positions, normals and the like in 16 bits or fewer (KHR_mesh_quantization, which Babylon reads): a third of the
			// size. Not a skinned model: its scale would go into its skin, and its size be read wrong
			...(document.getRoot().listSkins().length ? [] : [quantize()]),
			textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 })
		)
		const glb = await io.writeBinary(document)
		writeFileSync(join(out, `${model.name}.glb`), glb)
		bytes += glb.byteLength
	}
	// the clips the characters of a rig all have, in one file of their own beside them rather than in each
	if (pack.id === 'characters') for (const { before, bytes: after } of await shareClips(out)) bytes += after - (before ?? 0)
	const note = `Made with scripts/packs.mjs: pictures 512 square at most, WebP${pack.scale === 1 ? '' : `, ${pack.scale} times the pack's size`}${pack.ground ? ', set on its origin' : ''}`
	const credits = pack.credits ?? [{ files: [`models/${pack.id}/*.glb`], ...pack.credit, note: pack.credit.note ?? note }]
	writeFileSync(join(group, 'group.json'), `${JSON.stringify({ name: pack.name, description: pack.description, credits }, null, '\t')}\n`)
	console.log(`${pack.id}: ${models.length} models, ${(bytes / 1024 / 1024).toFixed(1)} MB`)
}
