# Peer Review: OnPageSwap Mendix Widget

## Summary

This is a Mendix pluggable widget that detects client-side page navigation by monkey-patching the History API and observing `<title>` mutations. It extracts the technical page name (e.g., `Module.PageName`) and renders it in a `<div>`. The approach is clever, but there are several issues ranging from a fundamental design gap to cleanup items.

---

## Critical Issues

### 1. Widget does not match its stated purpose

**Files:** `src/OnPageSwap.xml:6`, `package.json:5`

The description says **"Trigger action on page swap"**, but the widget has no `action` property. It only displays the page name in a `<div>`. To fulfill its stated purpose, the widget needs an `ActionValue` property so a Mendix nanoflow/microflow can be called on page change:

```xml
<!-- Missing from OnPageSwap.xml -->
<property key="onPageSwap" type="action">
    <caption>On page swap</caption>
    <description>Action to trigger when a page swap is detected.</description>
</property>
```

And in the component, the action would be executed:

```typescript
if (newName !== prev) {
    props.onPageSwap?.execute();
    return newName;
}
```

Without this, the widget is a debug display tool, not a "trigger action on page swap" widget.

### 2. Memory leak: `setTimeout` callbacks are never cancelled on unmount

**File:** `src/OnPageSwap.tsx:78,87`

The cleanup function disconnects the observer and removes event listeners, but any pending `setTimeout` callbacks from lines 78 and 87 will still fire after unmount, calling `setTechnicalName` on an unmounted component:

```typescript
// These create timeouts that aren't tracked or cleared:
const observer = new MutationObserver(() => {
    setTimeout(readTechnicalName, 10);  // line 78 - not cleaned up
});

const handleLocationChange = () => setTimeout(readTechnicalName, 10);  // line 87 - not cleaned up
```

Fix: store timeout IDs and clear them in the cleanup:

```typescript
const timeoutIds: number[] = [];
const delayedRead = () => {
    timeoutIds.push(window.setTimeout(readTechnicalName, 10));
};

// In cleanup:
return () => {
    timeoutIds.forEach(id => clearTimeout(id));
    observer.disconnect();
    // ...
};
```

### 3. History API monkey-patch executes at module load time, outside React lifecycle

**File:** `src/OnPageSwap.tsx:11-28`

The patch runs as a **module-level side effect** the moment the file is imported, regardless of whether the widget is enabled or even mounted. This means:

- If `enabled` is `false`, the History API is still patched.
- The patch is permanent and persists even if the widget is removed from the page.
- Other widgets or libraries that also patch `pushState`/`replaceState` may conflict.

Consider moving the patch into the `useEffect` and providing a way to restore the originals on cleanup, or at minimum document this as an intentional design tradeoff.

---

## Major Issues

### 4. No null safety for the `mx` global

**File:** `src/OnPageSwap.tsx:42`

```typescript
const form = mx.ui.getContentForm();
```

If `mx` or `mx.ui` is not yet available (e.g., during initial page load, or in a test environment), this will throw a `TypeError`. Add a guard:

```typescript
if (typeof mx === "undefined" || !mx.ui?.getContentForm) return;
```

### 5. Unused dependencies

**File:** `package.json:32,29`

- `classnames` (line 32) is imported nowhere in the codebase.
- `@types/big.js` (line 29) has no `big.js` usage anywhere.

These should be removed to keep the bundle clean and reduce supply-chain risk.

### 6. Widget renders visible debug output in production

**File:** `src/components/PageNameComponent.tsx:9`

The widget renders the technical page name in a visible `<div>`. This appears to be debug/development output, but there is no mechanism to hide it in production. If the widget's purpose is to trigger an action (per the description), it should render nothing (`null`) or at least offer a `visible` property to control this.

### 7. `offlineCapable="true"` is misleading

**File:** `src/OnPageSwap.xml:1`

The widget depends on `mx.ui.getContentForm()`, the History API, and DOM mutation observation, all of which require the Mendix client runtime and a browser environment. Marking it `offlineCapable` suggests it works in Mendix offline-first (native) apps, which is unlikely. This should be `false` unless tested in offline scenarios.

---

## Moderate Issues

### 8. CSS file contains leftover template class

**File:** `src/ui/OnPageSwap.css:4`

```css
.widget-hello-world {

}
```

This is a leftover from the Mendix widget scaffolding template. It should either be removed or replaced with the actual class used by the widget (`.mx-page-name-debug`).

### 9. No debouncing of rapid navigation events

**File:** `src/OnPageSwap.tsx:76-90`

Rapid page changes (e.g., programmatic redirects) will fire multiple events, each spawning a `setTimeout`. There is no debounce logic, so `readTechnicalName` may be called many times in quick succession. A simple debounce or "latest only" pattern would prevent unnecessary state updates and console noise.

### 10. `console.info` on every page change in production

**File:** `src/OnPageSwap.tsx:64`

```typescript
console.info(`OnPageSwap: Page change detected. New page: ${newName} ...`);
```

This is useful for development but noisy in production. Consider gating it behind a debug flag, using `console.debug` (which can be filtered), or removing it.

### 11. `TabIndex` system property serves no purpose

**File:** `src/OnPageSwap.xml:18`

The widget renders a non-interactive `<div>`. It has no focusable elements, so `TabIndex` does nothing. Remove it to avoid confusing Studio Pro users.

### 12. `readTechnicalName` does not handle malformed paths

**File:** `src/OnPageSwap.tsx:53-57`

If `formPath` has an unexpected format (e.g., no `/`, or a deep path like `A/B/C.page.xml`), the parsing logic may silently produce wrong results. A regex-based approach would be more robust:

```typescript
const match = formPath.match(/^([^/]+)\/([^.]+)/);
if (match) {
    const [, moduleName, documentName] = match;
    // ...
}
```

---

## Minor Issues

### 13. `editorConfig.ts` is mostly unused boilerplate

**File:** `src/OnPageSwap.editorConfig.ts`

About 100 lines of type definitions and commented-out functions from the scaffolding template. The large block of preview-related types (`ImageProps`, `ContainerProps`, `DropZoneProps`, etc.) are unused. Trim this to only what is needed: the `getProperties` function and its direct dependencies.

### 14. Preview function destructures props to empty object

**File:** `src/OnPageSwap.editorPreview.tsx:5`

```typescript
export function preview({ }: OnPageSwapPreviewProps): ReactElement {
```

Use `_props` or remove the destructuring to make intent clear:

```typescript
export function preview(_props: OnPageSwapPreviewProps): ReactElement {
```

### 15. No widget icon

**File:** `src/OnPageSwap.xml:7`

```xml
<icon/>
```

An empty icon makes the widget hard to identify in the Studio Pro toolbox. Add an SVG icon.

### 16. Copyright attribution is generic

**File:** `package.json:6`

```json
"copyright": "© Mendix Technology BV 2022. All rights reserved."
```

This is the scaffolding default. Since the author is "Daryl" and the package namespace is "kobeon", the copyright should reflect the actual owner and year.

### 17. Unnecessary `react-native` resolution

**File:** `package.json:37,42`

This is a web-only widget (`supportedPlatform="Web"`). The `react-native` resolution and override are unnecessary and can be removed.

### 18. No automated tests

There are zero test files in the project. At minimum, unit tests should cover:

- `readTechnicalName` path parsing logic with various input formats
- The enabled/disabled guard behavior
- Event listener registration and cleanup

---

## Summary Table

| # | Severity | Issue |
|---|----------|-------|
| 1 | **Critical** | No action property - widget cannot trigger actions despite its name |
| 2 | **Critical** | `setTimeout` callbacks leak on unmount |
| 3 | **Critical** | History patch is a permanent module-level side effect |
| 4 | **Major** | No null check on `mx` global - will crash if unavailable |
| 5 | **Major** | Unused dependencies (`classnames`, `@types/big.js`) |
| 6 | **Major** | Renders visible debug output with no way to hide it |
| 7 | **Major** | `offlineCapable="true"` is likely incorrect |
| 8 | **Moderate** | CSS has leftover `.widget-hello-world` from template |
| 9 | **Moderate** | No debouncing of rapid navigation events |
| 10 | **Moderate** | `console.info` is noisy for production |
| 11 | **Moderate** | `TabIndex` system property is useless on this widget |
| 12 | **Moderate** | Path parsing does not handle edge cases |
| 13 | **Minor** | Editor config is mostly unused boilerplate |
| 14 | **Minor** | Empty destructuring in preview function |
| 15 | **Minor** | No widget icon for Studio Pro toolbox |
| 16 | **Minor** | Copyright is from scaffolding template |
| 17 | **Minor** | Unnecessary `react-native` resolution for web-only widget |
| 18 | **Minor** | No automated tests |

## Recommended Priority

The most impactful improvement would be **adding an `ActionValue` property** so the widget can actually trigger a nanoflow/microflow on page change, which is what its name and description promise. The `setTimeout` leak and `mx` null safety issues should also be addressed before shipping to production.
