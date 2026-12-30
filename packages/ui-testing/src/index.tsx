import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { render as rtlRender, RenderResult } from "@testing-library/react";
import { ElementType, ReactNode } from "react";
import { createStore, useStore } from "zustand";

import { UserId } from "@lefun/core";
import { GameStateBase, MatchTester } from "@lefun/game";
import {
  setMakeMove,
  setUseSelector,
  setUseStore,
  UIState,
  Users,
} from "@lefun/ui";

export function getUIStateFromMatchTester({
  matchTester,
  userId,
}: {
  matchTester: MatchTester<any, any>;
  userId: UserId;
}): UIState {
  const { board, playerboards, meta } = matchTester;
  const users: Users = {};

  for (const userId of meta.players.allIds) {
    users[userId] = { username: `User ${userId}` };
  }

  return {
    userId,
    board,
    playerboard: playerboards[userId],
    meta,
    users,
    timeLatency: 0,
    timeDelta: 0,
  };
}

export function render(
  Board: ElementType,
  uiState: UIState<GameStateBase>,
  locale: string = "en",
): RenderResult {
  const userId = uiState.userId;
  // Sanity check
  if (userId == null) {
    throw new Error("userId should not be null");
  }

  // A real store, even though the state never changes: it makes unstable selectors
  // fail like they would in a match.
  const store = createStore(() => uiState);
  setMakeMove(() => {});
  setUseSelector(() => (selector) => {
    return useStore(store, selector);
  });

  setUseStore(() => uiState);

  i18n.loadAndActivate({
    locale,
    // TODO Actually load the game's messages for the given locale.
    messages: {},
  });

  const wrapper = ({ children }: { children: ReactNode }) => {
    return <I18nProvider i18n={i18n}>{children}</I18nProvider>;
  };
  return rtlRender(<Board userId={userId} />, { wrapper });
}
