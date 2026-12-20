/**
 * `@v12-engine/client/app`: an app of scenes. Menus, games, map editors and screens of a game's own, one shown at a time
 * (`startApp`), and scenes ready made for what many games have: a map of the editor played (`mapPlayScene`), a
 * campaign of missions with its menu and saves (`defineCampaign`), a game from what `launch` takes (`gameScene`), a scene that is only a cinematic (`cinematicScene`), the
 * settings before any game (`settingsScene`), a game joined on a server (`onlineScene`), games watched from other
 * pages (`watchScene`), and replays (`replayScene`, `replaysScene`).
 *
 * One game on a page needs none of it: that is `launch`, in `@v12-engine/client`
 */
export type { StartAppOptions, StartedApp } from './start'
export { startApp } from './start'
export type { FullscreenHost } from '#client/client/fullscreenHost'
export { App } from './App'
export { GameMount, LoadingMeter, LoadingPicture, LoadingScreen, LoadingText } from '#client/ui/GameMount.tsx'
export { ErrorScreen } from '#client/ui/ErrorScreen.tsx'
export { OutcomeScreen } from '#client/ui/hud/Outcome.tsx'
export { MenuScreen, playScene } from './Scene'
export type { Scenes } from './scenes'
export { createScenes, missingScenes } from './scenes'
export type {
	AppEditorScene,
	GameScene,
	GoTo,
	LazyScene,
	MenuChoice,
	MenuDef,
	MenuProps,
	MenuScene,
	Scene,
	SceneArgs,
	SceneContext,
	SceneEntry,
	SceneExit,
	SceneOpenContext,
	SceneKind,
	SceneRef,
	SceneShows,
	SceneTransition,
	SceneTransitionProps,
	SharedSceneArgs
} from './types'
export { sceneRef } from './types'
export { isLazyScene, lazyScene, sceneLoaded } from './lazy'
export { sceneKind } from './gameSceneShape'
export { asGameScene, isGameScene } from './gameSceneShape'
export { type AppShell, exitButton } from './exitButton'
export { menuScene } from './menuScene'
export type { MapPlayOptions } from './mapPlay'
export { mapPlayScene } from './mapPlay'
export type { GameSceneOptions } from './gameScene'
export { gameScene } from './gameScene'
export { type AppSceneChange, appScenes, type AppScenesOptions, sceneAsked } from './appScenes'
export { joinServer, serverScene, type ServerSceneOptions } from './serverScene'
export { cinematicScene, type CinematicSceneOptions, type CinematicSceneThen, playCinematicScene } from './cinematicScene'
export type { RandomMapSceneOptions } from './randomMapScene'
export { randomMapScene, RandomMapScreen } from './randomMapScene'
export type { SettingsSceneOptions } from './settingsScene'
export { settingsScene, SettingsScreen } from './settingsScene'
export type { CreditsSceneOptions, CreditsSection } from './creditsScene'
export { creditsScene, CreditsScreen } from './creditsScene'
export type { ProfileSceneOptions } from './profileScene'
export { profileScene, ProfileScreen } from './profileScene'
export { type SettingsLike, StoredSettings } from '#client/client/settings'
export type {
	CampaignDef,
	CampaignFromFile,
	CampaignMenuProps,
	CampaignMissionArgs,
	CampaignScenes,
	MissionCode,
	MissionContext,
	MissionDef
} from './campaign'
export { campaignFromFile, defineCampaign } from './campaign'
export { CampaignMenu } from './CampaignMenu'
// the screens between a campaign's missions, to wrap or to put one's own in the place of (`CampaignDef.screens`)
export { type BriefingProps, BriefingScreen, type DebriefProps, DebriefScreen } from './MissionScreens'
export { sharePanel, watchScene } from './watch'
// the views of the screens here, to wrap or to put one's own in the place of (their controllers are `@v12-engine/client`'s;
// the banners, the pause menu and its lists are the HUD's, `@v12-engine/client/hud`)
export { ReplayBar, type ReplayBarProps, type ReplaysProps, ReplaysScreen } from '#client/ui/screens/Replays.tsx'
export { SharePanel, type SharePanelProps, WatchWaiting, type WatchWaitingProps } from '#client/ui/screens/Share.tsx'
export { LobbyScreen, type LobbyProps } from '#client/ui/screens/Lobby.tsx'
export { Saves as SavesWindow } from '#client/ui/hud/Saves.tsx'
export { type OnlineArgs, onlineScene, type OnlineSceneOptions } from './online'
export { type ReplayArgs, replayScene, replaysScene, watchReplay } from './replay'
export { type FindGameArgs, findGameScene } from './findGame'
export { type FindGameProps, FindGameScreen } from '#client/ui/screens/FindGame.tsx'
