import { Router } from "express";
import { grade } from "../endpoints/grade.ts";

export const gradeRouter = Router();

gradeRouter.post("/grade", grade);
