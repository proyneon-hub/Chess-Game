import { joinServerMatch } from "@/lib/serverMatches";
import { matchSettings, guestMutation, noStore } from "@/lib/serverHttp";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const params = await context.params;
  return guestMutation(
    request,
    matchSettings,
    "Invalid request.",
    async (session, settings) => {
      const result = await joinServerMatch(
        params.id,
        session.playerId,
        settings.court,
      );
      return noStore(
        result.match
          ? { ...result.match, error: result.error }
          : { error: result.error },
        result.status,
      );
    },
  );
}
