import { DEMO } from "../config.js";
import * as live from "./chain.js";
import * as demo from "./demo.js";

const impl = DEMO ? demo : live;
export const reads = impl.reads;
export const write = impl.write;
export const invalidate = impl.invalidate;
export const mode = impl.mode;
