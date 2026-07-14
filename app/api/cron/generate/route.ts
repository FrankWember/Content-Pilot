import { jsonData, jsonError } from "@/lib/api";
import { runGenerate } from "@/lib/generation/generate-run";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Daily draft generation cron (MVP-9). GET + Bearer CRON_SECRET (§4.3);
 * service-role client is allowed here only (§4.2).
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
    const generate = await runGenerate({ db });
    log.info({
      scope: "cron.generate",
      message: `generate: ${generate.succeeded}/${generate.processed} users, ${generate.draftsCreated} drafts, ${generate.itemsSkipped} skipped`,
    });
    return jsonData(generate);
  } catch (err) {
    log.error({ scope: "cron.generate", message: "cron run crashed", error: err });
    return jsonError(500, "internal", "Generation run failed — see server logs.");
  }
}
