import { NextRequest } from "next/server";
import { createServerMatch, tooManyOpenInvites } from "@/lib/serverMatches";
import { matchSettings, guestMutation, noStore } from "@/lib/serverHttp";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  return guestMutation(
    request,
    matchSettings,
    "Invalid request.",
    async (session, settings) =>
      (await tooManyOpenInvites(session.playerId))
        ? noStore({ error: "Too many open invites. Try again later." }, 429)
        : noStore(
            await createServerMatch(session.playerId, settings.court),
            201,
          ),
  );
}
