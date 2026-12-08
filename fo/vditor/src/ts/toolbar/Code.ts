import {Constants} from "../constants";
import {processToolbar} from "../ir/process";
import {getEventName} from "../util/compatibility";
import {toolbarEvent} from "../wysiwyg/toolbarEvent";
import {MenuItem} from "./MenuItem";

/**
 * One button for both kinds of code: a click inserts a code block, Alt+click (Option on a Mac) inline
 * code. With the caret in inline code, the button is current and a click, with Alt or not, removes it.
 */
export class Code extends MenuItem {
    constructor(vditor: IVditor, menuItem: IMenuItem) {
        // no prefix: MenuItem then adds no click of its own
        super(vditor, {...menuItem, prefix: undefined});
        const btn = this.element.children[0] as HTMLElement;
        btn.addEventListener(getEventName(), (event: MouseEvent) => {
            event.preventDefault();
            if (btn.classList.contains(Constants.CLASS_MENU_DISABLED)) {
                return;
            }
            // current only in inline code: in a code block, the button is disabled
            const inline = event.altKey || btn.classList.contains("vditor-menu--current");
            // the editors pick the action from the button's data-type
            btn.setAttribute("data-type", inline ? "inline-code" : "code");
            try {
                if (vditor.currentMode === "wysiwyg") {
                    toolbarEvent(vditor, btn, event);
                } else if (vditor.currentMode === "ir") {
                    processToolbar(vditor, btn, inline ? "`" : menuItem.prefix || "",
                        inline ? "`" : menuItem.suffix || "");
                }
            } finally {
                btn.setAttribute("data-type", "code");
            }
        });
    }
}
