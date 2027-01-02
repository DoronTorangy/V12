/** The settings as the client lays them out, before a match and in one: what players look for, a page at a time */
import type { HudClient } from '@v12-engine/client'
import { createComponent } from 'solid-js'
import { hud } from '../../look/hud'
import { PadHelp } from '../look/padHelp'

export const settingsLook = {
	...hud.settings,
	// (twice as many on a fast screen are twice the heat: a laptop slows itself down after some minutes of it)
	change: { maxFps: { default: '60' } },
	pages: [
		{ id: 'sound', label: 'Sound', settings: ['masterVolume', 'musicVolume', 'effectsVolume', 'voiceVolume', 'ambienceVolume'] },
		{
			id: 'picture',
			label: 'Picture',
			settings: ['quality', 'maxFps', 'blood', 'screenShake', 'healthBars', 'teamColors', 'showFps', 'showFrameTimes']
		},
		{ id: 'play', label: 'Play', settings: ['scrollSpeed', 'edgeScroll', 'zoom', 'hints'] },
		{
			id: 'controller',
			label: 'Controller',
			settings: ['padSigns', 'padShakes'],
			below: (client?: HudClient) => createComponent(PadHelp, client ? { client } : {})
		},
		{ id: 'reading', label: 'Reading', settings: ['subtitles', 'textSpeed', 'hudSize', 'motion', 'language'] }
	]
}
