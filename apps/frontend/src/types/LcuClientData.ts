/*
 * League client (LCU) response shapes for the read allowlist.
 *
 * Shapes come from community LCU schema docs (lcu-schema / Swagger dumps),
 * not from a running client, and need a live check. Only fields we plausibly
 * use are typed; responses carry many more.
 */

/** "None", "Lobby", "Matchmaking", "ReadyCheck", "ChampSelect", "InProgress", "WaitingForStats", "PreEndOfGame", "EndOfGame", ... */
export type LcuGameflowPhase = string;

export type LcuQueue = {
    id: number;
    gameMode: string;
    type: string;
    description: string;
    isRanked: boolean;
    mapId: number;
};

/** A player of the running game. Names are empty; other fields are left out. */
export type LcuGameflowPlayer = {
    puuid: string;
    championId: number;
    /** "TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY" or empty. */
    selectedPosition: string;
};

export type LcuGameflowSession = {
    phase: LcuGameflowPhase;
    gameData: {
        gameId: number;
        isCustomGame: boolean;
        queue: LcuQueue;
        /**
         * Also filled in champion select, at first with the teams of the game
         * before, and with players the client hides there. Read it only
         * through `seenPlayers`.
         */
        teamOne?: LcuGameflowPlayer[];
        teamTwo?: LcuGameflowPlayer[];
    };
    map: { id: number };
};

export type LcuLobbyMember = {
    puuid: string;
    summonerId: number;
    isLeader: boolean;
    firstPositionPreference: string;
    secondPositionPreference: string;
};

export type LcuLobby = {
    partyId: string;
    gameConfig: {
        queueId: number;
        gameMode: string;
        isCustom: boolean;
        showPositionSelector: boolean;
    };
    localMember: LcuLobbyMember;
    members: LcuLobbyMember[];
};

export type LcuMatchHistoryParticipantStats = {
    win: boolean;
    kills: number;
    deaths: number;
    assists: number;
    totalMinionsKilled: number;
    neutralMinionsKilled: number;
    totalDamageDealtToChampions: number;
    goldEarned: number;
    visionScore?: number;
    visionWardsBoughtInGame?: number;
    damageDealtToTurrets?: number;
    champLevel: number;
    item0: number;
    item1: number;
    item2: number;
    item3: number;
    item4: number;
    item5: number;
    item6: number;
    perk0: number;
    perkPrimaryStyle: number;
    perkSubStyle: number;
};

export type LcuMatchHistoryParticipant = {
    participantId: number;
    championId: number;
    teamId: number;
    spell1Id: number;
    spell2Id: number;
    stats: LcuMatchHistoryParticipantStats;
    timeline: {
        lane: string;
        role: string;
    };
};

export type LcuMatchHistoryParticipantIdentity = {
    participantId: number;
    player: {
        puuid: string;
        summonerId: number;
        gameName: string;
        tagLine: string;
    };
};

export type LcuMatchHistoryGame = {
    gameId: number;
    gameCreation: number;
    gameDuration: number;
    gameMode: string;
    gameType: string;
    gameVersion: string;
    mapId: number;
    queueId: number;
    platformId: string;
    participants: LcuMatchHistoryParticipant[];
    participantIdentities: LcuMatchHistoryParticipantIdentity[];
    teams: { teamId: number; win: string }[];
};

/** `lol-match-history/v1/products/lol/current-summoner/matches` */
export type LcuMatchHistory = {
    accountId: number;
    platformId: string;
    games: {
        gameBeginDate: string;
        gameCount: number;
        gameEndDate: string;
        gameIndexBegin: number;
        gameIndexEnd: number;
        games: LcuMatchHistoryGame[];
    };
};

export type LcuChampionMastery = {
    championId: number;
    championLevel: number;
    championPoints: number;
    lastPlayTime: number;
};

export type LcuPerkInventory = {
    ownedPageCount: number;
    canAddCustomPage: boolean;
    isCustomPageCreationUnlocked: boolean;
};

export type LcuRunePage = {
    id: number;
    name: string;
    current: boolean;
    isDeletable: boolean;
    isEditable: boolean;
    isValid: boolean;
    primaryStyleId: number;
    subStyleId: number;
    selectedPerkIds: number[];
};

export type LcuEndOfGamePlayer = {
    championId: number;
    puuid: string;
    summonerId: number;
    teamId?: number;
    /** 6 inventory slots, then the trinket; 0 = empty (needs live check). */
    items: number[];
    spell1Id?: number;
    spell2Id?: number;
    /** WIN/LOSE, PERK0..PERK5, PERK_PRIMARY_STYLE, STAT_PERK_0..2, ... (needs live check). */
    stats: Record<string, number>;
};

/** `lol-end-of-game/v1/eog-stats-block` */
export type LcuEndOfGameStats = {
    gameId: number;
    gameLength: number;
    gameMode: string;
    queueType: string;
    gameType?: string;
    queueId?: number;
    localPlayer: LcuEndOfGamePlayer;
    teams: {
        teamId?: number;
        isPlayerTeam: boolean;
        isWinningTeam: boolean;
        players: LcuEndOfGamePlayer[];
    }[];
};

export type LcuRankedQueueStats = {
    queueType: string;
    tier: string;
    division: string;
    leaguePoints: number;
    wins: number;
    losses: number;
};

/** `lol-summoner/v2/summoners/puuid/{puuid}` */
export type LcuPlayerProfile = {
    gameName: string;
    tagLine: string;
    summonerLevel: number;
    /** "PUBLIC" or "PRIVATE" (needs live check). */
    privacy: string;
};

/** `lol-ranked/v1/current-ranked-stats` */
export type LcuRankedStats = {
    queues: LcuRankedQueueStats[];
    queueMap: Record<string, LcuRankedQueueStats>;
};
