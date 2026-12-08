import {getEventName} from "../util/compatibility";
import {FindBar} from "../ui/FindBar";
import {isReadOnly} from "../util/readOnly";
import {MenuItem} from "./MenuItem";

export class Find extends MenuItem {
    constructor(vditor: IVditor, menuItem: IMenuItem) {
        super(vditor, menuItem);

        const btn = this.element.children[0] as HTMLElement;

        let findBar: FindBar | null = null;

        const getOrCreateBar = () => {
            if (!findBar) {
                findBar = new FindBar(vditor);
                vditor.toolbar.element.appendChild(findBar.element);
            }
            return findBar;
        };

        vditor.revealFindMatch = (text: string, index: number) => getOrCreateBar().revealMatch(text, index);
        vditor.hideFindBar = () => {
            if (findBar?.isVisible()) {
                findBar.hide();
            }
        };

        // search (Ctrl+F, the button) or search and replace (Ctrl+H, Alt+click on the button, Option on
        // a Mac): the selected text becomes the search; the same again, on the bar it opened, closes it
        const toggle = (replace: boolean) => {
            const bar = getOrCreateBar();
            if (bar.isVisible() && bar.isReplaceExpanded() === replace) {
                bar.hide();
                return;
            }
            bar.seedFromSelection();
            if (replace) {
                if (bar.isVisible()) {
                    bar.focusReplaceInput();
                } else {
                    bar.showReplace();
                }
            } else if (bar.isVisible()) {
                bar.focusFindOnly();
            } else {
                bar.show(true);
            }
        };

        btn.addEventListener(getEventName(), (e) => {
            e.preventDefault();
            toggle((e as MouseEvent).altKey && !isReadOnly(vditor));
        });

        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "f") {
                e.preventDefault();
                toggle(false);
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key === "h") {
                e.preventDefault();
                // a read-only page (a folder's listing): nothing to replace
                if (!isReadOnly(vditor)) {
                    toggle(true);
                }
            }
        });
    }
}
