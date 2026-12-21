/**
 * Coachless ids that differ from the game's (Data Dragon) item ids. Requests
 * back to Coachless keep its own id; names, icons, item traits and exported
 * item sets use the game id.
 */
const COACHLESS_TO_GAME_ITEM: Record<number, number> = {
    3097: 3095, // Stormrazor
};

export function gameItemId(coachlessId: number) {
    return COACHLESS_TO_GAME_ITEM[coachlessId] ?? coachlessId;
}
