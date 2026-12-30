/*
 * The main window has every player's stats in memory; the overlay window has
 * none. It asks for the board when it opens and then gets each change.
 */

/** Main window to overlay: a `LoadingBoard`, or null to show none. */
export const LOADING_BOARD_EVENT = "loading-board";
/** Overlay to main window: send the current board. */
export const LOADING_BOARD_REQUEST_EVENT = "loading-board-request";
