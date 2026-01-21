import { ReactElement, createElement, useEffect, useState } from "react";
import { OnPageSwapContainerProps } from "../typings/OnPageSwapProps";
import { PageNameComponent } from "./components/PageNameComponent";
import "./ui/OnPageSwap.css";

// Monkey Patch: Mendix uses history.pushState, which doesn't trigger a native event.
// We wrap it to dispatch a custom 'locationchange' event.
// We use a flag to prevent double-patching if the widget is re-loaded.
const HISTORY_PATCH_KEY = "__MENDIX_WIDGET_HISTORY_PATCHED__";

if (!(window.history as any)[HISTORY_PATCH_KEY]) {
    const originalPushState = window.history.pushState;
    const originalReplaceState = window.history.replaceState;

    window.history.pushState = function (...args) {
        const result = originalPushState.apply(this, args);
        window.dispatchEvent(new Event("locationchange"));
        return result;
    };

    window.history.replaceState = function (...args) {
        const result = originalReplaceState.apply(this, args);
        window.dispatchEvent(new Event("locationchange"));
        return result;
    };

    (window.history as any)[HISTORY_PATCH_KEY] = true;
}

export function OnPageSwap(props: OnPageSwapContainerProps): ReactElement | null {
    // 1. Initialize state with the current history state or fallback
    const [technicalName, setTechnicalName] = useState<string>(() => {
        return (window.history.state as any)?.pageName || "Unknown";
    });

    useEffect(() => {
        // 2. Define the Reader Function
        const readTechnicalName = () => {
            const currentName = (window.history.state as any)?.pageName;
            setTechnicalName(prev => {
                if (currentName && currentName !== prev) {
                    return currentName;
                }
                return prev;
            });
        };

        // 3. Define the Observer (Backup Trigger)
        const targetNode = document.querySelector("title");
        const config = { childList: true, subtree: true, characterData: true };

        const observer = new MutationObserver(() => {
            readTechnicalName();
        });

        if (targetNode) {
            observer.observe(targetNode, config);
        }

        // 4. Primary Triggers
        window.addEventListener("popstate", readTechnicalName);
        window.addEventListener("locationchange", readTechnicalName);

        // Initial read
        readTechnicalName();

        // 5. Cleanup
        return () => {
            observer.disconnect();
            window.removeEventListener("popstate", readTechnicalName);
            window.removeEventListener("locationchange", readTechnicalName);
        };
    }, []);

    // 6. Guard: Only render if properly enabled
    if (!props.enabled || props.enabled.value !== true) {
        return null;
    }

    return <PageNameComponent className={props.class} pageName={technicalName} />;
}
