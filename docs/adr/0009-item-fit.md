---
status: accepted
---

# Item Fit: skip items that do not suit the draft

The recommended build took the item with the best average WPA in each slot. An average over all games cannot see the draft, so the app recommended an attack speed item for a support whose whole team dealt magic damage. The owner asked for builds that adapt to team compositions in every role.

**Decision.** Hand-written rules look at both teams. An item whose main effect has no target is skipped, and the next best reliable item by WPA takes its place. The Builds view names the skipped item with its unchanged WPA and the reason. Skipped items are also kept out of the item set's swap rows. Other rules only add a label. The logic is in `packages/core/src/coachless/item-fit.ts`, and the champion traits it needs are in `champion-traits.ts`.

This replaces the earlier rule that labels never change the recommended items. WPA numbers still never change.

**Limits on a skip.**

- The team in question must be complete, and every champion on it must be listed.
- The Player's own picks are never skipped.
- A reliable item must be there to take the place.
- Armor is skipped at 35% physical damage or less, and magic resist at 25% magic damage or less, but only if that costs at most 1 WPA point. A resist that matches the lane opponent stays as first item or boots.
- Items with both resists, and items bought for another effect (Guardian Angel, Zhonya's Hourglass, Knight's Vow, Mercurial Scimitar), are never skipped for their resist.

**Damage type is not used for attack speed.** Kayle, Azir, Teemo, Gwen and Diana deal magic damage and use attack speed. Jhin deals physical damage and does not. Each champion therefore has an attack speed value from 0 to 3.

**Penetration.** The "vs tanks" and "vs armor stack" labels now need percentage penetration. Lethality and flat magic penetration no longer get them, also in the overlay.

## Considered Options

- **Labels only.** The unsuitable item would stay in the recommended build and in the item set.
- **Adjusted WPA numbers.** No source has item win rates by team composition, so any correction would be invented.
- **Our own statistics from Riot match data.** By estimate, about 100,000 matches could test rules pooled over many champions, but not one champion at a time. This can come later, to check the rules.
- **Re-ranking in game from enemy purchases.** Left out. Riot does not approve apps that dictate decisions, and its policy is unclear about this case.

## Consequences

- The rules come from published guides and arithmetic. No win rate data has confirmed them.
- In 126 saved games with a full draft, the rules change the recommended build in 39. Mortal Reminder into little healing is by far the most common case.
- The overlay follows the adapted build, because it reads the build saved in champion select. Its alternatives do not use these rules yet and can still offer a skipped item.
- The trait list needs upkeep when champions or items change. A new champion must also be added to `champion-threats.ts`.
