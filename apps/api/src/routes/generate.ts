import { Router } from "express";
import { generate } from "../endpoints/generate.ts";

export const generateRouter = Router();

generateRouter.post("/generate", generate);
