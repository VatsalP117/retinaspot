import type { Scene } from "../src/types.ts";
import { admin } from "./admin.ts";
import { chat } from "./chat.ts";
import { editor } from "./editor.ts";
import { form } from "./form.ts";
import { kanban } from "./kanban.ts";
import { spreadsheet } from "./spreadsheet.ts";

export const SCENES: Record<string, Scene> = {
  [spreadsheet.name]: spreadsheet,
  [editor.name]: editor,
  [chat.name]: chat,
  [form.name]: form,
  [admin.name]: admin,
  [kanban.name]: kanban,
};
