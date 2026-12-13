import { Component, onMount } from "solid-js";
import { useMedia } from "../../hooks/useMedia";
import { checkForUpdate } from "../../utils/updater";

export const UpdateDialog: Component = () => {
    const { isDesktop } = useMedia();

    onMount(() => {
        if (!isDesktop || import.meta.env.DEV) return;
        void checkForUpdate({ silent: true });
    });

    return null;
};
