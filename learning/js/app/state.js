/* What more than one file changes while you use the lab. Each value is set in the file it belongs to */
export const app = {};
// Ends when another chapter opens: whatever a chapter hangs on the document, or watches, stops with it
app.page = new AbortController();
