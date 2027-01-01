// «Мои проекты»: сохранить нарисованное и вернуться к нему.
//
// ПОЧЕМУ ОТДЕЛЬНЫЙ КОМПОНЕНТ. App.tsx и без того держит всё состояние
// конструктора. Работа со списком проектов — своя история со своими
// загрузками и ошибками, ей незачем жить в общем файле.
//
// ПОЧЕМУ КНОПКА «СОХРАНИТЬ» ОДНА. Клиент рисует мебель, а не работает в
// САПР: он не должен выбирать между «сохранить» и «сохранить как».
// Открыт проект — перезаписываем его, не открыт — создаём новый.

import { useCallback, useEffect, useState } from "react";

import {
  deleteProject,
  listProjects,
  type ProjectCard,
} from "../api";
import { useT } from "../i18n/useT";

interface Props {
  // Название текущего проекта (или автоподпись по изделию)
  title: string;
  // Открыт существующий проект — значит «Сохранить» перезапишет его
  currentId: string | null;
  saving: boolean;
  onSave: (name: string) => void;
  onOpen: (id: string) => void;
  // Сбросить привязку, если открытый проект удалили
  onForget: (id: string) => void;
}

function money(sum: number): string {
  return sum.toLocaleString("ru-RU");
}

function when(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("ru-RU", {
      day: "2-digit", month: "2-digit", year: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
}

export default function ProjectsBar({
  title, currentId, saving, onSave, onOpen, onForget,
}: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<ProjectCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    setError(null);
    listProjects()
      .then(setCards)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)));
  }, []);

  // Список подтягивается при открытии, а не при старте приложения:
  // клиенту, который просто рисует, лишний запрос не нужен
  useEffect(() => {
    if (open) refresh();
  }, [open, refresh]);

  const handleSave = useCallback(() => {
    const name = window.prompt(t("Название проекта"), title);
    // Отмена в диалоге — ничего не делаем. Пустое имя = имя по умолчанию
    if (name === null) return;
    onSave(name.trim() || title);
    if (open) refresh();
  }, [title, onSave, open, refresh]);

  const handleDelete = useCallback(async (card: ProjectCard) => {
    if (!window.confirm(`Удалить «${card.name}»? Это навсегда.`)) return;
    setBusy(true);
    try {
      await deleteProject(card.id);
      if (card.id === currentId) onForget(card.id);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [currentId, onForget, refresh]);

  return (
    <div className="projects-bar">
      <button className="theme-btn" onClick={handleSave} disabled={saving}
        title={t(currentId
          ? "Перезаписать открытый проект"
          : "Сохранить проект, чтобы вернуться к нему позже")}>
        {t(saving ? "Сохранение..."
          : currentId ? "💾 Сохранить" : "💾 Сохранить проект")}
      </button>
      <button className="theme-btn" onClick={() => setOpen((v) => !v)}
        title={t("Мои сохранённые проекты")}>
        {t("📁 Мои проекты")}
      </button>

      {open && (
        <div className="projects-drop panel">
          <div className="projects-head">
            <b>{t("Мои проекты")}</b>
            <button className="theme-btn" onClick={() => setOpen(false)}>✕</button>
          </div>

          {error && <div className="error">{error}</div>}
          {cards === null && !error && <div className="hint">{t("Загрузка...")}</div>}
          {cards?.length === 0 && (
            <div className="hint">
              {t("Пока пусто. Нарисуйте мебель и нажмите «Сохранить проект» — вернётесь к ней с любого устройства.")}
            </div>
          )}

          {cards?.map((card) => (
            <div key={card.id}
              className={`project-row${card.id === currentId ? " current" : ""}`}>
              <button className="project-open"
                onClick={() => { onOpen(card.id); setOpen(false); }}
                title={t("Открыть проект")}>
                {/* Сверху — то, как проект назвал сам клиент. Снизу
                    подпись изделия на языке смотрящего: по ней проект
                    узнают и те, кто языка автора не знает */}
                <span className="project-name">{card.name}</span>
                <span className="project-meta">
                  {card.title ? `${card.title} · ` : ""}
                  {card.price ? `${money(card.price)} ${t("сум")} · ` : ""}
                  {when(card.updated_at)}
                </span>
              </button>
              <button className="theme-btn project-del" disabled={busy}
                onClick={() => void handleDelete(card)} title={t("Удалить")}>
                🗑
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
