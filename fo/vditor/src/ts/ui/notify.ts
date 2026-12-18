/**
 * Hands a message to the page that hosts the editor (`options.notify`), which shows it as one of its
 * own notifications: the editor draws no popup of its own. Messages written as HTML lists (upload
 * errors) become plain text, one item per line.
 */
export const notify = (vditor: IVditor, message: string, level: "info" | "warning" | "error" = "info") => {
    if (!message) {
        return;
    }
    const doc = new DOMParser().parseFromString(message, "text/html");
    const items = Array.from(doc.querySelectorAll("li"), (li) => li.textContent?.trim()).filter(Boolean);
    const text = (items.length ? items.join("\n") : doc.body.textContent || "").trim();
    if (!text) {
        return;
    }
    if (vditor.options.notify) {
        vditor.options.notify(text, level);
    } else {
        console[level === "info" ? "log" : level === "warning" ? "warn" : "error"](text);
    }
};
