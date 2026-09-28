import { Router } from "express";
import { health } from "../endpoints/health.ts";

export const healthRouter = Router();

healthRouter.get("/health", health);
