import { Router } from "express";
import { generateRouter } from "./generate.ts";
import { gradeRouter } from "./grade.ts";
import { healthRouter } from "./health.ts";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use("/api", generateRouter);
apiRouter.use("/api", gradeRouter);
