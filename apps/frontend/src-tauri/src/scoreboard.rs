//! Finds the game's scoreboard on the screen, so the overlay can put the gold
//! numbers on it wherever the Player dragged it and at any HUD scale. The game
//! does not report or save the scoreboard's place.
//!
//! The scoreboard is recognized by its gold frame: a left and a right edge
//! joined by a top edge, in fixed proportions, with a dark panel inside. The
//! image stays in memory and is dropped after the search. The overlay calls
//! this only while Tab is held.

use serde::Serialize;

/// Where the scoreboard is.
#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
pub struct Scoreboard {
    /// The line between the two teams, as a fraction of the window's width.
    x: f64,
    /// The gold line above the first row, as a fraction of the window's height.
    y: f64,
    /// Height of a player row, as a fraction of the window's height.
    row: f64,
}

/// The scoreboard; null when it is not on screen or the game has no focus.
#[tauri::command]
pub async fn scoreboard_find(
    state: tauri::State<'_, crate::overlay::OverlayState>,
) -> Result<Option<Scoreboard>, String> {
    let panels = state.panels();
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || win::find_on_screen(&panels))
            .await
            .map_err(|e| format!("Scoreboard search stopped: {e}"))?
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = panels;
        Ok(None)
    }
}

#[cfg(target_os = "windows")]
mod win {
    use super::Scoreboard;
    use crate::overlay::focused_game_area;
    use crate::screen::{capture, Image};

    // Proportions of the frame, in row heights, from the inner side of its
    // edges. The outer side is not sharp: a sand-coloured map next to the dark
    // panel looks like a thicker edge.
    const WIDTH: f64 = 15.15;
    const TOP_TO_ROWS: f64 = 0.88;
    /// The corners are cut off: the edges are straight this far from them.
    const CORNER: f64 = 0.4;
    /// The checked part of the side edges, which fade towards the bottom.
    const SIDE_END: f64 = 3.5;
    /// Where the side edges have ended. Other gold-framed panels are taller.
    const BELOW: std::ops::Range<f64> = 5.5..7.0;
    /// Half of the top edge's middle part, which the dragon emblem covers.
    const EMBLEM: f64 = 1.0;

    /// Row heights to look for, in window heights. HUD scale 0 gives 0.07 and
    /// scale 100 gives 0.105.
    const ROW: std::ops::RangeInclusive<f64> = 0.055..=0.125;

    /// Share that must be visible of each half of the top edge, and of each
    /// side edge. The overlay's own panels can cover part of a side edge.
    const MIN_TOP: f64 = 0.55;
    const MIN_SIDE: f64 = 0.3;
    /// A panel may cover this much of the start of a side edge, in row heights.
    const COVERED: f64 = 2.5;

    /// Where a side edge may be: column, first and last row.
    struct Side {
        x: usize,
        top: usize,
        bottom: usize,
    }

    struct Frame<'a> {
        image: &'a Image,
        /// Distance from the edge to a pixel that is surely inside the panel.
        inset: usize,
        /// The overlay's own panels in pixels: left, top, right, bottom. What
        /// is under them is unknown.
        panels: Vec<[usize; 4]>,
    }

    impl Frame<'_> {
        /// True for a gold pixel that is much brighter than the one at
        /// `inside`, which lies in the dark panel when this is its frame.
        fn is_edge(&self, x: usize, y: usize, inside: (usize, usize)) -> bool {
            let at = |x: usize, y: usize| {
                let i = (y * self.image.width + x) * 4;
                let p = &self.image.pixels[i..i + 3];
                (p[2] as i32, p[1] as i32, p[0] as i32)
            };
            let (r, g, b) = at(x, y);
            if r < 70 || r - b < 25 || r + 6 < g {
                return false;
            }
            let (ir, ig, ib) = at(inside.0, inside.1);
            r + g + b - (ir + ig + ib) >= 90
        }

        fn is_covered(&self, x: usize, y: usize) -> bool {
            self.panels.iter().any(|&[left, top, right, bottom]| {
                (left..right).contains(&x) && (top..bottom).contains(&y)
            })
        }

        fn is_side(&self, x: usize, y: usize, left: bool) -> bool {
            let inside = if left { x + self.inset } else { x - self.inset };
            self.is_edge(x, y, (inside, y))
        }

        /// Vertical gold lines of at least `min_length`, one per line.
        fn sides(&self, left: bool, min_length: usize) -> Vec<Side> {
            const MAX_GAP: usize = 3;
            let (width, height) = (self.image.width, self.image.height);
            // Per column: the first and last row of the current line.
            let mut current: Vec<Option<(usize, usize)>> = vec![None; width];
            let mut found: Vec<Side> = Vec::new();
            let mut close = |x: usize, line: Option<(usize, usize)>| {
                if let Some((top, bottom)) = line.filter(|(t, b)| b - t >= min_length) {
                    found.push(Side { x, top, bottom });
                }
            };
            for y in 0..height {
                for x in self.inset..width - self.inset {
                    if self.is_side(x, y, left) && !self.is_covered(x, y) {
                        match &mut current[x] {
                            Some((_, bottom)) if y - *bottom <= MAX_GAP => *bottom = y,
                            line => close(x, line.replace((y, y))),
                        }
                    }
                }
            }
            for (x, line) in current.into_iter().enumerate() {
                close(x, line);
            }
            // A line is a few pixels thick: keep the innermost of its long
            // columns.
            found.sort_by_key(|s| std::cmp::Reverse(s.bottom - s.top));
            let mut lines: Vec<Side> = Vec::new();
            for side in found {
                let same = |l: &&mut Side| {
                    l.x.abs_diff(side.x) <= self.inset
                        && side.top <= l.bottom
                        && l.top <= side.bottom
                };
                match lines.iter_mut().find(same) {
                    Some(line) => {
                        let inner = if left {
                            side.x > line.x
                        } else {
                            side.x < line.x
                        };
                        let long = 5 * (side.bottom - side.top) >= 4 * (line.bottom - line.top);
                        if inner && long {
                            line.x = side.x;
                        }
                    }
                    None => lines.push(side),
                }
            }
            lines
        }

        /// Share of the visible pixels in the range that satisfy `test`; None
        /// when a panel covers most of it. `at` gives the pixel for a step.
        fn share(
            &self,
            range: (f64, f64),
            at: impl Fn(usize) -> (usize, usize),
            test: impl Fn(usize, usize) -> bool,
        ) -> Option<f64> {
            let (from, to) = (range.0.max(0.0) as usize, range.1.max(0.0) as usize);
            let (mut all, mut seen, mut hits) = (0, 0, 0);
            for (x, y) in (from..to).step_by(2).map(at) {
                all += 1;
                if !self.is_covered(x, y) {
                    seen += 1;
                    hits += test(x, y) as usize;
                }
            }
            (seen > 0 && 4 * seen >= all).then(|| hits as f64 / seen as f64)
        }

        /// Share of gold in row `y` of a top edge.
        fn top_share(&self, y: usize, range: (f64, f64)) -> Option<f64> {
            let test = |x, y| self.is_edge(x, y, (x, y + self.inset));
            self.share(
                (range.0, range.1.min(self.image.width as f64)),
                |x| (x, y),
                test,
            )
        }

        /// Share of gold in a side edge.
        fn side_share(&self, side: &Side, left: bool, range: (f64, f64)) -> Option<f64> {
            let test = |x, y| self.is_side(x, y, left);
            self.share(
                (range.0, range.1.min(self.image.height as f64)),
                |y| (side.x, y),
                test,
            )
        }

        /// The frame between two side edges, with a score, if there is one.
        fn between(&self, left: &Side, right: &Side) -> Option<(f64, Scoreboard)> {
            let (width, height) = (self.image.width as f64, self.image.height as f64);
            let row = (right.x - left.x) as f64 / WIDTH;
            let middle = (left.x + right.x) as f64 / 2.0;
            if left.top.abs_diff(right.top) as f64 > COVERED * row {
                return None;
            }
            let start = left.top.min(right.top) as f64;
            let first = (start - COVERED * row).max(0.0) as usize;
            let last = (start + 0.1 * row) as usize;
            let (mut score, mut top) = (0.0, 0);
            for y in first..=last.min(self.image.height - 1 - self.inset) {
                let half = |from, to| self.top_share(y, (from, to)).unwrap_or(0.0);
                let share = half(left.x as f64 + CORNER * row, middle - EMBLEM * row)
                    .min(half(middle + EMBLEM * row, right.x as f64 - CORNER * row));
                if share > score {
                    (score, top) = (share, y);
                } else if share > 0.8 * score {
                    top = y;
                }
            }
            if score < MIN_TOP {
                return None;
            }
            // The top edge must end at the corners. Otherwise one of the sides
            // is something else, such as the edge of an overlay panel.
            let (l, r) = (left.x as f64, right.x as f64);
            for (inner, outer) in [
                ((l + CORNER * row, l + row), (l - 0.6 * row, l - 0.1 * row)),
                ((r - row, r - CORNER * row), (r + 0.1 * row, r + 0.6 * row)),
            ] {
                if self.top_share(top, inner).is_some_and(|s| s < 0.5)
                    || self.top_share(top, outer).is_some_and(|s| s > 0.5)
                {
                    return None;
                }
            }
            let below = |rows: f64| top as f64 + rows * row;
            for (side, is_left) in [(left, true), (right, false)] {
                let share = self
                    .side_share(side, is_left, (below(CORNER), below(SIDE_END)))
                    .unwrap_or(0.0);
                let after = self.side_share(side, is_left, (below(BELOW.start), below(BELOW.end)));
                if share < MIN_SIDE || after.is_some_and(|s| s > 0.5) {
                    return None;
                }
                score += share;
            }
            let board = Scoreboard {
                x: middle / width,
                y: (top as f64 + TOP_TO_ROWS * row) / height,
                row: row / height,
            };
            Some((score, board))
        }
    }

    /// Finds the scoreboard in a picture of the whole game window. `panels`
    /// are the overlay's panels as fractions of it: x, y, width, height.
    pub fn find(image: &Image, panels: &[[f64; 4]]) -> Option<Scoreboard> {
        let height = image.height as f64;
        let inset = (0.0065 * height).round().max(3.0) as usize;
        if image.width <= 2 * inset || image.height <= 2 * inset {
            return None;
        }
        // Two pixels wider, for borders that are drawn across pixels.
        let panels = panels
            .iter()
            .map(|[x, y, w, h]| {
                let px = |v: f64, size: usize| (v * size as f64).max(0.0) as usize;
                [
                    px(*x, image.width).saturating_sub(2),
                    px(*y, image.height).saturating_sub(2),
                    px(x + w, image.width) + 3,
                    px(y + h, image.height) + 3,
                ]
            })
            .collect();
        let frame = Frame {
            image,
            inset,
            panels,
        };
        let min_length = (1.5 * ROW.start() * height) as usize;
        let left = frame.sides(true, min_length);
        let right = frame.sides(false, min_length);
        let mut best: Option<(f64, Scoreboard)> = None;
        for l in &left {
            for r in right.iter().filter(|r| r.x > l.x) {
                if !ROW.contains(&((r.x - l.x) as f64 / WIDTH / height)) {
                    continue;
                }
                if let Some(found) = frame.between(l, r) {
                    if best.is_none_or(|b| found.0 > b.0) {
                        best = Some(found);
                    }
                }
            }
        }
        best.map(|(_, board)| board)
    }

    pub fn find_on_screen(panels: &[[f64; 4]]) -> Result<Option<Scoreboard>, String> {
        let Some((x, y, width, height)) = focused_game_area() else {
            return Ok(None);
        };
        let image = capture(x, y, width as usize, height as usize)?;
        Ok(find(&image, panels))
    }
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::{win::find, Scoreboard};
    use crate::screen::{shots::load, Image};

    const PANEL: [u8; 3] = [35, 27, 15];
    const GOLD: [u8; 3] = [108, 158, 182];

    fn fill(image: &mut Image, x: (f64, f64), y: (f64, f64), color: [u8; 3]) {
        for py in y.0.max(0.0) as usize..(y.1 as usize).min(image.height) {
            for px in x.0.max(0.0) as usize..(x.1 as usize).min(image.width) {
                let i = (py * image.width + px) * 4;
                image.pixels[i..i + 3].copy_from_slice(&color);
            }
        }
    }

    /// A noisy, sand-coloured map, the hardest background for a gold frame.
    fn map(width: usize, height: usize) -> Image {
        let mut seed = 7u32;
        let pixels = (0..width * height)
            .flat_map(|_| {
                seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                let n = (seed >> 27) as u8;
                [70 + n, 110 + n, 130 + n, 255]
            })
            .collect();
        Image {
            width,
            height,
            pixels,
        }
    }

    /// Draws the scoreboard's panel and frame around the middle line `x`,
    /// with the first row at `y` and rows of `row` pixels.
    fn draw(image: &mut Image, x: f64, y: f64, row: f64) {
        let (left, right) = (x - 7.595 * row, x + 7.595 * row);
        let (top, bottom) = (y - 0.9 * row, y + 5.17 * row);
        let line = 0.03 * row;
        fill(image, (left, right), (top, bottom), PANEL);
        fill(
            image,
            (left + 0.3 * row, right - 0.3 * row),
            (top, top + line),
            GOLD,
        );
        for edge in [left, right - line] {
            fill(image, (edge, edge + line), (top + 0.3 * row, bottom), GOLD);
        }
        // The dragon emblem breaks the top edge.
        fill(
            image,
            (x - 0.8 * row, x + 0.8 * row),
            (top - row, top + 0.2 * row),
            PANEL,
        );
    }

    fn assert_near(found: Option<Scoreboard>, x: f64, y: f64, row: f64) {
        let f = found.expect("no scoreboard found");
        assert!(
            (f.x - x).abs() < 0.002 && (f.y - y).abs() < 0.004 && (f.row - row).abs() < 0.001,
            "found {f:?}, expected {x} {y} {row}"
        );
    }

    #[test]
    fn finds_a_moved_scoreboard_at_any_size() {
        for (width, height) in [(1280, 720), (1920, 1080), (2560, 1440), (3440, 1440)] {
            let (w, h) = (width as f64, height as f64);
            for (x, y, row) in [(0.5, 0.282, 0.07), (0.45, 0.4, 0.07), (0.5, 0.3, 0.1)] {
                let mut image = map(width, height);
                draw(&mut image, x * w, y * h, row * h);
                assert_near(find(&image, &[]), x, y, row);
            }
        }
    }

    #[test]
    fn finds_a_scoreboard_partly_under_the_overlay_panels() {
        let mut image = map(1920, 1080);
        draw(&mut image, 960.0, 300.0, 100.0);
        let mut panels = Vec::new();
        for (x, y) in [
            ((150.0, 420.0), (230.0, 350.0)),
            ((1600.0, 1800.0), (190.0, 450.0)),
        ] {
            fill(&mut image, x, y, GOLD);
            fill(
                &mut image,
                (x.0 + 3.0, x.1 - 3.0),
                (y.0 + 3.0, y.1 - 3.0),
                [19, 13, 9],
            );
            panels.push([
                x.0 / 1920.0,
                y.0 / 1080.0,
                (x.1 - x.0) / 1920.0,
                (y.1 - y.0) / 1080.0,
            ]);
        }
        assert_near(find(&image, &panels), 0.5, 300.0 / 1080.0, 100.0 / 1080.0);
    }

    #[test]
    fn finds_nothing_without_a_scoreboard() {
        assert_eq!(find(&map(1920, 1080), &[]), None);
        // A gold-framed panel in other proportions, like the item shop.
        let mut image = map(1920, 1080);
        fill(&mut image, (400.0, 1300.0), (150.0, 850.0), GOLD);
        fill(&mut image, (403.0, 1297.0), (153.0, 847.0), PANEL);
        assert_eq!(find(&image, &[]), None);
        assert_eq!(find(&map(4, 4), &[]), None);
    }

    /// Prints where the scoreboard is in full-size game screenshots:
    /// `LOCKIN_SHOTS=<dir> cargo test finds_in_screenshots -- --ignored --nocapture`
    #[test]
    #[ignore = "needs a folder of game screenshots"]
    fn finds_in_screenshots() {
        let dir = std::env::var("LOCKIN_SHOTS").expect("LOCKIN_SHOTS is not set");
        for entry in std::fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            let name = path.file_name().unwrap().to_string_lossy().into_owned();
            let Ok(image) = load(&path) else {
                println!("SKIP {name}");
                continue;
            };
            let started = std::time::Instant::now();
            let found = find(&image, &[]);
            println!("{name}: {found:?} in {} ms", started.elapsed().as_millis());
        }
    }
}
