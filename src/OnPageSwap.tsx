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

export default function OnPageSwap(props: OnPageSwapContainerProps): ReactElement | null {
    // 1. Initialize state with the current history state or fallback
    const [technicalName, setTechnicalName] = useState<string>("Unknown");

    useEffect(() => {
        // Guard: If not enabled, do not set up listeners
        if (!props.enabled || props.enabled.value !== true) {
            return;
        }

        // 2. Define the Reader Function
        const readTechnicalName = () => {
            const form = mx.ui.getContentForm();
            const formPath = form ? form.path : "";

            if (!formPath) return;

            // Logic provided:
            // var path = formPath.split('/');
            // var moduleName = path[0];
            // var pageName = path[1].split('.');
            // var documentName = pageName[0];

            const pathParts = formPath.split("/");
            if (pathParts.length >= 2) {
                const moduleName = pathParts[0];
                const pagePart = pathParts[1].split(".");
                const documentName = pagePart[0];

                // Constructing a standard technical name format: Module.Page
                const newName = `${moduleName}.${documentName}`;

                setTechnicalName(prev => {
                    if (newName !== prev) {
                        console.info(`OnPageSwap: Page change detected. New page: ${newName} (Module: ${moduleName}, Document: ${documentName})`);
                        return newName;
                    }
                    return prev;
                });
            }
        };

        // 3. Define the Observer (Backup Trigger)
        const targetNode = document.querySelector("title");
        const config = { childList: true, subtree: true, characterData: true };

        const observer = new MutationObserver(() => {
            // Slight delay to allow Mendix client to update the form object
            setTimeout(readTechnicalName, 10);
        });

        if (targetNode) {
            observer.observe(targetNode, config);
        }

        // 4. Primary Triggers
        // We delay slightly for state updates
        const handleLocationChange = () => setTimeout(readTechnicalName, 10);

        window.addEventListener("popstate", handleLocationChange);
        window.addEventListener("locationchange", handleLocationChange);

        // Initial read
        readTechnicalName();

        // 5. Cleanup
        return () => {
            observer.disconnect();
            window.removeEventListener("popstate", handleLocationChange);
            window.removeEventListener("locationchange", handleLocationChange);
        };
    }, [props.enabled?.value]);

    // 6. Guard: Only render if properly enabled
    if (!props.enabled || props.enabled.value !== true) {
        return null;
    }

    return <PageNameComponent className={props.class} pageName={technicalName} />;
}
