# Lock-In Development Guide

This guide is for agentic coding assistants working in this repository. Lock-In is a personal League of Legends companion (champion select, WPA-ranked builds, in-game overlay, decision log) built as a Tauri desktop app. It started as a fork of DraftGap but no longer tracks it: there is no `upstream` remote and upstream changes are not merged. `main` is the working branch and pushes to `origin/main`.

## Build, Lint, and Test Commands

### Checks (what CI runs)
`.github/workflows/check.yml` runs these on every push, and `release.yml` runs it before building a release. Run them before committing:
- `bun run typecheck` - at the repository root
- `bun run lint` - in `apps/frontend`
- `bun test` - in `packages/core`
- `bun test src` - in `apps/frontend` (Bun test runner)

Format with `bun run format` in `apps/frontend` or `packages/core`. Prettier is installed per package, not at the root, so `npx prettier` from the root fails.

### Root Commands
- `bun typecheck` - Run TypeScript type checking across all packages (uses turbo)
- `bun dev` - Start frontend development server
- `bun tauri` - Run Tauri commands for desktop app

### Frontend Specific (apps/frontend)
- `bun dev` - Start Vite dev server (port 3000)
- `bun build` - Build frontend (runs tsc then vite build)
- `bun serve` - Preview production build
- `bun test src` - Run the frontend tests (Bun test runner)
- `bun test <test-file>` - Run a specific test file
- `bun lint` - Run ESLint
- `bun typecheck` - TypeScript type checking (tsc --noEmit)

### Core Package Specific (packages/core)
- `bun typecheck` - TypeScript type checking (tsc --noEmit)

### Running Commands in Specific Packages
- `bun run --filter @lockin/frontend <command>` - Run command in frontend
- `bun run --filter @lockin/core <command>` - Run command in core

## Code Style Guidelines

### Tech Stack
- SolidJS for reactive UI (TSX)
- TypeScript with strict mode
- Tauri v2 for desktop app
- Vite for bundling
- Bun's test runner (`bun:test`) for testing
- Tailwind CSS for styling
- Kobalte for component primitives

### File Organization
- `/packages/core` - Core business logic, data models, statistical analysis
- `/apps/frontend` - SolidJS web/desktop app
- Components: `/src/components/` split by feature and common utilities
- Contexts: `/src/contexts/` for SolidJS global state
- Hooks: `/src/hooks/` for custom hooks
- Utils: `/src/utils/` for pure functions

### TypeScript Patterns
- Use `type` over `interface`
- No explicit types for return values (let ts infer)
- Use optional chaining `?.` and nullish coalescing `??` for safety
- Use `!` non-null assertion sparingly (allowed by eslint rule)

### SolidJS Component Patterns
- Use PascalCase for component names
- Define Props interface at top of component
- Access reactive values with `value()` functions from signals/stores
- Use `batch()` for multiple state updates to avoid multiple renders
- Prefer `createStore` for objects with multiple reactive properties
- Use `createSignal` for single primitive values
- Forgetting `;` after directive imports is intentional (e.g., `tooltip;`)

### Naming Conventions
- Components: PascalCase (e.g., `Dialog`, `PickOptions`)
- Functions/Variables: camelCase (e.g., `pickChampion`, `formatPercentage`)
- Types/Interfaces: PascalCase (e.g., `Props`, `TeamPick`, `Dataset`)
- Constants: UPPER_SNAKE_CASE (when truly constant)
- Context hooks: `use*` pattern (e.g., `useDraft`, `useDataset`)

### Error Handling
- Use null/undefined returns for expected failures
- Type narrowing with optional chaining and null checks
- Return early with guards instead of deep nesting
- Don't throw for expected error states
- Use `??` to provide fallback values

### Styling
- Use Tailwind CSS classes
- Utility function `cn()` from `utils/style.ts` for class merging (uses clsx and tailwind-merge)
- 4-space indentation (Prettier config)
- Use `classList` prop for conditional classes in SolidJS components
- Inline style objects for dynamic CSS values

### State Management
- Use Context API for global state with custom `use*` hooks
- Context providers wrap relevant component trees
- Throw error in use hook when context is missing: `if (!useCtx) throw new Error("No Context found")`

### Code Style Configuration
- ESLint rules: TypeScript recommended, SolidJS recommended
- Disabled rules: `@typescript-eslint/ban-ts-comment`, `@typescript-eslint/no-non-null-assertion`
- Strict TypeScript mode enabled
- ESNext target with Node module resolution

### Important Notes
- This is a Tauri v2 desktop app with League of Legends client integration
- LCU API functions invoke Tauri commands
- Desktop-specific code checks `isDesktop` from `useMedia` hook
- `?mock` on the dev server stands in for the desktop backend (`src/dev/mock-desktop.ts`). Debug builds record each champion select's LCU events to `apps/frontend/dev-recordings/*.jsonl` (`src-tauri/src/lcu_record.rs`; `LOCKIN_RECORD=0` turns it off; git-ignored because recordings hold PUUIDs). `?mock=replay` plays the newest recording back in the browser, `&rec=<file>` picks another one and `&speed=4` plays it faster (`src/dev/replay.ts`)
- Workspace package references use `workspace:*` protocol
- All packages use bun@1.3.6
