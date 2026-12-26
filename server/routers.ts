import { clearSession } from "./portableAuth";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { qoeRouter } from "./qoeRouter";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => { clearSession(ctx.res); return { success: true } as const; }),
  }),
  qoe: qoeRouter,
});
export type AppRouter = typeof appRouter;
