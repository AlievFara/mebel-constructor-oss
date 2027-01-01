import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Порт бэкенда берётся из окружения: если 8000 занял зависший uvicorn
// (частая беда с --reload), поднимаем API на другом порту и запускаем
// фронт как MEBEL_API_PORT=8001 npm run dev — ничего не переписывая.
const API = `http://127.0.0.1:${process.env.MEBEL_API_PORT ?? 8000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API, changeOrigin: true },
      // Фото декоров лежат на бэкенде (data/textures) и раздаются
      // как /static/... — без прокси текстуры в 3D не загрузятся
      "/static": { target: API, changeOrigin: true },
    },
  },
});
