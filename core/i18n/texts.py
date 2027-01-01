"""Тексты ядра на 5 языках: предупреждения, названия изделий, PDF.

ПРЕДУПРЕЖДЕНИЯ переводятся по шаблонам, а не по ключам. Причина: они
собираются в ядре f-строками («Секция 3: полка 1200мм длиннее 900мм —
провиснет...»), и переделывать ядро под ключи значит трогать проверенную
логику ради текста. Разбираем готовую строку регуляркой, числа
подставляем в перевод. Ядро не меняется ни на строку.

ЭТО НЕ КОСМЕТИКА. Предупреждение «под нижней штангой мало места» —
совет мастера клиенту. Если узбек его не прочтёт, он закажет шкаф, в
который не влезет пальто, и вернёт заказ.
"""

import re

LANGS = ("ru", "uz", "tr", "en", "zh")
DEFAULT_LANG = "ru"


def normalize_lang(value: str | None) -> str:
    """Язык из заголовка Accept-Language или параметра ?lang=.

    Принимаем «uz», «uz-UZ», «zh-CN», список с весами. Незнакомый язык —
    русский: лучше показать русский текст, чем пустой экран.
    """
    if not value:
        return DEFAULT_LANG
    # "uz-UZ,uz;q=0.9,ru;q=0.8" -> перебираем по порядку предпочтений
    for chunk in value.split(","):
        code = chunk.split(";")[0].strip().lower()
        if not code:
            continue
        short = code.split("-")[0]
        if short in LANGS:
            return short
    return DEFAULT_LANG


# --- Ключевые тексты (PDF, API, единицы измерения) ---
TEXTS: dict[str, dict[str, str]] = {
    # Заголовки разделов PDF
    "pdf.overview": {
        "ru": "Общий вид", "uz": "Umumiy ko‘rinish", "tr": "Genel görünüm",
        "en": "General view", "zh": "整体视图"},
    "pdf.parts": {
        "ru": "Деталировка", "uz": "Detallar ro‘yxati",
        "tr": "Parça listesi", "en": "Parts list", "zh": "零件清单"},
    "pdf.fittings": {
        "ru": "Фурнитура", "uz": "Furnitura", "tr": "Aksesuar",
        "en": "Hardware", "zh": "五金件"},
    "pdf.cutting": {
        "ru": "Карты раскроя", "uz": "Kesish xaritalari",
        "tr": "Kesim planları", "en": "Cutting layouts", "zh": "开料图"},
    "pdf.price": {
        "ru": "Стоимость", "uz": "Narxi", "tr": "Fiyat",
        "en": "Price", "zh": "价格"},
    "pdf.estimate": {
        "ru": "Смета мастера", "uz": "Usta smetasi", "tr": "Usta maliyet listesi",
        "en": "Master's estimate", "zh": "工匠报价单"},
    # Титул
    "pdf.dims": {
        "ru": "Габариты", "uz": "O‘lchamlari", "tr": "Dış ölçüler",
        "en": "Dimensions", "zh": "外形尺寸"},
    "pdf.date": {
        "ru": "Дата", "uz": "Sana", "tr": "Tarih", "en": "Date", "zh": "日期"},
    "pdf.area": {
        "ru": "Площадь деталей", "uz": "Detallar yuzasi",
        "tr": "Parça alanı", "en": "Total panel area", "zh": "板件面积"},
    # Колонки таблиц
    "col.no": {"ru": "№", "uz": "№", "tr": "No", "en": "No.", "zh": "序号"},
    "col.part": {
        "ru": "Деталь", "uz": "Detal", "tr": "Parça",
        "en": "Part", "zh": "零件"},
    "col.material": {
        "ru": "Материал", "uz": "Material", "tr": "Material",
        "en": "Material", "zh": "材料"},
    "col.size": {
        "ru": "Размер, мм", "uz": "O‘lcham, mm", "tr": "Ölçü, mm",
        "en": "Size, mm", "zh": "尺寸 (mm)"},
    "col.saw": {
        "ru": "Распил, мм", "uz": "Kesim, mm", "tr": "Kesim ölçüsü, mm",
        "en": "Cut size, mm", "zh": "开料尺寸 (mm)"},
    "col.qty": {
        "ru": "Кол-во", "uz": "Soni", "tr": "Adet",
        "en": "Qty", "zh": "数量"},
    "col.edge": {
        "ru": "Кромка*", "uz": "Qirra*", "tr": "Kenar bandı*",
        "en": "Edge*", "zh": "封边*"},
    "col.name": {
        "ru": "Наименование", "uz": "Nomi", "tr": "Adı",
        "en": "Name", "zh": "名称"},
    "col.unit": {
        "ru": "Ед.", "uz": "Birlik", "tr": "Birim",
        "en": "Unit", "zh": "单位"},
    "col.item": {
        "ru": "Позиция", "uz": "Pozitsiya", "tr": "Kalem",
        "en": "Item", "zh": "项目"},
    "col.price": {
        "ru": "Цена", "uz": "Narx", "tr": "Fiyat",
        "en": "Price", "zh": "单价"},
    "col.sum": {
        "ru": "Сумма", "uz": "Summa", "tr": "Tutar",
        "en": "Amount", "zh": "金额"},
    # Пояснения
    "pdf.edge_note": {
        "ru": "* Кромка по сторонам: длина1/длина2/ширина1/ширина2, мм",
        "uz": "* Qirralar tomonlar bo‘yicha: uzunlik1/uzunlik2/"
              "kenglik1/kenglik2, mm",
        "tr": "* Kenar bandı kenarlara göre: uzunluk1/uzunluk2/"
              "genişlik1/genişlik2, mm",
        "en": "* Edge banding by side: length1/length2/width1/width2, mm",
        "zh": "* 各边封边：长1/长2/宽1/宽2，mm"},
    "pdf.edge_total": {
        "ru": "Кромка", "uz": "Qirra", "tr": "Kenar bandı",
        "en": "Edge banding", "zh": "封边"},
    "pdf.product": {
        "ru": "Изделие", "uz": "Mahsulot", "tr": "Ürün",
        "en": "Product", "zh": "产品"},
    "pdf.master": {
        "ru": "Мастер", "uz": "Usta", "tr": "Usta",
        "en": "Craftsman", "zh": "工匠"},
    "pdf.price_full": {
        "ru": "Цена, включая материалы, работу и монтаж",
        "uz": "Narx: material, ish va montaj bilan birga",
        "tr": "Fiyata malzeme, işçilik ve montaj dâhildir",
        "en": "Price including materials, labour and installation",
        "zh": "含材料、工时与安装的价格"},
    "pdf.price_note": {
        "ru": "В цену входят материалы, фурнитура, раскрой, кромление, "
              "присадка, сборка и монтаж у вас дома.",
        "uz": "Narxga materiallar, furnitura, kesish, qirralash, teshik "
              "ochish, yig‘ish va uyingizda montaj kiradi.",
        "tr": "Fiyata malzeme, aksesuar, ebatlama, kenar bandı, delik "
              "delme, montaj ve evinizde kurulum dâhildir.",
        "en": "The price includes materials, hardware, cutting, edge "
              "banding, drilling, assembly and installation at your home.",
        "zh": "价格包含材料、五金、开料、封边、打孔、组装及上门安装。"},
    "pdf.works": {
        "ru": "РАБОТЫ", "uz": "ISHLAR", "tr": "İŞÇİLİK",
        "en": "LABOUR", "zh": "工序费用"},
    "pdf.fittings_all": {
        "ru": "Фурнитура (все позиции)", "uz": "Furnitura (barcha pozitsiyalar)",
        "tr": "Aksesuar (tüm kalemler)",
        "en": "Hardware (all items)", "zh": "五金件（全部）"},
    "pdf.cost": {
        "ru": "Себестоимость", "uz": "Tannarx", "tr": "Maliyet",
        "en": "Cost price", "zh": "成本"},
    "pdf.margin": {
        "ru": "Наценка", "uz": "Ustama", "tr": "Kâr payı",
        "en": "Margin", "zh": "加价"},
    "pdf.total": {
        "ru": "ИТОГО К ОПЛАТЕ", "uz": "JAMI TO‘LOVGA", "tr": "ÖDENECEK TOPLAM",
        "en": "TOTAL DUE", "zh": "应付总额"},
    "pdf.sheet": {
        "ru": "Лист", "uz": "List", "tr": "Levha",
        "en": "Sheet", "zh": "板材"},
    "pdf.fill": {
        "ru": "заполнение", "uz": "to‘ldirish", "tr": "kullanım oranı",
        "en": "utilisation", "zh": "利用率"},
    # Проекции чертежа
    "view.front": {
        "ru": "Вид спереди", "uz": "Old ko‘rinish", "tr": "Önden görünüş",
        "en": "Front view", "zh": "正视图"},
    "view.side": {
        "ru": "Вид сбоку", "uz": "Yon ko‘rinish", "tr": "Yandan görünüş",
        "en": "Side view", "zh": "侧视图"},
    "view.top": {
        "ru": "Вид сверху", "uz": "Ustdan ko‘rinish", "tr": "Üstten görünüş",
        "en": "Top view", "zh": "俯视图"},
    # Единицы
    "unit.sheet": {
        "ru": "лист", "uz": "list", "tr": "levha",
        "en": "sheet", "zh": "张"},
    "unit.pcs": {"ru": "шт", "uz": "dona", "tr": "adet",
                 "en": "pcs", "zh": "个"},
    "unit.m": {"ru": "пог.м", "uz": "p.m", "tr": "m",
               "en": "lin.m", "zh": "米"},
    "unit.m2": {"ru": "м²", "uz": "m²", "tr": "m²", "en": "m²", "zh": "m²"},
    "unit.set": {"ru": "компл", "uz": "to‘plam", "tr": "takım",
                 "en": "set", "zh": "套"},
    "unit.pair": {"ru": "пара", "uz": "juft", "tr": "çift",
                  "en": "pair", "zh": "对"},
    "unit.item": {"ru": "изд", "uz": "mahsulot", "tr": "ürün",
                  "en": "item", "zh": "件"},
    "unit.sum": {"ru": "сум", "uz": "so‘m", "tr": "som",
                 "en": "UZS", "zh": "苏姆"},
    # Названия изделий
    "type.wardrobe": {
        "ru": "Шкаф распашной", "uz": "Ochiladigan shkaf",
        "tr": "Menteşeli dolap", "en": "Hinged wardrobe", "zh": "平开门衣柜"},
    "type.dresser": {
        "ru": "Тумба", "uz": "Tumba", "tr": "Komodin",
        "en": "Cabinet", "zh": "斗柜"},
    "type.trumo": {
        "ru": "Трюмо", "uz": "Tryumo", "tr": "Tuvalet masası",
        "en": "Dressing table", "zh": "梳妆台"},
    "type.kitchen_base": {
        "ru": "Кухонный шкаф напольный", "uz": "Oshxona pastki shkafi",
        "tr": "Mutfak alt dolabı", "en": "Kitchen base cabinet",
        "zh": "厨房地柜"},
    "type.kitchen_wall": {
        "ru": "Кухонный шкаф навесной", "uz": "Oshxona osma shkafi",
        "tr": "Mutfak üst dolabı", "en": "Kitchen wall cabinet",
        "zh": "厨房吊柜"},
    "type.shelving": {
        "ru": "Стеллаж", "uz": "Stellaj", "tr": "Raf sistemi",
        "en": "Shelving unit", "zh": "置物架"},
    "type.wardrobe_system": {
        "ru": "Гардеробная система", "uz": "Garderob tizimi",
        "tr": "Giyinme odası sistemi", "en": "Walk-in wardrobe system",
        "zh": "衣帽间系统"},
    "type.table_dining": {
        "ru": "Стол обеденный", "uz": "Ovqat stoli", "tr": "Yemek masası",
        "en": "Dining table", "zh": "餐桌"},
    "type.bar_counter": {
        "ru": "Барная стойка", "uz": "Bar peshtaxtasi", "tr": "Bar tezgâhı",
        "en": "Bar counter", "zh": "吧台"},
    "type.stool": {
        "ru": "Табурет", "uz": "Taburet", "tr": "Tabure",
        "en": "Stool", "zh": "凳子"},
    "type.chair": {
        "ru": "Стул", "uz": "Stul", "tr": "Sandalye",
        "en": "Chair", "zh": "椅子"},
    "type.office_desk": {
        "ru": "Рабочий стол", "uz": "Ish stoli", "tr": "Çalışma masası",
        "en": "Office desk", "zh": "办公桌"},
    "type.computer_desk": {
        "ru": "Компьютерный стол", "uz": "Kompyuter stoli",
        "tr": "Bilgisayar masası", "en": "Computer desk", "zh": "电脑桌"},
    "type.kitchen_set": {
        "ru": "Кухонный гарнитур", "uz": "Oshxona garnituri",
        "tr": "Mutfak takımı", "en": "Kitchen set", "zh": "整体厨房"},
}


def t(key: str, lang: str = DEFAULT_LANG, **params) -> str:
    """Текст по ключу. Нет перевода — русский, нет ключа — сам ключ."""
    entry = TEXTS.get(key)
    if not entry:
        return key
    text = entry.get(lang) or entry.get(DEFAULT_LANG, key)
    return text.format(**params) if params else text


# --- Предупреждения мебелестроения ---
# Каждый шаблон: регулярка по русскому тексту + перевод с числами.
# Номера групп в переводе те же, что в регулярке ({1}, {2}, ...)
_WARNINGS: list[tuple[re.Pattern, dict[str, str]]] = [
    (re.compile(
        r"^Подъёмный фасад (\d+)мм шире (\d+)мм — механизм не удержит\. "
        r"Раздели секцию\.$"),
     {"uz": "Ko‘tariladigan fasad {1}mm — {2}mm dan keng, mexanizm "
            "ko‘tara olmaydi. Seksiyani bo‘ling.",
      "tr": "Yukarı açılır kapak {1}mm — {2}mm'den geniş, mekanizma "
            "taşıyamaz. Bölmeyi ikiye ayırın.",
      "en": "Lift-up facade {1}mm is wider than {2}mm — the mechanism "
            "will not hold it. Split the section.",
      "zh": "上翻门宽 {1}mm，超过 {2}mm，气撑无法承重。请拆分该分区。"}),
    (re.compile(
        r"^Дверь (\d+)мм шире (\d+)мм — тяжёлая, петли быстро "
        r"разболтаются\. Добавь дверей или секций\.$"),
     {"uz": "Eshik {1}mm — {2}mm dan keng, og‘ir bo‘lib petlyalar tez "
            "bo‘shashadi. Eshik yoki seksiya qo‘shing.",
      "tr": "Kapak {1}mm — {2}mm'den geniş, ağır olduğu için menteşeler "
            "çabuk boşalır. Kapak veya bölme ekleyin.",
      "en": "Door {1}mm is wider than {2}mm — too heavy, the hinges will "
            "loosen quickly. Add doors or sections.",
      "zh": "门板宽 {1}mm，超过 {2}mm，过重会使铰链很快松动。请增加门板或分区。"}),
    (re.compile(
        r"^Секция (\d+): полка (\d+)мм длиннее (\d+)мм — провиснет под "
        r"нагрузкой\. Сузь секцию или добавь перегородку\.$"),
     {"uz": "{1}-seksiya: tokcha {2}mm — {3}mm dan uzun, yuk ostida "
            "egiladi. Seksiyani toraytiring yoki bo‘lgich qo‘shing.",
      "tr": "{1}. bölme: raf {2}mm — {3}mm'den uzun, yük altında "
            "sarkar. Bölmeyi daraltın veya ara bölme ekleyin.",
      "en": "Section {1}: shelf {2}mm exceeds {3}mm — it will sag under "
            "load. Narrow the section or add a divider.",
      "zh": "第{1}节：搁板 {2}mm 超过 {3}mm，承重后会下垂。请缩窄分区或增加隔板。"}),
    (re.compile(
        r"^Секция (\d+): глубина (\d+)мм мала для штанги — плечики "
        r"требуют минимум (\d+)мм\.$"),
     {"uz": "{1}-seksiya: chuqurlik {2}mm shtanga uchun kam — ilgichlar "
            "kamida {3}mm talab qiladi.",
      "tr": "{1}. bölme: derinlik {2}mm askı borusu için az — askılar "
            "en az {3}mm ister.",
      "en": "Section {1}: depth {2}mm is too small for a rail — hangers "
            "need at least {3}mm.",
      "zh": "第{1}节：进深 {2}mm 不足以安装挂衣杆，衣架至少需要 {3}mm。"}),
    (re.compile(
        r"^Секция (\d+): под нижней штангой (\d+)мм — короткой одежде "
        r"нужно от (\d+)мм, длинной от (\d+)мм\.$"),
     {"uz": "{1}-seksiya: pastki shtanga ostida {2}mm — kalta kiyimga "
            "{3}mm dan, uzuniga {4}mm dan kerak.",
      "tr": "{1}. bölme: alt askı borusunun altında {2}mm — kısa giysiye "
            "{3}mm'den, uzuna {4}mm'den gerekir.",
      "en": "Section {1}: only {2}mm under the lower rail — short clothes "
            "need from {3}mm, long ones from {4}mm.",
      "zh": "第{1}节：下层挂衣杆下方仅 {2}mm，短衣需 {3}mm 以上，长衣需 {4}mm 以上。"}),
    (re.compile(
        r"^Секция (\d+): между штангами (\d+)мм — рубашки требуют от "
        r"(\d+)мм \(норма (\d+)-(\d+)мм\)\.$"),
     {"uz": "{1}-seksiya: shtangalar orasi {2}mm — ko‘ylaklarga {3}mm dan "
            "kerak (me’yor {4}-{5}mm).",
      "tr": "{1}. bölme: askı boruları arası {2}mm — gömlekler {3}mm'den "
            "ister (standart {4}-{5}mm).",
      "en": "Section {1}: {2}mm between rails — shirts need from {3}mm "
            "(standard {4}-{5}mm).",
      "zh": "第{1}节：挂衣杆间距 {2}mm，衬衫需 {3}mm 以上（标准 {4}-{5}mm）。"}),
    (re.compile(
        r"^Секция (\d+): над верхней штангой (\d+)мм — антресоль работает "
        r"от (\d+)мм\.$"),
     {"uz": "{1}-seksiya: yuqori shtanga ustida {2}mm — antresol {3}mm "
            "dan boshlab ishlaydi.",
      "tr": "{1}. bölme: üst askı borusunun üstünde {2}mm — ara kat "
            "{3}mm'den itibaren işe yarar.",
      "en": "Section {1}: {2}mm above the top rail — a mezzanine is "
            "usable from {3}mm.",
      "zh": "第{1}节：上层挂衣杆上方 {2}mm，顶柜需 {3}mm 以上才实用。"}),
    (re.compile(
        r"^Секция (\d+): ящик (\d+)мм шире (\d+)мм — направляющие будут "
        r"клинить\. Сузь секцию\.$"),
     {"uz": "{1}-seksiya: tortma {2}mm — {3}mm dan keng, yo‘naltiruvchilar "
            "qisiladi. Seksiyani toraytiring.",
      "tr": "{1}. bölme: çekmece {2}mm — {3}mm'den geniş, raylar "
            "sıkışır. Bölmeyi daraltın.",
      "en": "Section {1}: drawer {2}mm exceeds {3}mm — the slides will "
            "jam. Narrow the section.",
      "zh": "第{1}节：抽屉宽 {2}mm，超过 {3}mm，滑轨会卡滞。请缩窄分区。"}),
    (re.compile(
        r"^Секция (\d+): (\d+) ящик\(ов\) занимают всю высоту — на дверцу "
        r"нужно ещё (\d+)мм\. Убавь ящики или подними высоту мебели\.$"),
     {"uz": "{1}-seksiya: {2} ta tortma butun balandlikni egallaydi — "
            "eshik uchun yana {3}mm kerak. Tortmalarni kamaytiring yoki "
            "mebel balandligini oshiring.",
      "tr": "{1}. bölme: {2} çekmece tüm yüksekliği dolduruyor — kapak "
            "için {3}mm daha gerek. Çekmeceleri azaltın veya mobilyayı "
            "yükseltin.",
      "en": "Section {1}: {2} drawer(s) take the full height — the door "
            "needs another {3}mm. Reduce drawers or raise the cabinet.",
      "zh": "第{1}节：{2} 个抽屉占满全高，门板还需 {3}mm。请减少抽屉或加高柜体。"}),
    (re.compile(
        r"^Рамочный фасад требует створку от (\d+)мм \(рамка (\d+)мм с "
        r"каждой стороны\) — узкие фасады посчитаны цельными\. Расширь "
        r"секцию\.$"),
     {"uz": "Ramali fasad {1}mm dan keng qanot talab qiladi (har tomondan "
            "{2}mm rama) — tor fasadlar yaxlit hisoblandi. Seksiyani "
            "kengaytiring.",
      "tr": "Çerçeveli kapak {1}mm'den geniş kanat ister (her yanda "
            "{2}mm çerçeve) — dar kapaklar düz olarak hesaplandı. Bölmeyi "
            "genişletin.",
      "en": "A framed facade needs a leaf from {1}mm ({2}mm frame on each "
            "side) — narrow facades were calculated as solid. Widen the "
            "section.",
      "zh": "框架门板要求门扇不小于 {1}mm（每侧边框 {2}mm），窄门板已按整板计算。请加宽分区。"}),
    (re.compile(
        r"^Цоколь (\d+)мм ниже (\d+)мм — стандартные кухонные ножки не "
        r"встанут\.$"),
     {"uz": "Tsokol {1}mm — {2}mm dan past, standart oshxona oyoqlari "
            "sig‘maydi.",
      "tr": "Süpürgelik {1}mm — {2}mm'den alçak, standart mutfak ayakları "
            "sığmaz.",
      "en": "Plinth {1}mm is lower than {2}mm — standard kitchen legs "
            "will not fit.",
      "zh": "踢脚 {1}mm 低于 {2}mm，标准橱柜调节脚无法安装。"}),
    # --- Столы ---
    (re.compile(
        r"^Тумба: дверца не поместилась — ящики заняли всю высоту\. На "
        r"дверцу нужно ещё (\d+)мм: подними высоту тумбы или убавь "
        r"ящики\.$"),
     {"uz": "Tumba: eshik sig‘madi — tortmalar butun balandlikni egalladi. "
            "Eshik uchun yana {1}mm kerak: tumba balandligini oshiring "
            "yoki tortmalarni kamaytiring.",
      "tr": "Komodin: kapak sığmadı — çekmeceler tüm yüksekliği doldurdu. "
            "Kapak için {1}mm daha gerek: komodini yükseltin veya "
            "çekmeceleri azaltın.",
      "en": "Pedestal: the door did not fit — drawers took the full "
            "height. The door needs another {1}mm: raise the pedestal or "
            "reduce drawers.",
      "zh": "柜体：门板放不下，抽屉占满全高。门板还需 {1}mm：请加高柜体或减少抽屉。"}),
    (re.compile(
        r"^Тумба: ящиков влезло (\d+) — на каждый нужно минимум (\d+)мм\. "
        r"Подними высоту тумбы\.$"),
     {"uz": "Tumba: {1} ta tortma sig‘di — har biriga kamida {2}mm kerak. "
            "Tumba balandligini oshiring.",
      "tr": "Komodin: yalnızca {1} çekmece sığdı — her birine en az {2}mm "
            "gerekir. Komodini yükseltin.",
      "en": "Pedestal: only {1} drawer(s) fit — each needs at least "
            "{2}mm. Raise the pedestal.",
      "zh": "柜体：仅放下 {1} 个抽屉，每个至少需 {2}mm。请加高柜体。"}),
]


def translate_warning(text: str, lang: str) -> str:
    """Перевести предупреждение ядра. Не разобрали — отдаём как есть."""
    if lang == "ru" or not text:
        return text
    for pattern, translations in _WARNINGS:
        m = pattern.match(text)
        if not m:
            continue
        template = translations.get(lang)
        if not template:
            return text
        # В шаблонах {1}, {2}... — номера групп регулярки, как принято
        # в регулярных выражениях. Для str.format это ПОЗИЦИОННЫЕ
        # индексы, поэтому нулевую позицию занимаем пустышкой: тогда
        # {1} = первая группа, а не вторая
        return template.format(*("", *m.groups()))
    return text


def product_name(russian: str, lang: str) -> str:
    """«Шкаф распашной 2000x2400x600» -> перевод с теми же цифрами."""
    if lang == "ru" or not russian:
        return russian
    m = re.match(r"^(?P<name>.+?)\s+(?P<dims>[\dx]+)$", russian)
    base, dims = (m.group("name"), m.group("dims")) if m else (russian, "")
    for key, entry in TEXTS.items():
        if key.startswith("type.") and entry.get("ru") == base:
            translated = entry.get(lang, base)
            return f"{translated} {dims}".strip()
    return russian
