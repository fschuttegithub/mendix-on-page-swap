import { ReactElement, createElement, useEffect, useState } from "react";

export interface PageNameComponentProps {
    className?: string;
}

// Monkey Patch: Mendix uses history.pushState, which doesn't trigger a native event.
// We wrap it to dispatch a custom 'locationchange' event.
// We use a flag to prevent double-patching if the widget is re-loaded.
const HISTORY_PATCH_KEY = "__MENDIX_WIDGET_HISTORY_PATCHED__";

if (!(window.history as any)[HISTORY_PATCH_KEY]) {
    const originalPushState = window.history.pushState;
    window.history.pushState = function (...args) {
        const result = originalPushState.apply(this, args);
        window.dispatchEvent(new Event("locationchange"));
        return result;
    };
    (window.history as any)[HISTORY_PATCH_KEY] = true;
}

export function PageNameComponent(props: PageNameComponentProps): ReactElement {
    // 1. Initialize state with the current history state or fallback
    const [technicalName, setTechnicalName] = useState<string>(() => {
        return (window.history.state as any)?.pageName || "Unknown";
    });

    useEffect(() => {
        // 2. Define the Reader Function
        // This function extracts the exact Studio Pro name
        const readTechnicalName = () => {
            const currentName = (window.history.state as any)?.pageName;
            // Only update state if it actually changed to prevent loops
            setTechnicalName(prev => {
                if (currentName && currentName !== prev) {
                    return currentName;
                }
                return prev;
            });
        };

        // 3. Define the Observer (Backup Trigger)
        // We watch the <title> tag. When it changes, we know navigation happened.
        const targetNode = document.querySelector("title");
        const config = { childList: true, subtree: true, characterData: true };

        const observer = new MutationObserver(() => {
            readTechnicalName();
        });

        if (targetNode) {
            observer.observe(targetNode, config);
        }

        // 4. Primary Triggers: PopState (Browser Back/Forward) + LocationChange (Menu Nav)
        window.addEventListener("popstate", readTechnicalName);
        window.addEventListener("locationchange", readTechnicalName);

        // Initial read in case of late mount
        readTechnicalName();

        // 5. Cleanup
        return () => {
            observer.disconnect();
            window.removeEventListener("popstate", readTechnicalName);
            window.removeEventListener("locationchange", readTechnicalName);
        };
    }, []); // Empty dependency array ensures this persists across layout updates

    return <div className={`mx-page-name-debug ${props.className || ""}`}>{technicalName}</div>;
}
