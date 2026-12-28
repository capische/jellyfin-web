import 'webcomponents.js/webcomponents-lite';

/**
 * Upstream's `emby-…` controls are elements of the old custom elements standard, which browsers since Chromium 80 leave to a polyfill
 * (webcomponents.js). It walks every element added to or taken from the page, in script, to find them: about a third of the script of a
 * press that opens a title (12x, ip.41), and the whole document again for each control registered as the app starts. Here the browser finds them
 * with one selector, and they are upgraded, attached and detached by the polyfill's own code, in the same order (ip.42).
 */
interface Upgraded extends Element {
    __upgraded__?: boolean;
    __attached?: boolean;
    detachedCallback?: () => void;
}
interface Definition { is?: string }
interface Polyfill {
    ready?: boolean;
    /** Only where the browser has no such elements of its own. */
    registry?: Record<string, Definition>;
    upgrade: (node: Element, attached: boolean) => unknown;
    attached: (node: Element) => void;
    upgradeSubtree: (node: ParentNode, attached: boolean) => void;
}
const polyfill = (window as unknown as { CustomElements: Polyfill }).CustomElements;
const page = document as unknown as Document & { __observer?: MutationObserver; registerElement: (name: string, options?: object) => unknown };

let selector = '';
let known = 0;
/** A control that extends a plain element is told by its `is`; any other is an element of its own name. */
const controls = () => {
    const names = Object.keys(polyfill.registry!);
    if (names.length !== known) {
        known = names.length;
        selector = ['[is]', ...names.filter(name => !polyfill.registry![name].is)].join();
    }
    return selector;
};

const added = (node: Element, attached: boolean) => {
    if (!polyfill.upgrade(node, attached) && attached) polyfill.attached(node);
};
const addedUnder = (root: ParentNode, attached: boolean) => {
    // One that an earlier control threw out as it was made is not in the page any more.
    for (const node of root.querySelectorAll(controls())) if (root.contains(node)) added(node, attached);
};
const detached = (node: Upgraded) => {
    if (!node.__upgraded__ || !node.__attached) return;
    node.__attached = false;
    node.detachedCallback?.();
};

const changed = (records: MutationRecord[]) => {
    for (const { addedNodes, removedNodes } of records) {
        for (const node of addedNodes) {
            if (!(node instanceof Element)) continue;
            added(node, true);
            addedUnder(node, true);
        }
        for (const node of removedNodes) {
            if (!(node instanceof Element)) continue;
            detached(node);
            node.querySelectorAll(controls()).forEach(detached);
        }
    }
};

let installed = false;
const install = () => {
    const slow = page.__observer;
    if (installed || !polyfill.ready || !polyfill.registry || !slow) return;
    installed = true;
    const waiting = slow.takeRecords();
    slow.disconnect();
    const quick = new MutationObserver(changed);
    quick.observe(document, { childList: true, subtree: true });
    page.__observer = quick;
    polyfill.upgradeSubtree = addedUnder;
    const register = page.registerElement.bind(document);
    page.registerElement = (name, options) => {
        // Not `ready`, it does not walk the document for it.
        polyfill.ready = false;
        try {
            return register(name, options);
        } finally {
            polyfill.ready = true;
            addedUnder(document, true);
        }
    };
    changed(waiting);
};

// The polyfill starts at one of these, if it has not yet; its listener is the earlier one.
install();
for (const starts of ['HTMLImportsLoaded', 'DOMContentLoaded']) window.addEventListener(starts, install);
