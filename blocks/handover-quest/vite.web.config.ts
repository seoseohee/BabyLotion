import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"

/** 개발 서버에서만 가짜 Claude를 앱보다 먼저 불러온다. */
const fakeClaude: Plugin = {
  name: "fake-claude",
  apply: "serve",
  transformIndexHtml: {
    order: "pre",
    handler: () => [{ tag: "script", attrs: { type: "module", src: "/dev/fake-claude.ts" }, injectTo: "head-prepend" }],
  },
}

// 웹 화면은 파일 하나로 묶는다. 읽고 고치기 쉽게 압축하지 않는다.
export default defineConfig({
  plugins: [react(), viteSingleFile(), fakeClaude],
  server: { host: "127.0.0.1", port: 5173, open: false, fs: { allow: ["../.."] } },
  build: { outDir: "dist-web", minify: false, rollupOptions: { input: "web.html" } },
})
