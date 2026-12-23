import { type BattleSearchInput, searchBattle } from "@/lib/battle/search";
self.onmessage = (
  event: MessageEvent<{
    revision: number;
    requestId: number;
    input: BattleSearchInput;
  }>,
) => {
  const { requestId, revision, input } = event.data;
  try {
    self.postMessage({ requestId, revision, result: searchBattle(input) });
  } catch {
    self.postMessage({ requestId, revision, error: "Search unavailable." });
  }
};
