import path from "node:path";
import { SECTIONS } from "./profile-fields";

export const KEYS = SECTIONS.flatMap((s) => s.fields.map((f) => f.key));

export const RESUME_TYPES = [".pdf", ".doc", ".docx"];

// Résumés are kept outside public/, so they are only served to their signed-in owner.
export const resumePath = (userId: string) =>
  path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "resumes", userId.replace(/\W/g, ""));
