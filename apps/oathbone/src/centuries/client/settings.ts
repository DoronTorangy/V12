/** The settings as the client lays them out, before a match and in one: what players look for, a page at a time */
import { hud } from '../../look/hud'

export const settingsLook = {
	...hud.settings,
	pages: [
		{ id: 'sound', label: 'Sound', settings: ['masterVolume', 'musicVolume', 'effectsVolume', 'voiceVolume', 'ambienceVolume'] },
		{ id: 'picture', label: 'Picture', settings: ['quality', 'blood', 'screenShake', 'healthBars', 'teamColors', 'showFps', 'showFrameTimes'] },
		{ id: 'play', label: 'Play', settings: ['scrollSpeed', 'edgeScroll', 'zoom', 'hints'] },
		{ id: 'reading', label: 'Reading', settings: ['subtitles', 'textSpeed', 'hudSize', 'motion', 'language'] }
	]
}
