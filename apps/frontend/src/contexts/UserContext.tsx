import {
    JSXElement,
    createContext,
    createEffect,
    createSignal,
    useContext,
} from "solid-js";
import { createStore } from "solid-js/store";
import { Role } from "@lockin/core/src/models/Role";
import { LockInConfig } from "@lockin/core/src/models/user/Config";
import { readPanelModes } from "../overlay/panel-modes";
import { STORAGE_KEYS } from "../utils/storage-keys";
import { saveSetting } from "../utils/saved-settings";

type FavouritePick = `${string}:${Role}`;

const DEFAULT_CONFIG: LockInConfig = {
    // DRAFT CONFIG
    ignoreChampionWinrates: false,
    riskLevel: "medium",
    minGames: 1000,
    analyzeHovers: true,

    // UI
    showFavouritesAtTop: false,
    banPlacement: "bottom",
    unownedPlacement: "bottom",
    showAdvancedWinrates: false,
    teamLayout: "top",
    language: "en_US",

    // MISC
    defaultStatsSite: "lolalytics",
    enableBetaFeatures: false,

    // LOL CLIENT
    disableLeagueClientIntegration: false,

    // IN-GAME OVERLAY
    overlayEnabled: true,
    overlayShowLoading: true,
    overlayShowGold: true,
    overlayShowAugments: true,
    ...readPanelModes({}),

    // MY GAMES
    focusGoal: null,
};

const FAVOURITE_PICKS_KEY = STORAGE_KEYS.favouritePicks;
const CONFIG_KEY = STORAGE_KEYS.config;

function createConfig() {
    const partialInitialConfig = JSON.parse(
        localStorage.getItem(CONFIG_KEY) || "{}",
    );

    const [config, setConfig] = createStore<LockInConfig>({
        ...DEFAULT_CONFIG,
        ...partialInitialConfig,
        ...readPanelModes(partialInitialConfig),
    });
    createEffect(() => {
        saveSetting(CONFIG_KEY, JSON.stringify(config));
    });

    return [config, setConfig] as const;
}

function createFavouritePicks() {
    const favouriteInitial = localStorage.getItem(FAVOURITE_PICKS_KEY);
    const favouriteInitialParsed = JSON.parse(favouriteInitial || "[]");

    const [favouritePicks, setFavouritePicks] = createSignal<
        Set<FavouritePick>
    >(new Set(favouriteInitialParsed));
    createEffect(() => {
        saveSetting(FAVOURITE_PICKS_KEY, JSON.stringify([...favouritePicks()]));
    });

    return [favouritePicks, setFavouritePicks] as const;
}

function createUserContext() {
    const [config, setConfig] = createConfig();
    const [favouritePicks, setFavouritePicks] = createFavouritePicks();

    function setFavourite(championKey: string, role: Role, value: boolean) {
        const favouritePick: FavouritePick = `${championKey}:${role}`;
        const newFavourites = new Set(favouritePicks());

        if (value) {
            newFavourites.add(favouritePick);
        } else {
            newFavourites.delete(favouritePick);
        }

        setFavouritePicks(newFavourites);
    }

    const isFavourite = (championKey: string, role: Role) => {
        const favouritePick: FavouritePick = `${championKey}:${role}`;

        return favouritePicks().has(favouritePick);
    };

    return {
        config,
        setConfig,
        favouritePicks,
        setFavourite,
        isFavourite,
    };
}

const UserContext =
    createContext<ReturnType<typeof createUserContext>>(undefined);

export function UserProvider(props: { children: JSXElement }) {
    const ctx = createUserContext();

    return (
        <UserContext.Provider value={ctx}>
            {props.children}
        </UserContext.Provider>
    );
}

export function useUser() {
    const useCtx = useContext(UserContext);
    if (!useCtx) throw new Error("No UserContext found");

    return useCtx;
}
