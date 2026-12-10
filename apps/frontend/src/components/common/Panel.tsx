import { Component, ComponentProps, JSX, splitProps } from "solid-js";
import { cn } from "../../utils/style";

type Props = {
    children: JSX.Element;
};

export const Panel: Component<Props & ComponentProps<"div">> = (props) => {
    const [local, other] = splitProps(props, ["children", "class"]);
    return (
        <div {...other} class={cn("card p-5", local.class)}>
            {local.children}
        </div>
    );
};

export const PanelHeader: Component<Props> = (props) => {
    return (
        <h2 class="mb-4 text-[15px] font-semibold tracking-tight text-neutral-100 leading-none">
            {props.children}
        </h2>
    );
};
