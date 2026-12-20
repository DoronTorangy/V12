/**
 * `@v12-engine/engine/server`: a game server, for Node. `startServer` runs a game for players who connect over WebSockets;
 * the parts it is made of are here too, and a relay for games played in a page and watched from others.
 *
 * Nothing of any one game is in it: a game is handed in
 */
export type { StartServerOptions } from './start'
export { startServer } from './start'
export type { CheatAnswer, CheatReport, GameServerOptions, SeatAnswer, SeatRequest, WatchRequest } from './gameServer'
export { GameServer } from './gameServer'
export { Seat } from './seat'
export { type Door, Doorman } from './doorman'
export { Lobby, type LobbyContext } from './lobby'
export type { GameRoomsOptions, RoomKind, RoomOptions } from './rooms'
export { GameRooms } from './rooms'
export type { ServerHttpOptions, ServerMetrics } from './ops'
export { metricsText } from './ops'
export type { GameMode, GeneratedModeOptions, MapModeOptions, ModeBrain, ModeSeat } from './mode'
export { againstTheRest, generatedMode, looksOfSeats, mapMode, PLAYER_COLOR_NAMES, racesOfSeats, seatLooksOf, seatsOf } from './mode'
export { seatSettingsOf } from './seatSettings'
export type { RelayOptions } from './relay'
export type { ServerLog } from './log'
export { WatchRelay } from './relay'
export type { Connection, ConnectionSource, SocketServer, SocketServerOptions } from './websocket'
export { startSocketServer } from './websocket'
export { nodeNavigationBuilder } from './navigation'
export { createRatings, type RatedPlayer, type Rating, ratedId, type Ratings } from './ratings'
export { readPacks, mergePackFiles } from './packs'
