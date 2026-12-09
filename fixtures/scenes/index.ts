import type { Scene } from "../src/types.ts";
import { chat } from "./chat.ts";
import { editor } from "./editor.ts";
import { form } from "./form.ts";
import { spreadsheet } from "./spreadsheet.ts";

export const SCENES: Record<string, Scene> = {
  [spreadsheet.name]: spreadsheet,
  [editor.name]: editor,
  [chat.name]: chat,
  [form.name]: form,
};
