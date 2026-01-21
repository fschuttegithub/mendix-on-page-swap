import { ReactElement, createElement } from "react";

export interface PageNameComponentProps {
    className?: string;
    pageName: string;
}

export function PageNameComponent({ className, pageName }: PageNameComponentProps): ReactElement {
    return <div className={`mx-page-name-debug ${className || ""}`}>{pageName}</div>;
}
