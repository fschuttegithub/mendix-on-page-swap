import { ReactElement, createElement } from "react";
import { OnPageSwapContainerProps } from "../typings/OnPageSwapProps";
import { PageNameComponent } from "./components/PageNameComponent";
import "./ui/OnPageSwap.css";

export function OnPageSwap(props: OnPageSwapContainerProps): ReactElement | null {
    if (props.enabled && props.enabled.value === false) {
        return null;
    }

    return <PageNameComponent className={props.class} />;
}
