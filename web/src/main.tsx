import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import SiteApp from "./site/SiteApp";
import "./styles.css";

// Одно приложение, два входа — так просил автор проекта: «модульно».
//
//   /                 — сайт площадки (конструктор внутри, баннером)
//   /constructor      — конструктор ОТДЕЛЬНО, во весь экран
//   #admin            — дашборд каталога (внутри конструктора)
//
// ЗАЧЕМ ОСТАВЛЕН ОТДЕЛЬНЫЙ АДРЕС КОНСТРУКТОРА. Во-первых, по нему ходит
// самопроверка и ручные прогоны 3D — ломать этот путь нельзя. Во-вторых,
// мастеру удобнее работать в конструкторе без сайта вокруг: он приходит
// считать раскрой, а не смотреть рекламу.
function pickRoot(): React.ReactElement {
  const path = window.location.pathname.replace(/\/+$/, "");
  const constructorOnly = path === "/constructor"
    || window.location.hash === "#admin";
  return constructorOnly ? <App /> : <SiteApp />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {pickRoot()}
  </React.StrictMode>,
);
