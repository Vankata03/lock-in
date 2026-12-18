import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import { resolve } from "node:path";

export default defineConfig({
    plugins: [solidPlugin()],
    define: {
        APP_VERSION: JSON.stringify(process.env.npm_package_version),
    },
    server: {
        port: 3000,
        watch: {
            ignored: ['**/src-tauri/target/**'],
        },
    },
    build: {
        target: "esnext",
        rollupOptions: {
            // Main window and the in-game overlay.
            input: {
                main: resolve(__dirname, "index.html"),
                overlay: resolve(__dirname, "overlay.html"),
            },
        },
    },
});
