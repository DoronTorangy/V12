import { isObject } from '@v12-engine/engine'
import { PIXELS_CAP, QUALITY_PRESETS, type QualityKnobs, type QualityLook, type QualityPreset } from './quality'
import { type Antialias, ANTIALIAS, antialiasOf } from './antialias'
import { defineViewFile } from './files/viewFile'

/*
 * A game's `quality.json` (master plan FH5): what the editor's Look panel writes of the graphics quality, next to the
 * code, laid over what the code says (`layQuality`) as `fx.json` is laid over the effects: the most pixels a
 * preset draws at its render resolution, and for each preset its resolution and how its edges are smoothed (the GPU's
 * samples, or a pass). What the file says wins over the code, field by field; the player's own settings win over both.
 */

/**
 * What a `quality.json` says of one preset: its render resolution, and how its edges are smoothed
 *
 * @beta
 */
export interface QualityFilePreset {
	/** A part of the screen's own pixels drawn, 0.25 to 1 */
	renderScale?: number
	/** How edges are smoothed: `off`, `fxaa`, `taa` or `msaa` (`Antialias`; a file from before the ways has true for `msaa`, false for `fxaa`) */
	antialias?: Antialias
}

/**
 * A game's `quality.json`: the most pixels a preset draws (`QualityLook.pixels`, 0 for no cap), and what each preset is
 * changed to
 *
 * @beta
 */
export interface QualityFile {
	/** A cap on the pixels a frame draws at any preset (`QualityLook.pixels`), 0 or none for no cap */
	pixels?: number
	/** What each preset is changed to, by preset: a file lists only the presets it changes */
	presets?: Partial<Record<QualityPreset, QualityFilePreset>>
}

/**
 * A game's `quality.json`, checked. Throws on what is wrong: a cap that is no number, a preset that is none, a
 * resolution outside 0.25 to 1
 *
 * @beta
 */
export function readQualityFile(data: unknown): QualityFile {
	if (!isObject(data)) throw new Error('quality.json is an object: pixels, and presets by name')
	const file: QualityFile = {}
	if (data.pixels !== undefined) {
		if (typeof data.pixels !== 'number' || !Number.isFinite(data.pixels) || data.pixels < 0)
			throw new Error('pixels is a number of pixels, 0 for no cap')
		file.pixels = Math.round(data.pixels)
	}
	if (data.presets !== undefined) {
		if (!isObject(data.presets)) throw new Error('presets is low, medium and high, each what it is changed to')
		const presets: QualityFile['presets'] = {}
		for (const [name, entry] of Object.entries(data.presets)) {
			if (!QUALITY_PRESETS.includes(name as QualityPreset)) throw new Error(`"${name}" is no preset: low, medium or high`)
			if (!isObject(entry)) throw new Error(`the preset ${name} is an object: renderScale, antialias`)
			const preset: QualityFilePreset = {}
			if (entry.renderScale !== undefined) {
				if (typeof entry.renderScale !== 'number' || entry.renderScale < 0.25 || entry.renderScale > 1)
					throw new Error(`the renderScale of ${name} is a number from 0.25 to 1`)
				preset.renderScale = entry.renderScale
			}
			if (entry.antialias !== undefined) {
				if (typeof entry.antialias !== 'boolean' && !ANTIALIAS.includes(entry.antialias as Antialias))
					throw new Error(`the antialias of ${name} is off, fxaa, taa or msaa`)
				preset.antialias = antialiasOf(entry.antialias)
			}
			presets[name as QualityPreset] = preset
		}
		file.presets = presets
	}
	return file
}

/**
 * A `quality.json` as its file has it: the cap, then the presets in their order, a tab in
 *
 * @internal
 */
export function qualityText(file: QualityFile): string {
	const out: QualityFile = {}
	if (file.pixels !== undefined) out.pixels = file.pixels
	if (file.presets) {
		out.presets = {}
		for (const name of QUALITY_PRESETS) if (file.presets[name]) out.presets[name] = file.presets[name]
	}
	return `${JSON.stringify(out, null, '\t')}\n`
}

/**
 * What a game says of the quality (`GameView.world.quality`) with its `quality.json` laid over it: the file's cap over the
 * code's, and for each preset the file's resolution and smoothing over what the code changes of it
 *
 * @beta
 */
export function layQuality(code: QualityLook = {}, file: QualityFile = {}): QualityLook {
	const out: QualityLook = { ...code }
	if (file.pixels !== undefined) out.pixels = file.pixels
	if (file.presets) {
		const presets: Partial<Record<QualityPreset, Partial<QualityKnobs>>> = { ...code.presets }
		for (const name of QUALITY_PRESETS) {
			const entry = file.presets[name]
			if (entry) presets[name] = { ...presets[name], ...entry }
		}
		out.presets = presets
	}
	return out
}

/**
 * A game's `quality.json`, laid over the view's `world.quality` (`layQuality`), put on at once in a game played
 *
 * @beta
 */
export const QUALITY_FILE = defineViewFile<QualityFile>({
	name: 'quality.json',
	read: readQualityFile,
	text: qualityText,
	fields: ['world'],
	lay: (code, file) => ({ world: { ...code.world, quality: layQuality(code.world?.quality, file) } }),
	game: (client, view) => client.quality.take(view.world?.quality ?? {})
})

/**
 * The cap a quality has, as a number: the game's, or the client's where it says nothing
 *
 * @beta
 */
export function pixelsCapOf(quality: QualityLook | undefined): number {
	return quality?.pixels ?? PIXELS_CAP
}
