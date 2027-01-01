// Словарь интерфейса. Ключ — русский текст (см. i18n/index.ts).
//
// Термины мебельные, а не бытовые: «фасад» это не «дверь», «цоколь» не
// «подставка». Клиент в Ташкенте и мастер должны понимать друг друга,
// а не гадать, что имел в виду переводчик.

import type { Lang } from "./index";

export type Entry = Partial<Record<Lang, string>>;

export const DICT: Record<string, Entry> = {
  // --- Шапка и общее ---
  "Конструктор мебели": {
    uz: "Mebel konstruktori", tr: "Mobilya tasarımcısı",
    en: "Furniture designer", zh: "家具设计器" },
  "Свернуть конструктор": {
    uz: "Konstruktorni yopish", tr: "Tasarımcıyı kapat",
    en: "Close the designer", zh: "收起设计器" },
  "Переключить тему": {
    uz: "Mavzuni almashtirish", tr: "Temayı değiştir",
    en: "Switch theme", zh: "切换主题" },
  "Язык": { uz: "Til", tr: "Dil", en: "Language", zh: "语言" },
  "Закрыть каталог": {
    uz: "Katalogni yopish", tr: "Kataloğu kapat",
    en: "Close catalogue", zh: "关闭目录" },
  "Удалить": { uz: "O‘chirish", tr: "Sil", en: "Delete", zh: "删除" },
  "сум": { uz: "so‘m", tr: "som", en: "UZS", zh: "苏姆" },

  // --- Проекты ---
  "💾 Сохранить": {
    uz: "💾 Saqlash", tr: "💾 Kaydet",
    en: "💾 Save", zh: "💾 保存" },
  "💾 Сохранить проект": {
    uz: "💾 Loyihani saqlash", tr: "💾 Projeyi kaydet",
    en: "💾 Save project", zh: "💾 保存项目" },
  "Сохранить проект, чтобы вернуться к нему позже": {
    uz: "Keyinroq qaytish uchun loyihani saqlang",
    tr: "Sonra devam etmek için projeyi kaydedin",
    en: "Save the project to come back to it later",
    zh: "保存项目，稍后可继续编辑" },
  "Перезаписать открытый проект": {
    uz: "Ochiq loyihani qayta yozish",
    tr: "Açık projenin üzerine yaz",
    en: "Overwrite the open project", zh: "覆盖当前项目" },
  "Сохранение...": {
    uz: "Saqlanmoqda...", tr: "Kaydediliyor...",
    en: "Saving...", zh: "保存中…" },
  "Мои сохранённые проекты": {
    uz: "Saqlangan loyihalarim", tr: "Kayıtlı projelerim",
    en: "My saved projects", zh: "我的项目" },
  "Мои проекты": {
    uz: "Loyihalarim", tr: "Projelerim",
    en: "My projects", zh: "我的项目" },
  "📁 Мои проекты": {
    uz: "📁 Loyihalarim", tr: "📁 Projelerim",
    en: "📁 My projects", zh: "📁 我的项目" },
  "Открыть проект": {
    uz: "Loyihani ochish", tr: "Projeyi aç",
    en: "Open project", zh: "打开项目" },
  "Название проекта": {
    uz: "Loyiha nomi", tr: "Proje adı",
    en: "Project name", zh: "项目名称" },
  "Мой проект": {
    uz: "Mening loyiham", tr: "Projem",
    en: "My project", zh: "我的项目" },
  "Загрузка...": {
    uz: "Yuklanmoqda...", tr: "Yükleniyor...",
    en: "Loading...", zh: "加载中…" },
  "Пока пусто. Нарисуйте мебель и нажмите «Сохранить проект» — вернётесь к ней с любого устройства.": {
    uz: "Hozircha bo‘sh. Mebel chizing va «Loyihani saqlash» tugmasini "
      + "bosing — istalgan qurilmadan qaytasiz.",
    tr: "Henüz boş. Mobilyanızı çizin ve «Projeyi kaydet»e basın — istediğiniz cihazdan geri dönersiniz.",
    en: "Nothing here yet. Design your furniture and press “Save project” "
      + "— you can return to it from any device.",
    zh: "暂无项目。设计家具后点击“保存项目”，即可在任意设备继续。" },

  // --- Комнаты и типы мебели ---
  "Спальня": { uz: "Yotoqxona", tr: "Yatak odası",
               en: "Bedroom", zh: "卧室" },
  "Кухня": { uz: "Oshxona", tr: "Mutfak", en: "Kitchen", zh: "厨房" },
  "Офис": { uz: "Ofis", tr: "Ofis", en: "Office", zh: "办公室" },
  "Шкаф": { uz: "Shkaf", tr: "Dolap", en: "Wardrobe", zh: "衣柜" },
  "Тумба": { uz: "Tumba", tr: "Komodin", en: "Cabinet", zh: "斗柜" },
  "Трюмо": { uz: "Tryumo", tr: "Tuvalet masası",
             en: "Dressing table", zh: "梳妆台" },
  "Гардеробная": { uz: "Garderob", tr: "Giyinme odası",
                   en: "Walk-in wardrobe", zh: "衣帽间" },
  "Стеллаж": { uz: "Stellaj", tr: "Raf sistemi",
               en: "Shelving unit", zh: "置物架" },
  "Рабочий стол": { uz: "Ish stoli", tr: "Çalışma masası",
                    en: "Desk", zh: "办公桌" },
  "Кухонный гарнитур": { uz: "Oshxona garnituri", tr: "Mutfak takımı",
                         en: "Kitchen set", zh: "整体厨房" },
  "Напольный": { uz: "Pastki qator", tr: "Alt sıra",
                 en: "Base row", zh: "地柜" },
  "Навесной": { uz: "Osma qator", tr: "Üst sıra",
                en: "Wall row", zh: "吊柜" },

  // --- Техника ---
  "Холодильник": { uz: "Muzlatgich", tr: "Buzdolabı",
                   en: "Fridge", zh: "冰箱" },
  "Плита": { uz: "Plita", tr: "Ocak", en: "Cooker", zh: "灶具" },
  "Вытяжка": { uz: "So‘rg‘ich", tr: "Davlumbaz",
               en: "Cooker hood", zh: "抽油烟机" },
  "Посудомойка": { uz: "Idish yuvish mashinasi", tr: "Bulaşık makinesi",
                   en: "Dishwasher", zh: "洗碗机" },
  "Стиральная машина": { uz: "Kir yuvish mashinasi", tr: "Çamaşır makinesi",
                         en: "Washing machine", zh: "洗衣机" },

  // --- Виды и фасады на сцене ---
  "Вид": { uz: "Ko‘rinish", tr: "Görünüm", en: "View", zh: "视图" },
  "Спереди": { uz: "Oldindan", tr: "Önden", en: "Front", zh: "正视" },
  "Сбоку": { uz: "Yondan", tr: "Yandan", en: "Side", zh: "侧视" },
  "Сверху": { uz: "Ustdan", tr: "Üstten", en: "Top", zh: "俯视" },
  "Фасады": { uz: "Fasadlar", tr: "Kapaklar",
              en: "Facades", zh: "门板" },
  "Прозрачные": { uz: "Shaffof", tr: "Saydam",
                  en: "Transparent", zh: "半透明" },
  "Без фасадов": { uz: "Fasadsiz", tr: "Kapaksız",
                   en: "No facades", zh: "无门板" },
  "Показать размеры на модели": {
    uz: "Modelda o‘lchamlarni ko‘rsatish",
    tr: "Ölçüleri model üzerinde göster",
    en: "Show dimensions on the model", zh: "在模型上显示尺寸" },
  "Советы мастера": {
    uz: "Usta maslahatlari", tr: "Usta uyarıları",
    en: "Craftsman’s notes", zh: "工匠提示" },
  "Вернуть кадр": {
    uz: "Kadrni tiklash", tr: "Görünümü sıfırla",
    en: "Reset the view", zh: "重置视角" },
  "Размеры": { uz: "O‘lchamlar", tr: "Ölçüler",
               en: "Dimensions", zh: "尺寸" },
  "Закрыть все открытые фасады": {
    uz: "Ochiq fasadlarning barchasini yopish",
    tr: "Açık kapakların tümünü kapat",
    en: "Close all open facades", zh: "关闭所有已打开的门板" },
  "Закрыть всё": { uz: "Hammasini yopish", tr: "Tümünü kapat",
                   en: "Close all", zh: "全部关闭" },
  "Нажми на дверцу или ящик — откроется.": {
    uz: "Eshik yoki tortmani bosing — ochiladi.",
    tr: "Kapağa veya çekmeceye tıklayın — açılır.",
    en: "Click a door or drawer — it will open.",
    zh: "点击门板或抽屉即可打开。" },
  "Нажми на полку — настроишь секцию.": {
    uz: "Tokchani bosing — seksiyani sozlaysiz.",
    tr: "Rafa tıklayın — bölmeyi ayarlarsınız.",
    en: "Click a shelf to configure the section.",
    zh: "点击搁板即可设置该分区。" },
  "— двойной клик развернёт": {
    uz: "— ikki marta bosish burib qo‘yadi",
    tr: "— çift tıklama döndürür",
    en: "— double-click to rotate",
    zh: "— 双击可旋转" },

  // --- Пресеты секции ---
  "Полки за дверцей": {
    uz: "Eshik ortidagi tokchalar", tr: "Kapak arkası raflar",
    en: "Shelves behind a door", zh: "带门搁板" },
  "3 полки, закрыто дверцей": {
    uz: "3 ta tokcha, eshik bilan yopilgan",
    tr: "3 raf, kapaklı",
    en: "3 shelves behind a door", zh: "3 层搁板，带门" },
  "Открытые полки": {
    uz: "Ochiq tokchalar", tr: "Açık raflar",
    en: "Open shelves", zh: "开放搁板" },
  "3 полки без дверцы": {
    uz: "Eshiksiz 3 ta tokcha", tr: "Kapaksız 3 raf",
    en: "3 shelves, no door", zh: "3 层搁板，无门" },
  "Ящики": { uz: "Tortmalar", tr: "Çekmeceler",
             en: "Drawers", zh: "抽屉" },
  "3 ящика на всю секцию": {
    uz: "Butun seksiyaga 3 ta tortma",
    tr: "Bölmenin tamamında 3 çekmece",
    en: "3 drawers filling the section", zh: "3 个抽屉占满分区" },
  "Ящики + дверца": {
    uz: "Tortmalar + eshik", tr: "Çekmeceler + kapak",
    en: "Drawers + door", zh: "抽屉 + 门板" },
  "Ящики снизу, дверца сверху": {
    uz: "Pastda tortmalar, tepada eshik",
    tr: "Altta çekmeceler, üstte kapak",
    en: "Drawers below, door above", zh: "下抽屉，上门板" },
  "Штанга для одежды": {
    uz: "Kiyim uchun shtanga", tr: "Askı borusu",
    en: "Clothes rail", zh: "挂衣杆" },
  "Штанга и полка сверху": {
    uz: "Shtanga va tepada tokcha", tr: "Askı borusu ve üstünde raf",
    en: "Rail with a shelf above", zh: "挂衣杆，上方带搁板" },
  "Пусто": { uz: "Bo‘sh", tr: "Boş", en: "Empty", zh: "空置" },
  "Открытая ниша без наполнения": {
    uz: "To‘ldirgichsiz ochiq nisha",
    tr: "İç donanımsız açık göz",
    en: "Open niche, no fittings", zh: "无内配的开放格" },

  // --- Схемы стеллажа ---
  "Открытый": { uz: "Ochiq", tr: "Açık", en: "Open", zh: "全开放" },
  "Классика: все секции открыты, полки на равном шаге": {
    uz: "Klassika: barcha seksiyalar ochiq, tokchalar teng qadamda",
    tr: "Klasik: tüm bölmeler açık, raflar eşit aralıklı",
    en: "Classic: all sections open, shelves evenly spaced",
    zh: "经典款：全部分区开放，搁板等距" },
  "Открытые + закрытые": {
    uz: "Ochiq + yopiq", tr: "Açık + kapalı",
    en: "Open + closed", zh: "开放 + 封闭" },
  "Центр закрыт дверцей, по краям открытые полки —": {
    uz: "Markaz eshik bilan yopiq, chetlarda ochiq tokchalar —",
    tr: "Orta kapaklı, kenarlarda açık raflar —",
    en: "Closed centre, open shelves at the sides —",
    zh: "中间带门，两侧开放搁板 —" },
  "вещи прячутся, книги на виду": {
    uz: "narsalar yashirinadi, kitoblar ko‘rinib turadi",
    tr: "eşyalar saklanır, kitaplar görünür",
    en: "clutter hidden, books on display",
    zh: "杂物隐藏，书籍展示" },
  "Асимметрия": { uz: "Assimetriya", tr: "Asimetri",
                  en: "Asymmetry", zh: "非对称" },
  "Секции разной ширины и с разным числом полок —": {
    uz: "Turli kenglikdagi va turli sondagi tokchali seksiyalar —",
    tr: "Farklı genişlikte ve farklı raf sayılı bölmeler —",
    en: "Sections of different widths and shelf counts —",
    zh: "分区宽度与层数各不相同 —" },
  "стеллаж читается как арт-объект": {
    uz: "stellaj art-obyekt kabi ko‘rinadi",
    tr: "raf sistemi bir sanat nesnesi gibi durur",
    en: "the unit reads as an art object",
    zh: "整体如同一件艺术品" },
  "Витрина": { uz: "Vitrina", tr: "Vitrin",
               en: "Display case", zh: "展示柜" },
  "Стеклянные фасады со стеклянными полками и подсветкой": {
    uz: "Shisha tokchalar va yoritish bilan shisha fasadlar",
    tr: "Cam raflı ve aydınlatmalı cam kapaklar",
    en: "Glass facades with glass shelves and lighting",
    zh: "玻璃门板配玻璃搁板与灯带" },
  "С ящиками": { uz: "Tortmalar bilan", tr: "Çekmeceli",
                 en: "With drawers", zh: "带抽屉" },
  "Внизу закрытая база с ящиками, сверху открытые полки": {
    uz: "Pastda tortmali yopiq baza, tepada ochiq tokchalar",
    tr: "Altta çekmeceli kapalı gövde, üstte açık raflar",
    en: "Closed drawer base below, open shelves above",
    zh: "下部封闭抽屉柜，上部开放搁板" },
  "Узкие секции": { uz: "Tor seksiyalar", tr: "Dar bölmeler",
                    en: "Narrow sections", zh: "窄分区" },
  "Много узких секций — журналы, папки, коллекции": {
    uz: "Ko‘p tor seksiyalar — jurnallar, papkalar, to‘plamlar",
    tr: "Çok sayıda dar bölme — dergiler, klasörler, koleksiyonlar",
    en: "Many narrow sections — magazines, folders, collections",
    zh: "多个窄格：杂志、文件夹、收藏品" },

  // --- Цена и документация ---
  "Цена изделия": { uz: "Mahsulot narxi", tr: "Ürün fiyatı",
                    en: "Product price", zh: "产品价格" },
  "Цена от мастеров": {
    uz: "Ustalardan narx", tr: "Ustalardan fiyat",
    en: "Price from craftsmen", zh: "工匠报价" },
  "Ориентировочная цена площадки": {
    uz: "Platformaning taxminiy narxi",
    tr: "Platformun yaklaşık fiyatı",
    en: "Indicative platform price", zh: "平台参考价" },
  "Видно только вам как мастеру": {
    uz: "Faqat sizga, usta sifatida, ko‘rinadi",
    tr: "Yalnızca usta olarak size görünür",
    en: "Visible to you as a craftsman only",
    zh: "仅工匠本人可见" },
  "Скачать PDF-документацию": {
    uz: "PDF hujjatlarni yuklab olish",
    tr: "PDF teknik dosyayı indir",
    en: "Download PDF documentation", zh: "下载 PDF 图纸" },
  "Генерация...": { uz: "Yaratilmoqda...", tr: "Oluşturuluyor...",
                    en: "Generating...", zh: "生成中…" },
  "Документация доступна после оплаты": {
    uz: "Hujjatlar to‘lovdan keyin mavjud",
    tr: "Teknik dosya ödemeden sonra açılır",
    en: "Documentation is available after payment",
    zh: "付款后可获取图纸" },

  // --- Режимы и разделы панели ---
  "Просто": { uz: "Oddiy", tr: "Basit", en: "Simple", zh: "简易" },
  "Профи": { uz: "Professional", tr: "Profesyonel",
             en: "Pro", zh: "专业" },
  "Что делаем": { uz: "Nima yasaymiz", tr: "Ne yapıyoruz",
                  en: "What we are making", zh: "制作内容" },
  "Габариты": { uz: "O‘lchamlar", tr: "Dış ölçüler",
                en: "Overall size", zh: "整体尺寸" },
  "Секции и наполнение": {
    uz: "Seksiyalar va to‘ldirish", tr: "Bölmeler ve iç donanım",
    en: "Sections and fittings", zh: "分区与内配" },
  "Что внутри": { uz: "Ichida nima bor", tr: "İçinde ne var",
                  en: "What is inside", zh: "内部结构" },
  "Вид дверей": { uz: "Eshiklar turi", tr: "Kapak tipi",
                  en: "Door type", zh: "门板类型" },
  "Материалы": { uz: "Materiallar", tr: "Malzemeler",
                 en: "Materials", zh: "材料" },
  "Цвет и материал": { uz: "Rang va material", tr: "Renk ve malzeme",
                       en: "Colour and material", zh: "颜色与材质" },
  "Комната и окна": { uz: "Xona va derazalar", tr: "Oda ve pencereler",
                      en: "Room and windows", zh: "房间与窗户" },
  "Техника, ТВ и свет": {
    uz: "Texnika, TV va yorug‘lik", tr: "Beyaz eşya, TV ve aydınlatma",
    en: "Appliances, TV and lighting", zh: "家电、电视与灯光" },
  "Разместить в комнате": {
    uz: "Xonaga joylashtirish", tr: "Odaya yerleştir",
    en: "Place in the room", zh: "在房间中摆放" },
  "Комплектация гарнитура": {
    uz: "Garnitur tarkibi", tr: "Mutfak takımı içeriği",
    en: "Kitchen set contents", zh: "整体厨房配置" },
  "Тумба и опции": { uz: "Tumba va imkoniyatlar", tr: "Gövde ve seçenekler",
                     en: "Pedestal and options", zh: "柜体与选项" },
  "Схема стеллажа": { uz: "Stellaj sxemasi", tr: "Raf düzeni",
                      en: "Shelving layout", zh: "置物架方案" },
  "Настраиваю сейчас": {
    uz: "Hozir sozlanmoqda", tr: "Şu an ayarlanıyor",
    en: "Currently editing", zh: "正在设置" },

  // --- Размеры ---
  "Ширина": { uz: "Kenglik", tr: "Genişlik", en: "Width", zh: "宽度" },
  "Высота": { uz: "Balandlik", tr: "Yükseklik", en: "Height", zh: "高度" },
  "Глубина": { uz: "Chuqurlik", tr: "Derinlik", en: "Depth", zh: "进深" },
  "Ширина, мм": { uz: "Kenglik, mm", tr: "Genişlik, mm",
                  en: "Width, mm", zh: "宽度 (mm)" },
  "Высота, мм": { uz: "Balandlik, mm", tr: "Yükseklik, mm",
                  en: "Height, mm", zh: "高度 (mm)" },
  "Глубина, мм": { uz: "Chuqurlik, mm", tr: "Derinlik, mm",
                   en: "Depth, mm", zh: "进深 (mm)" },
  "мм": { uz: "mm", tr: "mm", en: "mm", zh: "mm" },
  "шт": { uz: "dona", tr: "adet", en: "pcs", zh: "个" },
  "Уменьшить": { uz: "Kamaytirish", tr: "Azalt",
                 en: "Decrease", zh: "减少" },
  "Увеличить": { uz: "Oshirish", tr: "Artır",
                 en: "Increase", zh: "增加" },
  "Закрыть": { uz: "Yopish", tr: "Kapat", en: "Close", zh: "关闭" },
  "мебель": { uz: "mebel", tr: "mobilya", en: "furniture", zh: "家具" },

  // --- Секции ---
  "Сколько секций": { uz: "Nechta seksiya", tr: "Kaç bölme",
                      en: "Number of sections", zh: "分区数量" },
  "Сколько полок": { uz: "Nechta tokcha", tr: "Kaç raf",
                     en: "Number of shelves", zh: "搁板数量" },
  "Сколько ящиков": { uz: "Nechta tortma", tr: "Kaç çekmece",
                      en: "Number of drawers", zh: "抽屉数量" },
  "Ящики в секции": { uz: "Seksiyadagi tortmalar",
                      tr: "Bölmedeki çekmeceler",
                      en: "Drawers in the section", zh: "分区内抽屉" },
  "Ящики, шт": { uz: "Tortmalar, dona", tr: "Çekmece, adet",
                 en: "Drawers, pcs", zh: "抽屉（个）" },
  "Ящиков": { uz: "Tortmalar", tr: "Çekmece sayısı",
              en: "Drawers", zh: "抽屉数" },
  "Ящиков в тумбе": { uz: "Tumbadagi tortmalar", tr: "Gövdedeki çekmece sayısı",
                      en: "Drawers in the pedestal", zh: "柜体抽屉数" },
  "Полки (открыто)": { uz: "Tokchalar (ochiq)", tr: "Raflar (açık)",
                       en: "Shelves (open)", zh: "搁板（开放）" },
  "Дверца": { uz: "Eshik", tr: "Kapak", en: "Door", zh: "门板" },
  "Дверца сверху": { uz: "Tepada eshik", tr: "Üstte kapak",
                     en: "Door on top", zh: "上部门板" },
  "Дверца снизу": { uz: "Pastda eshik", tr: "Altta kapak",
                    en: "Door at the bottom", zh: "下部门板" },
  "Глубина секции": { uz: "Seksiya chuqurligi", tr: "Bölme derinliği",
                      en: "Section depth", zh: "分区进深" },
  "Глубина секции, мм": {
    uz: "Seksiya chuqurligi, mm", tr: "Bölme derinliği, mm",
    en: "Section depth, mm", zh: "分区进深 (mm)" },
  "Высота от пола, мм": {
    uz: "Poldan balandlik, mm", tr: "Yerden yükseklik, mm",
    en: "Height from floor, mm", zh: "离地高度 (mm)" },
  "Штанга: высота от пола, мм": {
    uz: "Shtanga: poldan balandlik, mm",
    tr: "Askı borusu: yerden yükseklik, mm",
    en: "Rail: height from floor, mm", zh: "挂衣杆离地高度 (mm)" },
  "Что поставить внутрь": {
    uz: "Ichiga nima qo‘yiladi", tr: "İçine ne konulacak",
    en: "What to put inside", zh: "内部配置" },

  // --- Фасады ---
  "Фасад": { uz: "Fasad", tr: "Kapak", en: "Facade", zh: "门板" },
  "Фасады (двери и ящики)": {
    uz: "Fasadlar (eshiklar va tortmalar)",
    tr: "Kapaklar (kapak ve çekmeceler)",
    en: "Facades (doors and drawers)", zh: "门板（门与抽屉）" },
  "Глухой": { uz: "Yopiq", tr: "Düz", en: "Solid", zh: "实心" },
  "Рамочный": { uz: "Ramali", tr: "Çerçeveli", en: "Framed", zh: "框架" },
  "Рамка+стекло": { uz: "Rama + shisha", tr: "Çerçeve + cam",
                    en: "Frame + glass", zh: "框架+玻璃" },
  "Решётка": { uz: "Panjara", tr: "Kafes", en: "Lattice", zh: "格栅" },
  "Открывание": { uz: "Ochilishi", tr: "Açılış",
                  en: "Opening", zh: "开启方式" },
  "Распашное": { uz: "Ochiladigan", tr: "Menteşeli",
                 en: "Hinged", zh: "平开" },
  "Подъёмное ↑": { uz: "Ko‘tariladigan ↑", tr: "Yukarı açılır ↑",
                   en: "Lift-up ↑", zh: "上翻 ↑" },
  "Откидное ↓": { uz: "Pastga ochiladigan ↓", tr: "Aşağı açılır ↓",
                  en: "Drop-down ↓", zh: "下翻 ↓" },
  "Купе (раздвижные)": { uz: "Kupe (surilma)", tr: "Sürgülü",
                         en: "Sliding", zh: "推拉门" },
  "Открыта, %": { uz: "Ochiq, %", tr: "Açıklık, %",
                  en: "Open, %", zh: "开启度 %" },
  "Профилей на полотне": {
    uz: "Qanotdagi profillar", tr: "Kanat başına profil",
    en: "Profiles per leaf", zh: "每扇分隔型材" },

  // --- Классика и декор ---
  "Резной декор": { uz: "O‘ymakor bezak", tr: "Oymalı süsleme",
                    en: "Carved decor", zh: "雕花装饰" },
  "Розетка": { uz: "Rozetka", tr: "Rozet",
               en: "Rosette", zh: "玫瑰饰" },
  "Картуш": { uz: "Kartush", tr: "Kartuş",
              en: "Cartouche", zh: "徽饰" },
  "Резьба по канту": { uz: "Qirra bo‘ylab o‘ymakorlik",
                       tr: "Kenar oyması",
                       en: "Edge carving", zh: "边缘雕刻" },
  "Карниз сверху": { uz: "Tepada karniz", tr: "Üstte korniş",
                     en: "Cornice on top", zh: "顶部线条" },
  "Гладкий": { uz: "Silliq", tr: "Düz", en: "Plain", zh: "素面" },
  "Гладкая": { uz: "Silliq", tr: "Düz", en: "Plain", zh: "素面" },
  "Резной": { uz: "O‘ymakor", tr: "Oymalı", en: "Carved", zh: "雕花" },
  "С зубчиками": { uz: "Tishchalar bilan", tr: "Diş süslemeli",
                   en: "With dentils", zh: "带齿饰" },
  "Вид пилястры": { uz: "Pilyastra turi", tr: "Sütun tipi",
                    en: "Pilaster style", zh: "罗马柱样式" },
  "Каннелюры": { uz: "Kannelyuralar", tr: "Yivli",
                 en: "Fluted", zh: "凹槽" },
  "С капителью": { uz: "Kapitel bilan", tr: "Başlıklı",
                   en: "With capital", zh: "带柱头" },
  "Отделка фасада": { uz: "Fasad pardozi", tr: "Kapak yüzeyi",
                      en: "Facade finish", zh: "门板工艺" },
  "Патина": { uz: "Patina", tr: "Patina", en: "Patina", zh: "做旧" },
  "Глянец": { uz: "Yaltiroq", tr: "Parlak",
              en: "Gloss", zh: "亮光" },
  "Реечный": { uz: "Reykali", tr: "Çıtalı",
               en: "Slatted", zh: "木格栅" },
  "Матовый": { uz: "Mat", tr: "Mat", en: "Matte", zh: "哑光" },

  // --- Стекло и решётки ---
  "Тон стекла": { uz: "Shisha toni", tr: "Cam tonu",
                  en: "Glass tint", zh: "玻璃色调" },
  "Прозрачное": { uz: "Shaffof", tr: "Şeffaf",
                  en: "Clear", zh: "透明" },
  "Бронза": { uz: "Bronza", tr: "Bronz", en: "Bronze", zh: "古铜" },
  "Графит": { uz: "Grafit", tr: "Grafit", en: "Graphite", zh: "石墨灰" },
  "Матовое": { uz: "Matlangan", tr: "Buzlu",
               en: "Frosted", zh: "磨砂" },
  "Профиль вокруг стекла": {
    uz: "Shisha atrofidagi profil", tr: "Cam çevresi profili",
    en: "Profile around the glass", zh: "玻璃边框型材" },
  "Без профиля": { uz: "Profilsiz", tr: "Profilsiz",
                   en: "No profile", zh: "无型材" },
  "Серебро": { uz: "Kumush", tr: "Gümüş", en: "Silver", zh: "银色" },
  "Рисунок раскладки": { uz: "Bo‘lgich naqshi", tr: "Cam çıtası deseni",
                         en: "Glazing bar pattern", zh: "格条图案" },
  "Прямая сетка": { uz: "To‘g‘ri to‘r", tr: "Düz kafes",
                    en: "Straight grid", zh: "直格" },
  "Арка": { uz: "Arka", tr: "Kemer", en: "Arch", zh: "拱形" },
  "Дуги ромбом": { uz: "Romb shaklidagi yoylar", tr: "Baklava yaylar",
                   en: "Diamond arcs", zh: "菱形弧线" },
  "Песочные часы": { uz: "Qum soati", tr: "Kum saati",
                     en: "Hourglass", zh: "沙漏形" },
  "Готика": { uz: "Gotika", tr: "Gotik", en: "Gothic", zh: "哥特式" },
  "Ромб": { uz: "Romb", tr: "Baklava", en: "Diamond", zh: "菱形" },
  "Раскладка: колонок": { uz: "Bo‘lgich: ustunlar",
                          tr: "Cam çıtası: sütun",
                          en: "Glazing bars: columns", zh: "格条：列数" },
  "Раскладка: рядов": { uz: "Bo‘lgich: qatorlar", tr: "Cam çıtası: sıra",
                        en: "Glazing bars: rows", zh: "格条：行数" },
  "Узор решётки": { uz: "Panjara naqshi", tr: "Kafes deseni",
                    en: "Lattice pattern", zh: "格栅图案" },
  "Сетка": { uz: "To‘r", tr: "Kafes", en: "Grid", zh: "网格" },
  "Жалюзи": { uz: "Jalyuzi", tr: "Panjur", en: "Louvre", zh: "百叶" },
  "Ротанг": { uz: "Rotang", tr: "Rattan", en: "Rattan", zh: "藤编" },

  // --- Материалы ---
  "Тип материала (корпус и фасады)": {
    uz: "Material turi (korpus va fasadlar)",
    tr: "Malzeme tipi (gövde ve kapaklar)",
    en: "Material type (body and facades)", zh: "材料类型（柜体与门板）" },
  "ЛДСП 16мм": { uz: "LDSP 16mm", tr: "Melamin suntalam 16mm",
                 en: "Melamine chipboard 16mm", zh: "三聚氰胺板 16mm" },
  "МДФ 19мм": { uz: "MDF 19mm", tr: "MDF 19mm",
                en: "MDF 19mm", zh: "中纤板 19mm" },
  "МДФ": { uz: "MDF", tr: "MDF", en: "MDF", zh: "中纤板" },
  "Материал": { uz: "Material", tr: "Malzeme",
                en: "Material", zh: "材料" },
  "Материал столешницы": {
    uz: "Ish stoli usti materiali", tr: "Tezgâh malzemesi",
    en: "Countertop material", zh: "台面材料" },
  "Декор корпуса (доска)": {
    uz: "Korpus dekori (taxta)", tr: "Gövde deseni (levha)",
    en: "Body decor (board)", zh: "柜体饰面（板材）" },
  "Декор фасадов": { uz: "Fasadlar dekori", tr: "Kapak deseni",
                     en: "Facade decor", zh: "门板饰面" },
  "Корпус": { uz: "Korpus", tr: "Gövde", en: "Body", zh: "柜体" },
  "Выбрать цвет": { uz: "Rangni tanlash", tr: "Renk seç",
                    en: "Pick a colour", zh: "选择颜色" },

  // --- Ручки ---
  "Ручки": { uz: "Dastalar", tr: "Kulplar",
             en: "Handles", zh: "拉手" },
  "Модель ручек": { uz: "Dasta modeli", tr: "Kulp modeli",
                    en: "Handle model", zh: "拉手款式" },
  "Покрытие ручек": { uz: "Dasta qoplamasi", tr: "Kulp kaplaması",
                      en: "Handle finish", zh: "拉手表面" },
  "Цвет ручек": { uz: "Dasta rangi", tr: "Kulp rengi",
                  en: "Handle colour", zh: "拉手颜色" },
  "Скоба": { uz: "Skoba", tr: "Kulp", en: "Bow handle", zh: "弓形拉手" },
  "Рейлинг": { uz: "Reyling", tr: "Ray kulp",
               en: "Rail handle", zh: "杆形拉手" },
  "Кнопка": { uz: "Tugma", tr: "Düğme kulp", en: "Knob", zh: "圆头拉手" },
  "Профиль": { uz: "Profil", tr: "Gizli profil kulp",
               en: "Profile (Gola)", zh: "隐形拉手" },
  "Хром": { uz: "Xrom", tr: "Krom", en: "Chrome", zh: "铬色" },
  "Чёрный": { uz: "Qora", tr: "Siyah", en: "Black", zh: "黑色" },
  "Золото": { uz: "Oltin", tr: "Altın", en: "Gold", zh: "金色" },
  "Белый": { uz: "Oq", tr: "Beyaz", en: "White", zh: "白色" },
  "Латунь": { uz: "Latun", tr: "Pirinç", en: "Brass", zh: "黄铜" },
  "Петли": { uz: "Petlyalar", tr: "Menteşeler",
             en: "Hinges", zh: "铰链" },

  // --- Зеркало ---
  "Зеркало": { uz: "Ko‘zgu", tr: "Ayna", en: "Mirror", zh: "镜子" },
  "Форма зеркала": { uz: "Ko‘zgu shakli", tr: "Ayna biçimi",
                     en: "Mirror shape", zh: "镜子形状" },
  "Прямоуг.": { uz: "To‘rtburchak", tr: "Dikdörtgen",
                en: "Rectangular", zh: "矩形" },
  "Овал": { uz: "Oval", tr: "Oval", en: "Oval", zh: "椭圆" },
  "Круг": { uz: "Doira", tr: "Yuvarlak", en: "Round", zh: "圆形" },
  "Диаметр, мм": { uz: "Diametri, mm", tr: "Çap, mm",
                   en: "Diameter, mm", zh: "直径 (mm)" },

  // --- Комната ---
  "Цвет стен": { uz: "Devor rangi", tr: "Duvar rengi",
                 en: "Wall colour", zh: "墙面颜色" },
  "Тон пола": { uz: "Pol toni", tr: "Zemin tonu",
                en: "Floor tone", zh: "地面色调" },
  "Покрытие пола": { uz: "Pol qoplamasi", tr: "Zemin kaplaması",
                     en: "Floor finish", zh: "地面材质" },
  "Доска": { uz: "Taxta", tr: "Ahşap tahta", en: "Planks", zh: "木地板" },
  "Паркет ёлочкой": { uz: "Yolka parket", tr: "Balıksırtı parke",
                      en: "Herringbone parquet", zh: "人字拼地板" },
  "Плитка": { uz: "Kafel", tr: "Fayans", en: "Tiles", zh: "瓷砖" },
  "Ламинат": { uz: "Laminat", tr: "Laminat",
               en: "Laminate", zh: "强化地板" },
  "Дверь в комнату": { uz: "Xonaga eshik", tr: "Oda kapısı",
                       en: "Room door", zh: "房门" },
  "Стена": { uz: "Devor", tr: "Duvar", en: "Wall", zh: "墙面" },
  "Задняя": { uz: "Orqa", tr: "Arka", en: "Back", zh: "后墙" },
  "Передняя": { uz: "Old", tr: "Ön", en: "Front", zh: "前墙" },
  "Левая": { uz: "Chap", tr: "Sol", en: "Left", zh: "左墙" },
  "Правая": { uz: "O‘ng", tr: "Sağ", en: "Right", zh: "右墙" },
  "Слева": { uz: "Chapdan", tr: "Solda", en: "Left", zh: "左侧" },
  "Справа": { uz: "O‘ngdan", tr: "Sağda", en: "Right", zh: "右侧" },
  // «Сверху» уже есть выше — как название вида на сцене. Слово одно,
  // и в панели оно значит то же направление, поэтому второй записи нет
  "Снизу": { uz: "Pastdan", tr: "Alttan", en: "Bottom", zh: "下方" },
  "Нет": { uz: "Yo‘q", tr: "Yok", en: "None", zh: "无" },
  "Сдвиг по стене, мм": {
    uz: "Devor bo‘ylab siljish, mm", tr: "Duvar boyunca kaydırma, mm",
    en: "Offset along the wall, mm", zh: "沿墙偏移 (mm)" },
  "От пола, мм": { uz: "Poldan, mm", tr: "Yerden, mm",
                   en: "From the floor, mm", zh: "离地 (mm)" },
  "Позиция X, мм": { uz: "X pozitsiya, mm", tr: "X konumu, mm",
                     en: "Position X, mm", zh: "X 位置 (mm)" },
  "Позиция Z, мм": { uz: "Z pozitsiya, mm", tr: "Z konumu, mm",
                     en: "Position Z, mm", zh: "Z 位置 (mm)" },
  "Центр экрана от пола, мм": {
    uz: "Ekran markazi poldan, mm", tr: "Ekran merkezi yerden, mm",
    en: "Screen centre from floor, mm", zh: "屏幕中心离地 (mm)" },
  "Диагональ": { uz: "Diagonal", tr: "Ekran boyutu",
                 en: "Screen size", zh: "屏幕尺寸" },
  "Люстра": { uz: "Qandil", tr: "Avize", en: "Chandelier", zh: "吊灯" },
  "Подвесная": { uz: "Osma", tr: "Sarkıt", en: "Pendant", zh: "吊线灯" },
  "Потолочная": { uz: "Shiftga o‘rnatilgan", tr: "Tavana montaj",
                  en: "Ceiling-mounted", zh: "吸顶灯" },
  "Низ люстры от пола, мм": {
    uz: "Qandilning pasti poldan, mm", tr: "Avize alt kenarı yerden, mm",
    en: "Chandelier bottom from floor, mm", zh: "吊灯底部离地 (mm)" },
  "Низ вытяжки от пола, мм": {
    uz: "So‘rg‘ich pasti poldan, mm", tr: "Davlumbaz alt kenarı yerden, mm",
    en: "Hood bottom from floor, mm", zh: "抽油烟机底部离地 (mm)" },

  // --- Мойка и техника ---
  "Ширина мойки, мм": { uz: "Rakovina kengligi, mm",
                        tr: "Eviye genişliği, mm",
                        en: "Sink width, mm", zh: "水槽宽度 (mm)" },
  "Глубина мойки, мм": { uz: "Rakovina chuqurligi, mm",
                         tr: "Eviye derinliği, mm",
                         en: "Sink depth, mm", zh: "水槽进深 (mm)" },
  "Развернуть": { uz: "Burish", tr: "Döndür",
                  en: "Rotate", zh: "旋转" },

  // --- Гарнитур и угол ---
  "Нижние": { uz: "Pastki", tr: "Alt", en: "Base", zh: "地柜" },
  "Верхние": { uz: "Yuqori", tr: "Üst", en: "Wall", zh: "吊柜" },
  "нижние": { uz: "pastki", tr: "alt", en: "base", zh: "地柜" },
  "верхние": { uz: "yuqori", tr: "üst", en: "wall", zh: "吊柜" },
  "нижние шкафы": { uz: "pastki shkaflar", tr: "alt dolaplar",
                    en: "base cabinets", zh: "地柜" },
  "верхние шкафы": { uz: "yuqori shkaflar", tr: "üst dolaplar",
                     en: "wall cabinets", zh: "吊柜" },
  "Показать напольный ряд (превью)": {
    uz: "Pastki qatorni ko‘rsatish (ko‘rib chiqish)",
    tr: "Alt sırayı göster (önizleme)",
    en: "Show base row (preview)", zh: "显示地柜（预览）" },
  "Показать навесной ряд (превью)": {
    uz: "Osma qatorni ko‘rsatish (ko‘rib chiqish)",
    tr: "Üst sırayı göster (önizleme)",
    en: "Show wall row (preview)", zh: "显示吊柜（预览）" },
  "Сторона угла": { uz: "Burchak tomoni", tr: "Köşe yönü",
                    en: "Corner side", zh: "转角方向" },
  "Длина крыла": { uz: "Qanot uzunligi", tr: "Kanat uzunluğu",
                   en: "Wing length", zh: "转角段长度" },
  "Длина крыла, мм": { uz: "Qanot uzunligi, mm",
                       tr: "Kanat uzunluğu, mm",
                       en: "Wing length, mm", zh: "转角段长度 (mm)" },
  "Встроенная тумба": { uz: "O‘rnatilgan tumba", tr: "Gömme gövde",
                        en: "Built-in pedestal", zh: "内置柜体" },
  "Высота тумбы": { uz: "Tumba balandligi", tr: "Gövde yüksekliği",
                    en: "Pedestal height", zh: "柜体高度" },
  "Высота тумбы, мм (висит под столешницей)": {
    uz: "Tumba balandligi, mm (stol usti ostida osilgan)",
    tr: "Gövde yüksekliği, mm (tezgâhın altına asılır)",
    en: "Pedestal height, mm (hangs under the top)",
    zh: "柜体高度 (mm)（悬挂于台面下）" },
  "Ширина тумбы, мм": { uz: "Tumba kengligi, mm",
                        tr: "Gövde genişliği, mm",
                        en: "Pedestal width, mm", zh: "柜体宽度 (mm)" },

  // --- Подсказки ---
  "Мебель двигается перетаскиванием прямо на модели.": {
    uz: "Mebel to‘g‘ridan-to‘g‘ri modelda sudrab ko‘chiriladi.",
    tr: "Mobilya doğrudan model üzerinde sürüklenerek taşınır.",
    en: "Drag the furniture directly on the model.",
    zh: "可直接在模型上拖动家具。" },
  "Предложений мастеров: {n}": {
    uz: "Ustalar takliflari: {n}", tr: "Ussalaryň teklipleri: {n}",
    en: "Offers from craftsmen: {n}", zh: "工匠报价：{n} 条" },
  "себестоимость": { uz: "tannarx", tr: "maliyet",
                     en: "cost price", zh: "成本" },

  // --- Подписи галочек и полей (JSX-текст) ---
  "Повернуть": { uz: "Burish", tr: "Döndür",
                 en: "Rotate", zh: "旋转" },
  "Сброс": { uz: "Tiklash", tr: "Sıfırla",
             en: "Reset", zh: "重置" },
  "Показывать двери": { uz: "Eshiklarni ko‘rsatish",
                        tr: "Kapakları göster",
                        en: "Show doors", zh: "显示门板" },
  "Двери прозрачные": { uz: "Eshiklar shaffof", tr: "Kapaklar saydam",
                        en: "Transparent doors", zh: "门板半透明" },
  "Дверца над ящиками": { uz: "Tortmalar ustida eshik",
                          tr: "Çekmecelerin üstünde kapak",
                          en: "Door above the drawers", zh: "抽屉上方门板" },
  "Ящики без фасада": { uz: "Fasadsiz tortmalar", tr: "Kapaksız çekmeceler",
                        en: "Drawers without fronts", zh: "无面板抽屉" },
  "Ящики без фасада (открытые)": {
    uz: "Fasadsiz tortmalar (ochiq)", tr: "Kapaksız çekmeceler (açık)",
    en: "Drawers without fronts (open)", zh: "无面板抽屉（开放）" },
  "Подсветка каждой полки": {
    uz: "Har bir tokcha yoritishi", tr: "Her rafta aydınlatma",
    en: "Lighting for every shelf", zh: "每层搁板灯带" },
  "Радиусные угловые полки": {
    uz: "Radiusli burchak tokchalari", tr: "Radyuslu köşe rafları",
    en: "Radius corner shelves", zh: "圆弧转角搁板" },
  "Карго (выкатной модуль)": {
    uz: "Kargo (chiqariladigan modul)", tr: "Kargo (çekmeli ünite)",
    en: "Pull-out unit", zh: "抽拉拉篮" },
  "Гнутый (радиусный) фасад": {
    uz: "Egilgan (radiusli) fasad", tr: "Kavisli (radyuslu) kapak",
    en: "Curved (radius) facade", zh: "弧形门板" },
  "Пилястры между секциями": {
    uz: "Seksiyalar orasida pilyastralar",
    tr: "Bölmeler arasında sütun",
    en: "Pilasters between sections", zh: "分区间罗马柱" },
  "Портал над вытяжкой (арка)": {
    uz: "So‘rg‘ich ustida portal (arka)",
    tr: "Davlumbaz üstü kemer",
    en: "Hood portal (arch)", zh: "抽油烟机拱形门套" },
  "Арочная раскладка (классика)": {
    uz: "Arkali bo‘lgich (klassika)", tr: "Kemerli cam çıtası (klasik)",
    en: "Arched glazing bars (classic)", zh: "拱形格条（经典）" },
  "Выдвижная полка для клавиатуры": {
    uz: "Klaviatura uchun chiqariladigan tokcha",
    tr: "Çekmeli klavye rafı",
    en: "Pull-out keyboard tray", zh: "抽拉键盘托" },
  "Полка для клавиатуры": {
    uz: "Klaviatura tokchasi", tr: "Klavye rafı",
    en: "Keyboard tray", zh: "键盘托板" },
  "Угловой (Г-образный)": {
    uz: "Burchakli (G-simon)", tr: "Köşe (L biçimli)",
    en: "Corner (L-shaped)", zh: "转角（L 形）" },
  "Верхние навесные шкафы": {
    uz: "Yuqori osma shkaflar", tr: "Üst asma dolaplar",
    en: "Wall cabinets", zh: "上部吊柜" },
  "Нижние шкафы со столешницей": {
    uz: "Ish stoli usti bilan pastki shkaflar",
    tr: "Tezgâhlı alt dolaplar",
    en: "Base cabinets with countertop", zh: "带台面的地柜" },
  "Навесной ряд": { uz: "Osma qator", tr: "Üst sıra",
                    en: "Wall row", zh: "吊柜排" },
  "Напольный ряд (со столешницей)": {
    uz: "Pastki qator (ish stoli usti bilan)",
    tr: "Alt sıra (tezgâhlı)",
    en: "Base row (with countertop)", zh: "地柜排（含台面）" },
  "Настраиваю: навесной": {
    uz: "Sozlanmoqda: osma", tr: "Ayarlanıyor: üst sıra",
    en: "Editing: wall row", zh: "正在设置：吊柜" },
  "Настраиваю: напольный": {
    uz: "Sozlanmoqda: pastki", tr: "Ayarlanıyor: alt sıra",
    en: "Editing: base row", zh: "正在设置：地柜" },
  "Мойка со смесителем": {
    uz: "Smesitel bilan rakovina", tr: "Eviye ve batarya",
    en: "Sink with tap", zh: "水槽与龙头" },
  "Телевизор": { uz: "Televizor", tr: "Televizyon",
                 en: "TV", zh: "电视" },
  "Кондиционер (сплит 800×300)": {
    uz: "Konditsioner (split 800×300)", tr: "Klima (split 800×300)",
    en: "Air conditioner (split 800×300)", zh: "空调（分体 800×300）" },
  "Цвет техники": { uz: "Texnika rangi", tr: "Beyaz eşya rengi",
                    en: "Appliance colour", zh: "家电颜色" },
  "Цвет доски (3D-превью)": {
    uz: "Taxta rangi (3D ko‘rinish)", tr: "Levha rengi (3D önizleme)",
    en: "Board colour (3D preview)", zh: "板材颜色（3D 预览）" },
  "Цвет столешницы": { uz: "Ish stoli usti rangi",
                       tr: "Tezgâh rengi",
                       en: "Countertop colour", zh: "台面颜色" },
  "Свой цвет ручек": { uz: "O‘z dasta rangi", tr: "Özel kulp rengi",
                       en: "Custom handle colour", zh: "自定义拉手颜色" },
  "под крышей": { uz: "tom ostida", tr: "üst tablanın altında",
                  en: "under the top", zh: "顶板下方" },
  "или выбери номером:": {
    uz: "yoki raqam bilan tanlang:", tr: "veya numarayla seçin:",
    en: "or pick by number:", zh: "或按编号选择：" },
  "Каталог загружается...": {
    uz: "Katalog yuklanmoqda...", tr: "Katalog yükleniyor...",
    en: "Loading catalogue...", zh: "目录加载中…" },
  "Каталог материалов загружается...": {
    uz: "Materiallar katalogi yuklanmoqda...",
    tr: "Malzeme kataloğu yükleniyor...",
    en: "Loading material catalogue...", zh: "材料目录加载中…" },
  "Дверь можно двигать мышкой прямо по стене.": {
    uz: "Eshikni sichqoncha bilan to‘g‘ridan-to‘g‘ri devor bo‘ylab "
      + "surish mumkin.",
    tr: "Kapı fareyle doğrudan duvar boyunca kaydırılabilir.",
    en: "The door can be dragged along the wall with the mouse.",
    zh: "可用鼠标沿墙拖动房门。" },
  "Ящики заняли всю высоту — убавь их, чтобы поставить дверцу.": {
    uz: "Tortmalar butun balandlikni egalladi — eshik qo‘yish uchun "
      + "ularni kamaytiring.",
    tr: "Çekmeceler tüm yüksekliği doldurdu — kapak koymak için sayılarını azaltın.",
    en: "Drawers take the full height — reduce them to fit a door.",
    zh: "抽屉占满全高，请减少抽屉以放置门板。" },
  "Тонкие настройки этой секции — в режиме «Профи».": {
    uz: "Bu seksiyaning nozik sozlamalari — «Professional» rejimida.",
    tr: "Bu bölmenin ince ayarları «Profesyonel» modunda.",
    en: "Fine settings for this section are in Pro mode.",
    zh: "该分区的精细设置位于“专业”模式。" },
  "Размер комнаты, окна, техника и свет — в режиме «Профи».": {
    uz: "Xona o‘lchami, derazalar, texnika va yorug‘lik — "
      + "«Professional» rejimida.",
    tr: "Oda ölçüsü, pencereler, beyaz eşya ve aydınlatma «Profesyonel» modunda.",
    en: "Room size, windows, appliances and lighting are in Pro mode.",
    zh: "房间尺寸、窗户、家电与灯光位于“专业”模式。" },

  "Нижний и верхний ряды двигаются по отдельности — тащи нужный прямо на модели.": {
    uz: "Pastki va yuqori qatorlar alohida ko‘chadi — kerakligini "
      + "to‘g‘ridan-to‘g‘ri modelda torting.",
    tr: "Alt ve üst sıralar ayrı ayrı hareket eder — istediğinizi doğrudan model üzerinde sürükleyin.",
    en: "Base and wall rows move independently — drag the one you need "
      + "on the model.",
    zh: "地柜与吊柜可分别移动，直接在模型上拖动所需的一排。" },
};
