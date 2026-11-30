import { loadCase } from "../../core/case.ts";
import { setup } from "./setup.ts";
import { score } from "./rubric.ts";

export default loadCase(import.meta.dirname!, { setup, score });
