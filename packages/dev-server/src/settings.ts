import type { GameSettings_, MatchSettings } from "@lefun/core";

/*
 * Match settings with a valid value for every game setting.
 *
 * The given settings can come from an older version of the game, saved in the local
 * storage: settings may have been added or removed since, and options renamed.
 */
export function validMatchSettings({
  gameSettings,
  matchSettings = {},
}: {
  gameSettings: GameSettings_ | undefined;
  matchSettings?: MatchSettings;
}): MatchSettings {
  if (!gameSettings) {
    return {};
  }
  return Object.fromEntries(
    gameSettings.allIds.map((key) => {
      const { options, defaultValue } = gameSettings.byId[key]!;
      const value = matchSettings[key];
      const isValid = options.some((option) => option.value === value);
      return [key, isValid ? value! : defaultValue];
    }),
  );
}
