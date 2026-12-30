/**
 * What a lane is made of: everything a lane of the client's own, or a game's, may use. The built-in lanes
 * (`lanes/*`) import from here and from nowhere else (a test of the repository holds them to it), so that a game's
 * lane has all a built-in has and no more is needed: the lane def and its registry, the cut and the stage as types,
 * the item types, the field checks, and the curves
 */
export { defineLane, groupFields, LaneRegistry } from './lanes'
export type {
	AnyLane,
	CinematicNames,
	LaneDef,
	LaneDrawContext,
	LaneMedia,
	LaneEditor,
	LaneField,
	LaneFieldKind,
	LaneInspectorProps,
	LaneRun,
	RawItem,
	Stop
} from './lanes'
export type { CutMediaSound, CutMusic, CutSound, SoundShape } from '#client/client/playedSound'
export type { Cut, Stage } from '#client/client/cinematic'
export type { CameraPose, CinematicPose } from '#client/client/RtsCamera'
export type { EaseRegistry } from './eases'
export type { OverlayBlend, ScreenBars, ScreenColor, ScreenState } from '#client/client/screenState'
export { DEFAULT_SCREEN, screenColor } from '#client/client/screenState'
export type { Clip, Condition, Key, LaneItem } from './def'
export { waitOn } from './waits'
export { filming } from '#client/client/film/filming'
export { holds, checkCondition } from './refs'
export type { CutUnit, CutWorld } from './worldWaits'
export { playCutFx } from './cutEffect'
export { FIGHT_OUTCOMES, readFight } from './fightDef'
export type { FightOutcome, UnitFight } from './fightDef'
export type { Fighting } from './unitFight'
/** The staging of a fight, loaded as the first one is staged: a cinematic with none never has it */
export const loadFight = () => import('./unitFight')

/**
 * Settles once the staging of a fight (`UnitDoing.fight`) is loaded: it is loaded as the first fight is staged, and
 * whatever runs a cinematic again from a moment (the editor's preview, as its world catches up) loads it ahead, so
 * that a fight's commands land on the same tick each time
 *
 * @beta
 */
export const fightsLoaded = (): Promise<void> => loadFight().then(() => undefined)
export type { ChoiceOption, Choosing } from './choice'
export type { CutUiLayer } from './cutUi'
export type { CutProp } from './cutWorld'
export type { StageVideoPlane, StageVideos, VideoPlaneFrame } from './videoPlane'
export type { CinematicPicture } from '#client/client/picture'
export { betweenLooks, PICTURE_NUMBERS } from './cutPicture'
export type { MapEnvironment } from '@v12-engine/engine'
export type { MapPictureLook } from '#client/client/maps/looks'
export type { CutInput, WaitFor, Waiting } from './waits'
export type { DialogLine, LineSide, QueuedLine } from '#client/client/dialog'
export { lineTime } from '#client/client/dialog'
export { ease } from '#client/client/viewTimers'
export type { Ease } from '#client/client/viewTimers'
export type { Rgb } from '#client/client/render/kit'
export type { InkLook } from '#client/client/looks'
export type { Vec2 } from '@v12-engine/engine'
export { Path } from '@v12-engine/engine'
