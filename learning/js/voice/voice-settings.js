/* What you chose for the voices, kept in this browser */
export const detail = document.getElementById("detail");
export { V } from "lab/core";
const KEY = "lab-reader";
export let cfg = {};
try { cfg = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* defaults */ }
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* private mode */ } };
