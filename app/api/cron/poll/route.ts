import { jsonData, jsonError } from "@/lib/api";
import { runPoll } from "@/lib/ingest/poll";
import { runSummarize } from "@/lib/llm/summarize";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Feed polling + summarization cron (MVP-5, MVP-8). Vercel Cron invokes with
 * GET and, because the CRON_SECRET env var is set, sends
 * `Authorization: Bearer ${CRON_SECRET}` (§4.3). Acts across users, so this is
 * one of the two routes allowed the service-role client (§4.2).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300; // hobby plans clamp lower — see DEPLOY.md

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return jsonError(401, "unauthenticated", "Missing or invalid cron secret.");
  }

  const db = createAdminClient();
  try {
    const poll = await runPoll({ db });
    const summarize = await runSummarize({ db });
    log.info({
      scope: "cron.poll",
      message: `poll: ${poll.succeeded}/${poll.processed} feeds, ${poll.itemsInserted} new items; summarize: ${summarize.succeeded}/${summarize.processed}`,
    });
    return jsonData({ poll, summarize });
  } catch (err) {
    log.error({ scope: "cron.poll", message: "cron run crashed", error: err });
    return jsonError(500, "internal", "Poll run failed — see server logs.");
  }
}
