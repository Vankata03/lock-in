import {
    Accessor,
    createContext,
    createMemo,
    createSignal,
    onCleanup,
    useContext,
} from "solid-js";

/**
 * A set of settings rows that reports how many of them match the current
 * search. Rows register a visibility accessor with every scope above them (the
 * group and the category); groups and panes use `any()` to hide themselves and
 * the rail uses `count()` for its badges. Registrations are removed when a row
 * unmounts, so rows behind `isDesktop` or other `<Show>` gates never count.
 */
export type MatchScope = {
    register: (visible: Accessor<boolean>) => void;
    count: Accessor<number>;
    any: Accessor<boolean>;
};

export function createMatchScope(): MatchScope {
    const [entries, setEntries] = createSignal<Accessor<boolean>[]>([]);
    const count = createMemo(
        () => entries().filter((visible) => visible()).length,
    );

    return {
        register(visible) {
            setEntries((list) => [...list, visible]);
            onCleanup(() =>
                setEntries((list) => list.filter((v) => v !== visible)),
            );
        },
        count,
        any: () => count() > 0,
    };
}

type SettingsSearch = {
    query: Accessor<string>;
    /** True while the query has at least one non-space character. */
    searching: Accessor<boolean>;
};

export const SettingsSearchContext = createContext<SettingsSearch>();

/** The search state, or an inactive search outside the settings window. */
export function useSettingsSearch(): SettingsSearch {
    return (
        useContext(SettingsSearchContext) ?? {
            query: () => "",
            searching: () => false,
        }
    );
}

type SettingsCategory = {
    scope: MatchScope;
    /** Leave search and open this category. */
    open: () => void;
};

/** The category a pane is rendered for; provided by the settings window. */
export const SettingsCategoryContext = createContext<SettingsCategory>();

/** The group a row sits in; provided by `SettingsGroup`. */
export const SettingsGroupContext = createContext<MatchScope>();
