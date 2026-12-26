export function handle(request: Request, db: D1Database | undefined, accountId?: string | null, env?: { ICE_SERVERS_JSON?: unknown, defaultIce?: () => Promise<unknown> }): Promise<Response>
