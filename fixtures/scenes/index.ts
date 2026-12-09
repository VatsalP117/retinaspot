import type { Scene } from "../src/types.ts";
import { spreadsheet } from "./spreadsheet.ts";

export const SCENES: Record<string, Scene> = {
  [spreadsheet.name]: spreadsheet,
};
