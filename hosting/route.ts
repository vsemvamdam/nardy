import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { handle } from "./server.mjs";
export async function POST(request: Request) {
  const user = await getChatGPTUser();
  return handle(request, env.DB, user?.userId || null, { ICE_SERVERS_JSON: (env as unknown as Record<string, unknown>).ICE_SERVERS_JSON });
}
export async function GET(request: Request) { return handle(request, env.DB); }
