import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// 노션에 바로 저장하는 웹사이트의 화면. 서버(server/)가 dist-site를 보여 준다.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist-site", emptyOutDir: true, rollupOptions: { input: "site.html" } },
})
