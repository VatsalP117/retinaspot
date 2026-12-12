import type { Scene } from "../src/types.ts";
import { chat } from "./chat.ts";
import { editor } from "./editor.ts";
import { form } from "./form.ts";
import { spreadsheet } from "./spreadsheet.ts";

export const SCENES: Readonly<Record<string, Scene>> = {
  [spreadsheet.id]: spreadsheet,
  [editor.id]: editor,
  [chat.id]: chat,
  [form.id]: form,
};
