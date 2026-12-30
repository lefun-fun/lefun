/* Game move execution */

import { enablePatches, Patch, produceWithPatches, setAutoFreeze } from "immer";

import { Meta, metaBeginTurn, metaEndTurn, UserId } from "@lefun/core";

import {
  BoardExecute,
  Game_,
  GameStateBase,
  INIT_MOVE,
  MATCH_WAS_ABORTED,
  MoveSideEffects,
  Turns,
} from "./gameDef";
import { Random } from "./random";
import { parseMove } from "./utils";

enablePatches();
setAutoFreeze(false);

export type Stat = {
  key: string;
  value: number;
  userId?: UserId;
};

// These moves happen on turn expiration.
type DelayedPlayerMove = {
  type: "playerMove";
  name: string;
  payload: unknown;
  ts: number;
  userId: UserId;
};

// The main different with DelayedPlayerMove is that userId is optional.
type DelayedBoardMove = {
  type: "boardMove";
  name: string;
  payload: unknown;
  ts: number;
  // We still need the `userId` when it's a move that is triggered when the player's turn expires.
  userId?: UserId;
};

export type DelayedMove = DelayedBoardMove | DelayedPlayerMove;

function tryProduceWithPatches<T>(
  input: T,
  func: (arg0: T) => void,
): {
  output: T;
  patches: Patch[];
  retValue: boolean;
  // We'll put the try/catch error in here.
  error: unknown;
} {
  let retValue: any = undefined;
  let error: unknown = undefined;

  const [output, patches] = produceWithPatches<T>(
    // Start from the current board and playerboards.
    input,
    // And modify them with the execute(Now) function.
    (draft) => {
      try {
        // Why do I need `as T ` here?
        retValue = func(draft as T);
      } catch (e) {
        error = e;
      }
    },
  );

  return {
    output,
    patches,
    retValue,
    error,
  };
}

export type MoveExecutionOutput = {
  board: object;
  playerboards: Record<UserId, object | null>;
  secretboard: object | null;
  meta: Meta;
  patches: Patch[];
} & SideEffectResults;

type BoardMoveExecutionInput<GS extends GameStateBase> = {
  name: string;
  payload: unknown;
  game: Game_<GS>;
  board: GS["B"];
  playerboards: Record<UserId, GS["PB"]>;
  secretboard: GS["SB"];
  matchData: unknown;
  gameData: unknown;
  now: number;
  random: Random;
  meta: Meta;
  // Indicates whether the move is being executed because of a turn expiration.
  isExpiration: boolean;
};

type PlayerMoveExecutionInput<GS extends GameStateBase> = {
  name: string;
  payload: unknown;
  game: Game_<GS>;
  board: GS["B"];
  playerboards: Record<UserId, GS["PB"]>;
  // `secretboard` is not strictly required for player moves, but we allow passing `null` already.
  secretboard: GS["SB"];
  meta: Meta;
  isExpiration: boolean;
  userId: UserId;
  now: number;
} & (
  | {
      // If onlyExecuteNow is `false` (or missing), then we need everything.
      onlyExecuteNow?: false;
      matchData: unknown;
      gameData: unknown;
      random: Random;
    }
  | {
      // If onlyExecuteNow is `true`, then the "execute"-only options are
      // not required.
      onlyExecuteNow: true;
      // We still make them optional to make the calling more flexible.
      matchData?: unknown;
      gameData?: unknown;
      random?: Random;
    }
);

export function executePlayerMove<GS extends GameStateBase>(
  options: PlayerMoveExecutionInput<GS>,
): MoveExecutionOutput {
  const {
    name,
    payload,
    game,
    matchData,
    gameData,
    userId,
    now,
    isExpiration,
    random,
    onlyExecuteNow = false,
  } = options;

  let { board, playerboards, secretboard, meta } = options;

  // This is a "normal" player move.
  // Not `!game.playerMoves[name]`: players could send "constructor".
  if (!Object.hasOwn(game.playerMoves, name)) {
    throw new Error(`unknown player move: ${name}`);
  }
  const moveDef = game.playerMoves[name]!;

  if (meta.players.byId[userId] === undefined) {
    throw new Error(`user "${userId}" is not a player`);
  }

  const { canDo, executeNow, execute } = moveDef;

  if (
    canDo &&
    !canDo({
      userId,
      board,
      playerboard: playerboards[userId]!,
      payload,
      ts: now,
    })
  ) {
    throw new Error(`User "${userId}" can not do move "${name}"`);
  }

  const { moveSideEffects, sideEffectResults } = defineMoveSideEffects({
    game,
    meta,
    now,
  });

  // For expiration moves, if the player's turn was not explicitely begun,
  // it means their turn should end.
  if (isExpiration && !sideEffectResults.beginTurn.has(userId)) {
    sideEffectResults.endTurn.add(userId);
  }

  const allPatches: Patch[] = [];

  let retValue = true;
  if (executeNow) {
    const {
      output,
      patches,
      error,
      retValue: retValue_,
    } = tryProduceWithPatches(
      { board, playerboards },
      ({ board, playerboards }) => {
        executeNow({
          board,
          playerboard: playerboards[userId]!,
          userId,
          payload,
          ts: now,
          _: moveSideEffects,
          ...moveSideEffects,
        });
      },
    );

    if (error) {
      throw error as Error;
    }

    ({ board, playerboards } = output);
    allPatches.push(...patches);
    retValue = retValue_;
  }

  if (execute && retValue !== false && !onlyExecuteNow) {
    if (random === undefined) {
      throw new Error('"random" is required to run "execute"');
    }

    const { output, patches, error } = tryProduceWithPatches(
      { board, playerboards, secretboard },
      ({ board, playerboards, secretboard }) => {
        execute({
          board,
          playerboards,
          secretboard,
          matchData,
          gameData,
          userId,
          payload,
          ts: now,
          random,
          _: moveSideEffects,
          ...moveSideEffects,
        });
      },
    );

    if (error) {
      throw error as Error;
    }

    ({ board, playerboards, secretboard } = output);
    allPatches.push(...patches);
  }

  // Deal with the turns which modify `meta`.
  {
    const { beginTurn, endTurn } = sideEffectResults;

    const { meta: newMeta, patches } = updateMetaWithTurnInfo({
      meta,
      beginTurn,
      endTurn,
      now,
    });

    meta = newMeta;
    allPatches.push(...patches);
  }

  return {
    board,
    playerboards,
    secretboard,
    meta,
    patches: allPatches,
    ...sideEffectResults,
  };
}

export type BeginTurn = Map<UserId, { expiresAt?: number }>;
export type EndTurn = Set<UserId>;

type SideEffectResults = {
  matchHasEnded: boolean;
  beginTurn: BeginTurn;
  endTurn: EndTurn;
  delayedMoves: DelayedMove[];
  stats: Stat[];
};

const ensureArray = <T>(x: T | T[]): T[] => {
  if (!Array.isArray(x)) {
    x = [x];
  }
  return x;
};

/*
 * Returns the side effects results and the functions that will populate them.
 */
function defineMoveSideEffects<GS extends GameStateBase>({
  game,
  meta,
  now,
}: {
  game: Game_<GS>;
  meta: Meta;
  now: number;
}): { sideEffectResults: SideEffectResults; moveSideEffects: MoveSideEffects } {
  const sideEffectResults: SideEffectResults = {
    matchHasEnded: false,
    beginTurn: new Map(),
    endTurn: new Set(),
    delayedMoves: [],
    stats: [],
  };

  const endMatch = () => {
    sideEffectResults.matchHasEnded = true;
  };

  const endTurnForUser = (userId: UserId) => {
    sideEffectResults.beginTurn.delete(userId);
    sideEffectResults.endTurn.add(userId);

    // Note that this is not very efficient because we need to loop through all
    // delayed moves, and we call this for all users.
    sideEffectResults.delayedMoves.forEach((delayedMove, i) => {
      if (delayedMove.userId === userId) {
        sideEffectResults.delayedMoves.splice(i, 1);
        return false;
      }
    });
  };

  const turnsBegin: Turns["begin"] = (userIds, turnBeginOptions = {}) => {
    const { expiresIn, onExpiration } = turnBeginOptions;

    let expiresAt: number | undefined = undefined;

    userIds = ensureArray(userIds);

    for (const userId of userIds) {
      endTurnForUser(userId);
    }

    if (expiresIn !== undefined) {
      const ts = now + expiresIn;
      for (const userId of userIds) {
        // We don't do anything for bots, assuming that they will play quickly.
        if (meta.players.byId[userId]?.isBot) {
          // FIXME Add a test for this
          continue;
        }

        const { move, type } =
          "playerMove" in onExpiration
            ? { move: onExpiration.playerMove, type: "playerMove" as const }
            : { move: onExpiration.boardMove, type: "boardMove" as const };

        const { name, payload } = parseMove(move);
        sideEffectResults.delayedMoves.push({
          type,
          userId,
          ts,
          name,
          payload,
        });
      }
      expiresAt = ts;
    }

    for (const userId of userIds) {
      sideEffectResults.beginTurn.set(userId, { expiresAt });
      sideEffectResults.endTurn.delete(userId);
    }

    return { expiresAt };
  };

  const turnsEnd: Turns["end"] = (userIds) => {
    userIds = ensureArray(userIds);
    for (const userId of userIds) {
      endTurnForUser(userId);
    }
  };

  const delayMove = (
    name: string,
    ...rest: [number] | [unknown, number]
  ): { ts: number } => {
    const [payload, delay] = rest.length === 1 ? [undefined, rest[0]] : rest;

    const ts = new Date(now + delay).getTime();

    sideEffectResults.delayedMoves.push({
      type: "boardMove",
      name,
      payload,
      ts,
    });

    return { ts };
  };

  const logPlayerStat = (userId: UserId, key: string, value: number) => {
    if (!game.playerStats?.byId[key]) {
      throw new Error(`player stat "${key}" not defined`);
    }
    sideEffectResults.stats.push({ key, value, userId });
  };

  const logMatchStat = (key: string, value: number) => {
    if (!game.matchStats?.byId[key]) {
      throw new Error(`match stat "${key}" not defined`);
    }
    sideEffectResults.stats.push({ key, value });
  };

  const moveSideEffects: MoveSideEffects = {
    delayMove,
    turns: {
      begin: turnsBegin,
      beginAll: (options) => turnsBegin(meta.players.allIds, options),
      end: turnsEnd,
      endAll: () => turnsEnd(meta.players.allIds),
    },
    endMatch,
    logPlayerStat,
    logMatchStat,
  };

  return { moveSideEffects, sideEffectResults };
}

function getBoardMoveExecuteFunc<GS extends GameStateBase>(
  game: Game_<GS>,
  name: string,
): BoardExecute | undefined {
  const { boardMoves } = game;

  if (boardMoves === undefined || boardMoves[name] === undefined) {
    const optionalMoves = [INIT_MOVE, MATCH_WAS_ABORTED];
    if (!optionalMoves.includes(name)) {
      throw new Error(`unknown board move ${name}`);
    }
    return;
  }

  const moveDef = boardMoves[name];

  const { execute } = moveDef;

  if (!execute) {
    throw new Error(`"execute" function of board move "${name}" not defined`);
  }

  return execute;
}

export function executeBoardMove<GS extends GameStateBase>({
  name,
  payload,
  game,
  board,
  playerboards,
  secretboard,
  matchData,
  gameData,
  now,
  random,
  meta,
}: BoardMoveExecutionInput<GS>): MoveExecutionOutput {
  const execute = getBoardMoveExecuteFunc(game, name);

  const { moveSideEffects, sideEffectResults } = defineMoveSideEffects({
    game,
    meta,
    now,
  });

  const { output, patches, error } = tryProduceWithPatches(
    { board, playerboards, secretboard },
    ({ board, playerboards, secretboard }) => {
      if (!execute) {
        return;
      }
      execute({
        board,
        playerboards,
        secretboard,
        matchData,
        gameData,
        payload,
        ts: now,
        random,
        _: moveSideEffects,
        ...moveSideEffects,
      });
    },
  );

  if (error) {
    throw error as Error;
  }

  ({ board, playerboards, secretboard } = output);

  // Deal with the turns which modify `meta`.
  {
    const { beginTurn, endTurn } = sideEffectResults;

    const { meta: newMeta, patches: metaPatches } = updateMetaWithTurnInfo({
      meta,
      beginTurn,
      endTurn,
      now,
    });

    meta = newMeta;
    patches.push(...metaPatches);
  }

  return {
    board,
    playerboards,
    secretboard,
    meta,
    patches,
    ...sideEffectResults,
  };
}

export function updateMetaWithTurnInfo({
  meta,
  beginTurn,
  endTurn,
  now,
}: {
  meta: Meta;
  beginTurn: BeginTurn;
  endTurn: EndTurn;
  now: number;
}): { meta: Meta; patches: Patch[] } {
  const [newMeta, metaPatches] = produceWithPatches<{ meta: Meta }>(
    // Wrap `meta` in an object to to be able to merge with the board patches.
    { meta },
    (draft: { meta: Meta }) => {
      const { meta } = draft;

      for (const [userId, { expiresAt }] of beginTurn) {
        metaBeginTurn({
          meta,
          beginsAt: now,
          userId,
          expiresAt,
        });
      }

      for (const userId of endTurn) {
        metaEndTurn({
          meta,
          userId,
        });
      }
    },
  );

  return { meta: newMeta.meta, patches: metaPatches };
}
