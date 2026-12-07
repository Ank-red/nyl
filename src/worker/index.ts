import type { WorkerEnv } from "../core/types.ts";

/**
 * ANKRED Nyl Cloudflare Worker ベースエントリポイント（Worktree 1 で API 実装）
 */
export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return env.ASSETS.fetch(request);
  },
};
