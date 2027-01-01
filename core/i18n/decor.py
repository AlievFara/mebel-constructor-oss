"""Перевод названий декоров каталога: «ЛДСП 16мм Дуб сонома».

ЗАЧЕМ. Клиент выбирает декор глазами и по названию. Китаец, которому
показали «ЛДСП 16мм Дуб сонома», не поймёт ни материала, ни породы —
а именно на этом экране он принимает решение о цвете кухни.

ПОЧЕМУ ПО СЛОВАМ, А НЕ ПО СТРОКАМ. Названий декоров 48, и завтра
поставщик привезёт ещё двадцать. Складываются они из небольшого набора
слов: тип плиты + порода/цвет + оттенок. Переводим каждое слово —
и новый декор «ЛДСП 16мм Дуб молочный» переведётся сам.

ТОРГОВЫЕ НАЗВАНИЯ НЕ ПЕРЕВОДИМ, А ТРАНСЛИТЕРИРУЕМ. «Сонома», «Вотан»,
«Шимо», «Каррара» — это имена декоров Egger и Kronospan, они одинаковы
во всех каталогах мира. Мастер и поставщик ищут их именно так, поэтому
в узбекском и китайском они остаются латиницей: «Eman Sonoma»,
«橡木 Sonoma». Переведи их «по смыслу» — и заказ не найдут у поставщика.
"""

import re

# Тип плиты: он же говорит толщину, её трогать нельзя
TYPES: dict[str, dict[str, str]] = {
    "ЛДСП 16мм": {"uz": "LDSP 16mm", "tr": "Melamin suntalam 16mm",
                  "en": "Melamine board 16mm", "zh": "三聚氰胺板 16mm"},
    "МДФ 19мм": {"uz": "MDF 19mm", "tr": "MDF 19mm",
                 "en": "MDF 19mm", "zh": "中纤板 19mm"},
    "ХДФ 4мм (задник)": {"uz": "HDF 4mm (orqa devor)",
                         "tr": "HDF 4mm (arka panel)",
                         "en": "HDF 4mm (back panel)",
                         "zh": "HDF 4mm（背板）"},
    "Камень": {"uz": "Tosh", "tr": "Taş", "en": "Stone", "zh": "石材"},
}

# Породы, камни и цвета — переводим по смыслу
WORDS: dict[str, dict[str, str]] = {
    # Породы
    "Дуб": {"uz": "Eman", "tr": "Meşe", "en": "Oak", "zh": "橡木"},
    "Орех": {"uz": "Yong‘oq", "tr": "Ceviz", "en": "Walnut", "zh": "胡桃木"},
    "Ясень": {"uz": "Shumtol", "tr": "Dişbudak", "en": "Ash", "zh": "白蜡木"},
    "Бук": {"uz": "Buk", "tr": "Kayın", "en": "Beech", "zh": "山毛榉"},
    "Берёза": {"uz": "Qayin", "tr": "Huş", "en": "Birch", "zh": "桦木"},
    "Ольха": {"uz": "Qandag‘och", "tr": "Kızılağaç", "en": "Alder", "zh": "赤杨"},
    "Груша": {"uz": "Nok", "tr": "Armut", "en": "Pear", "zh": "梨木"},
    "Вишня": {"uz": "Olcha", "tr": "Kiraz", "en": "Cherry", "zh": "樱桃木"},
    "Махонь": {"uz": "Maxagon", "tr": "Maun",
               "en": "Mahogany", "zh": "桃花心木"},
    "Венге": {"uz": "Venge", "tr": "Venge", "en": "Wenge", "zh": "紫檀"},
    # Камень
    "Мрамор": {"uz": "Marmar", "tr": "Mermer", "en": "Marble", "zh": "大理石"},
    "Бетон": {"uz": "Beton", "tr": "Beton", "en": "Concrete", "zh": "水泥"},
    # Цвета и оттенки
    # Одно и то же слово встречается с большой и с маленькой буквы
    # («Белый глянец» и «Мрамор белый»), поэтому оба варианта в словаре
    "Белый": {"uz": "Oq", "tr": "Beyaz", "en": "White", "zh": "白色"},
    "белый": {"uz": "oq", "tr": "beyaz", "en": "white", "zh": "白色"},
    "чёрный": {"uz": "qora", "tr": "siyah", "en": "black", "zh": "黑色"},
    "Серый": {"uz": "Kulrang", "tr": "Gri", "en": "Grey", "zh": "灰色"},
    "серый": {"uz": "kulrang", "tr": "gri", "en": "grey", "zh": "灰色"},
    "Графит": {"uz": "Grafit", "tr": "Grafit",
               "en": "Graphite", "zh": "石墨灰"},
    "графит": {"uz": "grafit", "tr": "grafit",
               "en": "graphite", "zh": "石墨灰"},
    "Ваниль": {"uz": "Vanil", "tr": "Vanilya", "en": "Vanilla", "zh": "香草色"},
    "Оливковый": {"uz": "Zaytun", "tr": "Zeytin",
                  "en": "Olive", "zh": "橄榄绿"},
    "Слоновая кость": {"uz": "Fil suyagi", "tr": "Fildişi",
                       "en": "Ivory", "zh": "象牙白"},
    "светлый": {"uz": "och", "tr": "açık", "en": "light", "zh": "浅色"},
    "тёмный": {"uz": "to‘q", "tr": "koyu", "en": "dark", "zh": "深色"},
    "коричневый": {"uz": "jigarrang", "tr": "kahverengi",
                   "en": "brown", "zh": "棕色"},
    "золотой": {"uz": "oltin", "tr": "altın", "en": "gold", "zh": "金色"},
    "синий": {"uz": "ko‘k", "tr": "mavi", "en": "blue", "zh": "蓝色"},
    "чёрная": {"uz": "qora", "tr": "siyah", "en": "black", "zh": "黑色"},
    "белая": {"uz": "oq", "tr": "beyaz", "en": "white", "zh": "白色"},
    "белёный": {"uz": "oqartirilgan", "tr": "kireçlenmiş",
                "en": "limed", "zh": "漂白"},
    "отбеленный": {"uz": "oqartirilgan", "tr": "ağartılmış",
                   "en": "bleached", "zh": "漂白"},
    "дикая": {"uz": "yovvoyi", "tr": "yabani", "en": "wild", "zh": "野生"},
    "ясный": {"uz": "tiniq", "tr": "açık", "en": "clear", "zh": "亮色"},
    "гнилой": {"uz": "eskirgan", "tr": "eskitilmiş",
               "en": "aged", "zh": "做旧"},
    "глянец": {"uz": "yaltiroq", "tr": "parlak",
               "en": "gloss", "zh": "亮光"},
    "эмаль": {"uz": "emal", "tr": "emaye", "en": "enamel", "zh": "烤漆"},
    "патина": {"uz": "patina", "tr": "patina",
               "en": "patina", "zh": "做旧"},
}

# Торговые имена декоров — латиницей во всех языках (см. шапку файла)
TRADE: dict[str, str] = {
    "сонома": "Sonoma", "трюфель": "Truffle", "вотан": "Votan",
    "шимо": "Shimo", "оксфорд": "Oxford", "бавария": "Bavaria",
    "рустик": "Rustic", "седан": "Sedan", "экко": "Ecco",
    "крафт": "Craft", "чикаго": "Chicago", "каррара": "Carrara",
    "эмперадор": "Emperador", "травертин": "Travertine",
    "кашемир": "Cashmere", "шалфей": "Sage", "антрацит": "Anthracite",
    "фьорд": "Fjord",
}


def _word(token: str, lang: str) -> str:
    """Одно слово названия. Неизвестное отдаём как есть — не выдумываем."""
    clean = token.strip("()")
    wrap = ("(", ")") if token.startswith("(") else ("", "")

    entry = WORDS.get(clean)
    if entry and entry.get(lang):
        return f"{wrap[0]}{entry[lang]}{wrap[1]}"
    trade = TRADE.get(clean.lower())
    if trade:
        return f"{wrap[0]}{trade}{wrap[1]}"
    return token


def translate_decor(name: str, lang: str) -> str:
    """«ЛДСП 16мм Дуб сонома» -> «三聚氰胺板 16mm 橡木 Sonoma»."""
    if lang == "ru" or not name:
        return name

    rest = name
    prefix = ""
    # Тип плиты стоит первым и может быть из нескольких слов
    for ru_type in sorted(TYPES, key=len, reverse=True):
        if name.startswith(ru_type):
            prefix = TYPES[ru_type].get(lang, ru_type)
            rest = name[len(ru_type):].strip()
            break

    # Составные названия («Слоновая кость») ищем до разбора по словам
    for ru_word in sorted(WORDS, key=len, reverse=True):
        if " " in ru_word and ru_word in rest:
            rest = rest.replace(ru_word, WORDS[ru_word].get(lang, ru_word))

    parts = [
        _word(tok, lang) if re.search(r"[А-Яа-яЁё]", tok) else tok
        for tok in rest.split()
    ]
    return " ".join(x for x in [prefix, *parts] if x).strip()
