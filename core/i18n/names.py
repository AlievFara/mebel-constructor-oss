"""Перевод названий деталей, фурнитуры и наполнения.

Имя детали приходит из ядра по-русски: «Полка 2 секции 3». Разбираем на
части (существительное, номер, секция, размер) и собираем по грамматике
языка. Это важнее, чем кажется: имя детали читает МАСТЕР у пилы. Если
он не поймёт, что это за деталь, — отрежет не то.

Порядок слов у языков разный, поэтому шаблон сборки свой у каждого:
    ru  Полка 2 секции 3
    en  Shelf 2, section 3
    uz  3-seksiya, 2-tokcha
    tr  3. bölme, 2. raf
    zh  第3节 搁板2
"""

import re

# --- Существительные: русское имя -> перевод ---
# Термины мебельного производства, а не бытовые слова: «царга» это не
# «доска», «конфирмат» не «винт». Мастер должен узнать деталь с первого
# взгляда, поэтому берём принятые в цехах названия.
NOUNS: dict[str, dict[str, str]] = {
    # --- Корпус ---
    "Бок": {"uz": "Yon panel", "tr": "Yan panel", "en": "Side panel", "zh": "侧板"},
    "Бок левый": {"uz": "Chap yon panel", "tr": "Sol yan panel",
                  "en": "Left side panel", "zh": "左侧板"},
    "Бок правый": {"uz": "O‘ng yon panel", "tr": "Sağ yan panel",
                   "en": "Right side panel", "zh": "右侧板"},
    "Боковина": {"uz": "Yon devor", "tr": "Yanak",
                 "en": "Side", "zh": "侧板"},
    "Боковина левая": {"uz": "Chap yon devor", "tr": "Sol yanak",
                       "en": "Left side", "zh": "左侧板"},
    "Боковина правая": {"uz": "O‘ng yon devor", "tr": "Sağ yanak",
                        "en": "Right side", "zh": "右侧板"},
    "Бок тумбы": {"uz": "Tumba yon paneli", "tr": "Komodin yan paneli",
                  "en": "Pedestal side", "zh": "柜体侧板"},
    "Дно": {"uz": "Tag paneli", "tr": "Alt panel",
            "en": "Bottom", "zh": "底板"},
    "Дно тумбы": {"uz": "Tumba tagi", "tr": "Komodin alt paneli",
                  "en": "Pedestal bottom", "zh": "柜体底板"},
    "Крыша": {"uz": "Ustki panel", "tr": "Üst panel",
              "en": "Top panel", "zh": "顶板"},
    "Задник": {"uz": "Orqa devor", "tr": "Arka panel",
               "en": "Back panel", "zh": "背板"},
    "Задник ХДФ": {"uz": "HDF orqa devor", "tr": "HDF arka panel",
                   "en": "HDF back panel", "zh": "HDF 背板"},
    "Задник ХДФ (часть)": {"uz": "HDF orqa devor (qism)",
                           "tr": "HDF arka panel (parça)",
                           "en": "HDF back panel (part)", "zh": "HDF 背板（部分）"},
    "Перегородка": {"uz": "Bo‘lgich", "tr": "Ara bölme",
                    "en": "Divider", "zh": "隔板"},
    "Полка": {"uz": "Tokcha", "tr": "Raf", "en": "Shelf", "zh": "搁板"},
    "Полка радиусная": {"uz": "Radiusli tokcha", "tr": "Radyuslu raf",
                        "en": "Radius shelf", "zh": "圆弧搁板"},
    "Стеклянная полка": {"uz": "Shisha tokcha", "tr": "Cam raf",
                         "en": "Glass shelf", "zh": "玻璃搁板"},
    "Полка клавиатуры": {"uz": "Klaviatura tokchasi",
                         "tr": "Klavye rafı",
                         "en": "Keyboard tray", "zh": "键盘托板"},
    "Цоколь": {"uz": "Tsokol", "tr": "Süpürgelik", "en": "Plinth", "zh": "踢脚板"},
    "Столешница": {"uz": "Ish stoli usti", "tr": "Tezgâh",
                   "en": "Countertop", "zh": "台面"},
    "Царга": {"uz": "Bog‘lovchi taxta (sarga)", "tr": "Kuşak (kayıt)",
              "en": "Apron rail", "zh": "拉档"},
    "Спинка": {"uz": "Suyanchiq", "tr": "Arkalık",
               "en": "Backrest", "zh": "靠背"},
    "Секция": {"uz": "Seksiya", "tr": "Bölme", "en": "Section", "zh": "分区"},
    "Дно антресоли": {"uz": "Antresol tagi", "tr": "Ara kat alt paneli",
                      "en": "Mezzanine bottom", "zh": "吊柜底板"},
    "Разделитель ящиков": {"uz": "Tortmalar bo‘lgichi",
                           "tr": "Çekmece ara paneli",
                           "en": "Drawer divider panel", "zh": "抽屉隔板"},

    # --- Фасады и двери ---
    "Дверь": {"uz": "Eshik", "tr": "Kapak", "en": "Door", "zh": "门板"},
    "Дверь гнутая (радиусная)": {
        "uz": "Egilgan eshik (radiusli)", "tr": "Kavisli kapak (radyuslu)",
        "en": "Curved door (radius)", "zh": "弧形门板"},
    "Дверца тумбы": {"uz": "Tumba eshigi", "tr": "Komodin kapağı",
                     "en": "Pedestal door", "zh": "柜门"},
    "Фасад ящика": {"uz": "Tortma fasadi", "tr": "Çekmece ön paneli",
                    "en": "Drawer front", "zh": "抽屉面板"},
    "Фасад ящика тумбы": {"uz": "Tumba tortmasi fasadi",
                          "tr": "Komodin çekmece ön paneli",
                          "en": "Pedestal drawer front", "zh": "柜体抽屉面板"},
    "Фасад карго": {"uz": "Kargo fasadi", "tr": "Kargo ön paneli",
                    "en": "Pull-out unit front", "zh": "拉篮面板"},
    "Филёнка фасада": {"uz": "Fasad filyonkasi", "tr": "Kapak göbek panosu",
                       "en": "Door panel insert", "zh": "门芯板"},
    "Брусок рамы фасада вертикальный": {
        "uz": "Fasad ramasi tik brusi", "tr": "Kapak kasası dikmesi",
        "en": "Door frame stile (vertical)", "zh": "门框竖梃"},
    "Брусок рамы фасада горизонтальный": {
        "uz": "Fasad ramasi ko‘ndalang brusi",
        "tr": "Kapak kasası kayıtı",
        "en": "Door frame rail (horizontal)", "zh": "门框横档"},

    # --- Ящики ---
    "Ящик": {"uz": "Tortma", "tr": "Çekmece", "en": "Drawer", "zh": "抽屉"},
    "Ящик тумбы": {"uz": "Tumba tortmasi", "tr": "Komodin çekmecesi",
                   "en": "Pedestal drawer", "zh": "柜体抽屉"},
    "Бок ящика": {"uz": "Tortma yoni", "tr": "Çekmece yan panosu",
                  "en": "Drawer side", "zh": "抽屉侧板"},
    "Бок ящика тумбы": {"uz": "Tumba tortmasi yoni",
                        "tr": "Komodin çekmecesi yan panosu",
                        "en": "Pedestal drawer side", "zh": "柜体抽屉侧板"},
    "Дно ящика": {"uz": "Tortma tagi", "tr": "Çekmece alt panosu",
                  "en": "Drawer bottom", "zh": "抽屉底板"},
    "Дно ящика секции {i} (усиленное)": {},   # обрабатывается суффиксом
    "Перед/зад ящика": {"uz": "Tortma old/orqa devori",
                        "tr": "Çekmece ön/arka panosu",
                        "en": "Drawer front/back panel", "zh": "抽屉前后板"},
    "Карго": {"uz": "Kargo", "tr": "Kargo", "en": "Pull-out unit", "zh": "拉篮"},

    # --- Декор и классика ---
    "Карниз": {"uz": "Karniz", "tr": "Korniş", "en": "Cornice", "zh": "顶线"},
    "Карниз гладкий (пог.м)": {"uz": "Silliq karniz (p.m)",
                               "tr": "Düz korniş (m)",
                               "en": "Plain cornice (lin.m)", "zh": "素面顶线（米）"},
    "Карниз резной (пог.м)": {"uz": "O‘ymakor karniz (p.m)",
                              "tr": "Oymalı korniş (m)",
                              "en": "Carved cornice (lin.m)", "zh": "雕花顶线（米）"},
    "Зубчатый пояс": {"uz": "Tishli belbog‘", "tr": "Diş süsleme kuşağı",
                      "en": "Dentil moulding", "zh": "齿饰线"},
    "Зубчатый пояс карниза (пог.м)": {
        "uz": "Karniz tishli belbog‘i (p.m)",
        "tr": "Korniş diş süsleme kuşağı (m)",
        "en": "Cornice dentil moulding (lin.m)", "zh": "顶线齿饰（米）"},
    "Пилястра": {"uz": "Pilyastra", "tr": "Sütun",
                 "en": "Pilaster", "zh": "罗马柱"},
    "Пилястра (пог.м)": {"uz": "Pilyastra (p.m)", "tr": "Sütun (m)",
                         "en": "Pilaster (lin.m)", "zh": "罗马柱（米）"},
    "Капитель пилястры": {"uz": "Pilyastra kapiteli",
                          "tr": "Sütun başlığı",
                          "en": "Pilaster capital", "zh": "柱头"},
    "Капитель пилястры (резная)": {
        "uz": "Pilyastra kapiteli (o‘ymakor)",
        "tr": "Sütun başlığı (oymalı)",
        "en": "Pilaster capital (carved)", "zh": "雕花柱头"},
    "Каннелюры по пилястре (пог.м)": {
        "uz": "Pilyastra kannelyuralari (p.m)",
        "tr": "Sütun yivleri (m)",
        "en": "Pilaster fluting (lin.m)", "zh": "柱身凹槽（米）"},
    "Резная накладка (розетка)": {
        "uz": "O‘ymakor qoplama (rozetka)", "tr": "Oymalı aplik (rozet)",
        "en": "Carved rosette", "zh": "雕花玫瑰饰"},
    "Резной картуш на фасад": {"uz": "Fasadga o‘ymakor kartush",
                               "tr": "Kapağa oymalı kartuş",
                               "en": "Carved cartouche", "zh": "雕花徽饰"},
    "Резьба по фасаду (пог.м)": {"uz": "Fasad bo‘ylab o‘ymakorlik (p.m)",
                                 "tr": "Kapak oyması (m)",
                                 "en": "Facade carving (lin.m)", "zh": "门板雕刻（米）"},
    "Портал вытяжки": {"uz": "So‘rg‘ich portali", "tr": "Davlumbaz kasası",
                       "en": "Hood portal", "zh": "抽油烟机门套"},
    "Портал над вытяжкой (арка)": {
        "uz": "So‘rg‘ich ustidagi portal (arka)",
        "tr": "Davlumbaz üstü kasa (kemer)",
        "en": "Hood portal (arch)", "zh": "抽油烟机拱形门套"},
    "Раскладка витража (пог.м)": {"uz": "Vitraj bo‘lgichi (p.m)",
                                  "tr": "Vitray cam çıtası (m)",
                                  "en": "Glazing bars (lin.m)", "zh": "玻璃格条（米）"},
    "Алюминиевый профиль витрины": {
        "uz": "Vitrina alyuminiy profili", "tr": "Vitrin alüminyum profili",
        "en": "Showcase aluminium profile", "zh": "展示柜铝型材"},
    "Гнутый радиусный фасад": {"uz": "Egilgan radiusli fasad",
                               "tr": "Kavisli radyuslu kapak",
                               "en": "Curved radius facade", "zh": "弧形门板"},
    "Фрезеровка реек по фасаду": {"uz": "Fasad bo‘ylab reyka frezalash",
                                  "tr": "Kapakta çıta frezesi",
                                  "en": "Slatted facade milling", "zh": "门板木格铣槽"},
    "Патина по фасаду": {"uz": "Fasad patinasi", "tr": "Kapak patinası",
                         "en": "Facade patina", "zh": "门板做旧"},
    "Глянцевый лак по фасаду": {"uz": "Fasad uchun yaltiroq lak",
                                "tr": "Kapak parlak vernik",
                                "en": "Gloss lacquer facade", "zh": "门板亮光漆"},

    # --- Стекло, зеркало, решётки ---
    "Стекло в фасад": {"uz": "Fasadga shisha", "tr": "Kapak camı",
                       "en": "Glass insert", "zh": "门板玻璃"},
    "Зеркало": {"uz": "Ko‘zgu", "tr": "Ayna", "en": "Mirror", "zh": "镜子"},
    "Зеркало в фасад": {"uz": "Fasadga ko‘zgu", "tr": "Kapak aynası",
                        "en": "Mirror insert", "zh": "门板镜面"},
    "Решётка (ротанг) в фасад": {"uz": "Fasadga panjara (rotang)",
                                 "tr": "Kapak kafesi (rattan)",
                                 "en": "Rattan lattice insert", "zh": "门板藤编格栅"},
    "Тонировка/матирование стекла": {
        "uz": "Shisha tonirovkasi/matlashtirish",
        "tr": "Cam renklendirme/buzlama",
        "en": "Glass tinting/frosting", "zh": "玻璃着色/磨砂"},

    # --- Фурнитура ---
    "Петля накладная": {"uz": "Ustki ilgak (petlya)", "tr": "Tam üstten menteşe",
                        "en": "Overlay hinge", "zh": "全盖铰链"},
    "Ручка": {"uz": "Dasta", "tr": "Kulp", "en": "Handle", "zh": "拉手"},
    "Ручка ящика": {"uz": "Tortma dastasi", "tr": "Çekmece kulpu",
                    "en": "Drawer handle", "zh": "抽屉拉手"},
    "Ручка карго": {"uz": "Kargo dastasi", "tr": "Kargo kulpu",
                    "en": "Pull-out unit handle", "zh": "拉篮拉手"},
    "Конфирмат 7x50": {"uz": "Konfirmat 7x50", "tr": "Konfirmat vida 7x50",
                       "en": "Confirmat screw 7x50", "zh": "偏心件螺丝 7x50"},
    "Полкодержатель": {"uz": "Tokcha tutqichi", "tr": "Raf pimi",
                       "en": "Shelf support", "zh": "搁板托"},
    "Подпятник": {"uz": "Oyoq tayanchi", "tr": "Ayak (mobilya ayağı)",
                  "en": "Furniture foot", "zh": "调节脚"},
    "Гвоздь/саморез задника": {"uz": "Orqa devor mixi/o‘z-o‘zidan burg‘isi",
                               "tr": "Arka panel çivisi/vidası",
                               "en": "Back panel nail/screw", "zh": "背板钉/螺丝"},
    "Направляющие ящика (пара)": {"uz": "Tortma yo‘naltiruvchilari (juft)",
                                  "tr": "Çekmece rayı (çift)",
                                  "en": "Drawer slides (pair)", "zh": "抽屉滑轨（对）"},
    "Штанга (хром)": {"uz": "Shtanga (xrom)", "tr": "Askı borusu (krom)",
                      "en": "Hanging rail (chrome)", "zh": "挂衣杆（铬）"},
    "Штанга": {"uz": "Shtanga", "tr": "Askı borusu",
               "en": "Hanging rail", "zh": "挂衣杆"},
    "Штангодержатель": {"uz": "Shtanga tutqichi", "tr": "Askı borusu yatağı",
                        "en": "Rail support", "zh": "挂衣杆支座"},
    "Подъёмный механизм": {"uz": "Ko‘taruvchi mexanizm",
                           "tr": "Yukarı açılır kapak mekanizması",
                           "en": "Lift-up mechanism", "zh": "上翻门气撑"},
    "Откидной механизм вниз (пара)": {
        "uz": "Pastga ochiluvchi mexanizm (juft)",
        "tr": "Aşağı açılır mekanizma (çift)",
        "en": "Drop-down mechanism (pair)", "zh": "下翻门机构（对）"},
    "Механизм карго (направляющие)": {
        "uz": "Kargo mexanizmi (yo‘naltiruvchilar)",
        "tr": "Kargo mekanizması (raylar)",
        "en": "Pull-out unit mechanism (slides)", "zh": "拉篮机构（滑轨）"},
    "Механизм карго": {"uz": "Kargo mexanizmi", "tr": "Kargo mekanizması",
                       "en": "Pull-out unit mechanism", "zh": "拉篮机构"},
    "Корзина карго (ярус)": {"uz": "Kargo savati (qavat)",
                             "tr": "Kargo sepeti (kat)",
                             "en": "Pull-out basket (tier)", "zh": "拉篮层筐"},
    "Корзина карго": {"uz": "Kargo savati", "tr": "Kargo sepeti",
                      "en": "Pull-out basket", "zh": "拉篮筐"},
    "Корзина": {"uz": "Savat", "tr": "Sepet", "en": "Basket", "zh": "篮筐"},
    "Навес кухонный (пара)": {"uz": "Oshxona osma ilgagi (juft)",
                              "tr": "Mutfak dolabı askısı (çift)",
                              "en": "Wall cabinet hanger (pair)", "zh": "吊柜挂件（对）"},
    "Крепление к стене (анти-опрокидывание)": {
        "uz": "Devorga mahkamlash (ag‘darilishga qarshi)",
        "tr": "Duvara sabitleme (devrilme önleyici)",
        "en": "Wall anchor (anti-tip)", "zh": "防倾倒墙体固定件"},
    "Направляющая купе верх+низ (пог.м)": {
        "uz": "Kupe yo‘naltiruvchisi yuqori+past (p.m)",
        "tr": "Sürgü rayı üst+alt (m)",
        "en": "Sliding door track top+bottom (lin.m)", "zh": "推拉门上下轨（米）"},
    "Ролики полотна купе (комплект)": {
        "uz": "Kupe qanoti g‘ildiraklari (to‘plam)",
        "tr": "Sürgü kanadı makaraları (takım)",
        "en": "Sliding door rollers (set)", "zh": "推拉门滑轮（套）"},
    "Профиль-разделитель полотна купе (пог.м)": {
        "uz": "Kupe qanoti bo‘luvchi profili (p.m)",
        "tr": "Sürgü kanadı ara profili (m)",
        "en": "Sliding door divider profile (lin.m)", "zh": "推拉门分隔型材（米）"},
    "Врезка мойки (вырез в столешнице)": {
        "uz": "Rakovina o‘rnatish (stol ustida kesim)",
        "tr": "Eviye montajı (tezgâh kesimi)",
        "en": "Sink cut-out in countertop", "zh": "台面水槽开孔"},
    "Мойка": {"uz": "Rakovina", "tr": "Eviye", "en": "Sink", "zh": "水槽"},

    # --- Наполнение ---
    "Сушилка для посуды": {"uz": "Idish quritgich", "tr": "Bulaşık süzgeci",
                           "en": "Dish rack", "zh": "碗碟架"},
    "Рейлинг с крючками": {"uz": "Ilmoqli reyling", "tr": "Kancalı ray",
                           "en": "Railing with hooks", "zh": "挂杆带钩"},
    "Лоток для приборов": {"uz": "Asboblar uchun lagancha",
                           "tr": "Çatal kaşık düzenleyici",
                           "en": "Cutlery tray", "zh": "餐具盘"},
    "Разделитель ящика": {"uz": "Tortma bo‘lgichi", "tr": "Çekmece düzenleyici",
                          "en": "Drawer organiser", "zh": "抽屉分隔件"},
    "Выдвижная корзина": {"uz": "Chiqariladigan savat",
                          "tr": "Çekmeli sepet",
                          "en": "Pull-out basket", "zh": "抽拉篮"},
    "Бутылочница (карго)": {"uz": "Shisha uchun kargo",
                            "tr": "Şişelik (kargo)",
                            "en": "Bottle pull-out", "zh": "调味瓶拉篮"},
    "Ведро для мусора": {"uz": "Chiqindi chelagi", "tr": "Çöp kovası",
                         "en": "Waste bin", "zh": "垃圾桶"},
    "Угловая карусель": {"uz": "Burchak karuseli", "tr": "Köşe döner sepet",
                         "en": "Corner carousel", "zh": "转角转篮"},
    "Органайзер под мойку": {"uz": "Rakovina ostidagi organayzer",
                             "tr": "Eviye altı düzenleyici",
                             "en": "Under-sink organiser", "zh": "水槽下收纳架"},
    "Брючница": {"uz": "Shim ilgichi", "tr": "Pantolonluk",
                 "en": "Trouser rack", "zh": "裤架"},
    "Галстучница": {"uz": "Bo‘yinbog‘ ilgichi", "tr": "Kravatlık",
                    "en": "Tie rack", "zh": "领带架"},
    "Корзина для белья": {"uz": "Kir savati", "tr": "Çamaşır sepeti",
                          "en": "Laundry basket", "zh": "洗衣篮"},
    "Обувница": {"uz": "Poyabzal tokchasi", "tr": "Ayakkabılık",
                 "en": "Shoe rack", "zh": "鞋架"},
    "Пантограф (лифт)": {"uz": "Pantograf (lift)", "tr": "Pantograf (asansör askı)",
                         "en": "Wardrobe lift (pantograph)", "zh": "升降衣架"},
    "Подсветка (LED)": {"uz": "Yoritish (LED)", "tr": "Aydınlatma (LED)",
                        "en": "LED lighting", "zh": "LED 灯带"},
    "LED-подсветка": {"uz": "LED yoritish", "tr": "LED aydınlatma",
                      "en": "LED lighting", "zh": "LED 灯带"},
    "LED-подсветка полок": {"uz": "Tokchalar LED yoritishi",
                            "tr": "Raf LED aydınlatması",
                            "en": "Shelf LED lighting", "zh": "搁板 LED 灯带"},
    "LED-подсветка рабочей зоны (пог.м)": {
        "uz": "Ish zonasi LED yoritishi (p.m)",
        "tr": "Tezgâh LED aydınlatması (m)",
        "en": "Worktop LED lighting (lin.m)", "zh": "操作区 LED 灯带（米）"},
    "LED под доской": {"uz": "Taxta ostidagi LED", "tr": "Levha altı LED",
                       "en": "LED under board", "zh": "板下 LED"},
    "Подсветка зеркала": {"uz": "Ko‘zgu yoritishi", "tr": "Ayna aydınlatması",
                          "en": "Mirror lighting", "zh": "镜前灯"},

    # --- Материалы и работы ---
    "ХДФ 4мм (задник)": {"uz": "HDF 4mm (orqa devor)",
                         "tr": "HDF 4mm (arka panel)",
                         "en": "HDF 4mm (back panel)", "zh": "HDF 4mm（背板）"},
    "Распил (пог.м реза)": {"uz": "Kesish (kesim p.m)",
                            "tr": "Ebatlama (kesim m)",
                            "en": "Cutting (lin.m of cut)", "zh": "开料（米）"},
    "Кромление 0.4мм": {"uz": "Qirralash 0.4mm", "tr": "Kenar bandı 0.4mm",
                        "en": "Edge banding 0.4mm", "zh": "封边 0.4mm"},
    "Кромление 2мм": {"uz": "Qirralash 2mm", "tr": "Kenar bandı 2mm",
                      "en": "Edge banding 2mm", "zh": "封边 2mm"},
    "Присадка (отверстий)": {"uz": "Teshik ochish (dona)",
                             "tr": "Delik delme (adet)",
                             "en": "Drilling (holes)", "zh": "打孔（个）"},
    "Доставка и монтаж": {"uz": "Yetkazib berish va montaj",
                          "tr": "Teslimat ve montaj",
                          "en": "Delivery and installation", "zh": "配送与安装"},
    "Средняя цена площадки": {"uz": "Platformaning o‘rtacha narxi",
                              "tr": "Platformun ortalama fiyatı",
                              "en": "Platform average price", "zh": "平台平均价"},
}

# Прилагательные-суффиксы, которые ядро дописывает в скобках или через
# пробел. Держим отдельно, чтобы не плодить пары «деталь × признак»
QUALIFIERS: dict[str, dict[str, str]] = {
    "усиленное": {"uz": "kuchaytirilgan", "tr": "takviyeli",
                  "en": "reinforced", "zh": "加强"},
    "пара": {"uz": "juft", "tr": "çift", "en": "pair", "zh": "对"},
    "ярус": {"uz": "qavat", "tr": "kat", "en": "tier", "zh": "层"},
    "комплект": {"uz": "to‘plam", "tr": "takım", "en": "set", "zh": "套"},
    "резная": {"uz": "o‘ymakor", "tr": "oymalı", "en": "carved", "zh": "雕花"},
    "хром": {"uz": "xrom", "tr": "krom", "en": "chrome", "zh": "铬"},
    "лифт": {"uz": "lift", "tr": "asansör", "en": "lift", "zh": "升降"},
    "радиусная": {"uz": "radiusli", "tr": "radyuslu",
                  "en": "radius", "zh": "圆弧"},
    "часть": {"uz": "qism", "tr": "parça", "en": "part", "zh": "部分"},
}

# Сборка имени: {noun} — существительное, {k} — номер детали,
# {i} — номер секции. Порядок слов свой у каждого языка
_COMPOSE_SECTION_INDEX = {
    "uz": "{i}-seksiya, {k}-{noun_low}",
    "tr": "{i}. bölme, {k}. {noun_low}",
    "en": "{noun} {k}, section {i}",
    "zh": "第{i}节 {noun}{k}",
}
_COMPOSE_SECTION = {
    "uz": "{i}-seksiya {noun_low}",
    "tr": "{i}. bölme {noun_low}",
    "en": "{noun}, section {i}",
    "zh": "第{i}节{noun}",
}
_COMPOSE_INDEX = {
    "uz": "{k}-{noun_low}",
    "tr": "{k}. {noun_low}",
    "en": "{noun} {k}",
    "zh": "{noun}{k}",
}
_COMPOSE_SIZE = {
    "uz": "{noun} {v}mm",
    "tr": "{noun} {v}mm",
    "en": "{noun} {v}mm",
    "zh": "{noun} {v}mm",
}

# Разбор русского имени на составляющие. Порядок важен: сначала самые
# частные шаблоны, потом общие
_RULES: list[tuple[re.Pattern, str]] = [
    # «Корзина 2 карго (секция 3)»
    (re.compile(r"^Корзина (?P<k>\d+) карго \(секция (?P<i>\d+)\)$"),
     "basket_cargo"),
    # «LED под доской 2 (секция 3)»
    (re.compile(r"^LED под доской (?P<k>\d+) \(секция (?P<i>\d+)\)$"),
     "led_board"),
    # «Механизм карго 200мм (секция 1)», «Штанга 900мм (секция 2)»
    (re.compile(r"^(?P<noun>.+?) (?P<v>\d+)мм \(секция (?P<i>\d+)\)$"),
     "size_section"),
    # «Направляющие 500мм (пара)»
    (re.compile(r"^Направляющие (?P<v>\d+)мм \(пара\)$"), "slides"),
    # «Полка радиусная R300 секции 3»
    (re.compile(r"^Полка радиусная R(?P<v>\d+) секции (?P<i>\d+)$"),
     "radius_shelf"),
    # «Дно ящика секции 2 (усиленное)»
    (re.compile(r"^(?P<noun>.+?) секции (?P<i>\d+) \((?P<q>[^)]+)\)$"),
     "section_qualified"),
    # «Полка 2 секции 3», «Ящик 1 секции 4»
    (re.compile(r"^(?P<noun>.+?) (?P<k>\d+) секции (?P<i>\d+)$"),
     "section_index"),
    # «Полка секции 3», «Штанга секции 1»
    (re.compile(r"^(?P<noun>.+?) секции (?P<i>\d+)$"), "section"),
    # «LED-подсветка полок (секция 2)», «Портал вытяжки (секция 1)»
    (re.compile(r"^(?P<noun>.+?) \(секция (?P<i>\d+)\)$"), "section_paren"),
    # «Дверь 2», «Перегородка 1», «Пилястра 3», «Ящик тумбы 2»
    (re.compile(r"^(?P<noun>.+?) (?P<k>\d+)$"), "index"),
]


def _noun(text: str, lang: str) -> str | None:
    """Перевод существительного. None — слова нет в словаре."""
    entry = NOUNS.get(text)
    if entry:
        return entry.get(lang)
    return None


def _lower_first(text: str) -> str:
    """В узбекском и туркменском определение идёт перед словом:
    «3-seksiya tokchasi» — существительное со строчной буквы."""
    return text[:1].lower() + text[1:] if text else text


def _compose(table: dict, lang: str, noun: str, **kw) -> str:
    return table[lang].format(noun=noun, noun_low=_lower_first(noun), **kw)


def translate_name(text: str, lang: str) -> str:
    """Перевести название детали, фурнитуры или работы.

    Русский возвращается как есть — ядро уже говорит по-русски.
    Незнакомое слово тоже возвращается как есть: лучше показать
    мастеру русское название, чем пустую строку.
    """
    if lang == "ru" or not text:
        return text

    # 1. Целое имя есть в словаре — самый точный вариант
    whole = _noun(text, lang)
    if whole:
        return whole

    # 2. Разбираем по шаблонам
    for pattern, kind in _RULES:
        m = pattern.match(text)
        if not m:
            continue
        g = m.groupdict()

        if kind == "basket_cargo":
            noun = _noun("Корзина карго", lang) or "Корзина карго"
            return _compose(_COMPOSE_SECTION_INDEX, lang, noun,
                            k=g["k"], i=g["i"])
        if kind == "led_board":
            noun = _noun("LED под доской", lang) or "LED"
            return _compose(_COMPOSE_SECTION_INDEX, lang, noun,
                            k=g["k"], i=g["i"])
        if kind == "slides":
            noun = _noun("Направляющие ящика (пара)", lang) or text
            return f"{noun} {g['v']}mm"
        if kind == "radius_shelf":
            noun = _noun("Полка радиусная", lang) or "Полка радиусная"
            base = _compose(_COMPOSE_SECTION, lang, noun, i=g["i"])
            return f"{base} R{g['v']}"

        noun_ru = g.get("noun")
        noun = _noun(noun_ru, lang) if noun_ru else None
        if noun is None:
            # Существительного нет в словаре — пробуем без последнего
            # слова-уточнения, иначе отдаём исходник
            continue

        if kind == "size_section":
            sized = _compose(_COMPOSE_SIZE, lang, noun, v=g["v"])
            return _compose(_COMPOSE_SECTION, lang, sized, i=g["i"])
        if kind == "section_qualified":
            base = _compose(_COMPOSE_SECTION, lang, noun, i=g["i"])
            q = QUALIFIERS.get(g["q"], {}).get(lang, g["q"])
            return f"{base} ({q})"
        if kind == "section_index":
            return _compose(_COMPOSE_SECTION_INDEX, lang, noun,
                            k=g["k"], i=g["i"])
        if kind in ("section", "section_paren"):
            return _compose(_COMPOSE_SECTION, lang, noun, i=g["i"])
        if kind == "index":
            return _compose(_COMPOSE_INDEX, lang, noun, k=g["k"])

    # 3. Не разобрали — отдаём как есть. Это видно тесту полноты
    return text
