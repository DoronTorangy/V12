/*
 * Controllers: what a screen knows and what can be done on it, with no element in it. A screen is a controller and
 * a view that draws it. The client's views are made with the kit (`packages/client/src/ui`); a game puts its own in
 * the place of one (a component, or an element it draws into: `Own`) and keeps the controller, so that replacing how a
 * screen looks never means writing again what it does.
 *
 * The same for every one of them:
 * - made by a function (`createSaves`, `createReplays`…) from what it works on, and from nothing of the page
 * - **what it knows** is read by calling it (`saves.list()`, `replays.said()`): these are signals, so a Solid
 *   component that reads one follows it, and any other code follows one with the client's `watch`
 * - **what can be done** is a method, which gives a promise where it takes time, and says how it went in the
 *   controller's own words (`said()`), not by throwing
 * - `dispose()` where it holds on to something (a timer, a connection)
 *
 * Nothing here loads a component: `@v12-engine/client` gives them out where there is no page too.
 */
export {
	browserCampaigns,
	CAMPAIGN_DIFFICULTIES,
	type CampaignChapter,
	campaignDifficulty,
	type CampaignController,
	type CampaignControllerOptions,
	type CampaignMissionInfo,
	type CampaignStore,
	createCampaign
} from './campaign'
export { createReplayPlayback, createReplays, type ReplayPlayback, type ReplaysController, REPLAY_SPEEDS } from './replays'
export { createGameList, type GameListController, gamesAddress, type QueueSocket } from './games'
export { createPauseMenu, type MenuEntry, type MenuLook, type MenuPage, type MenuControls, type PauseMenu } from './menu'
export { createSaves, type SaveControls, type SavesController, type SavesOptions } from './saves'
export { createWatching, GameShare, relayUrl, type WatchingController } from './share'
export { type ConnectionController, createConnection, type Reconnect, RETRY_WAITS } from './connection'
export { createLobby, type LobbyController, type LobbyJoin, type LobbyLine, type LobbyOptions, type LobbySetting, type LobbyState } from './lobby'
export { createEndings, type EndingsController, type ServerPause } from './endings'
