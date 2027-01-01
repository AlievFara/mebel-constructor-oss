// Тексты САЙТА (не конструктора) на пяти языках.
//
// Живёт отдельным файлом, но использует ТОТ ЖЕ движок перевода, что и
// конструктор (`src/i18n`). Поэтому язык на сайте и в мебели всегда
// один: переключил в шапке — поменялось и в деталировке.
//
// Ключ — русский текст, как и в конструкторе. Причины те же: код
// читается без словаря, а забытый перевод показывает русский, а не
// пустую кнопку.

import { DICT, type Entry } from "../i18n/dict";

const SITE: Record<string, Entry> = {
  // --- Шапка ---
  // Самого названия здесь нет: бренд не переводится (см. site/brand.ts)
  "Мебель на заказ по вашему проекту": {
    uz: "Loyihangiz bo‘yicha buyurtma mebel",
    tr: "Kendi tasarımınıza göre özel mobilya",
    en: "Custom furniture from your own design",
    zh: "按您的设计定制家具" },
  "Нарисуйте свою, а сделают мастера": {
    uz: "O‘zingiz chizing — ustalar yasab beradi",
    tr: "Siz çizin — ustalar yapsın",
    en: "Design it yourself, craftsmen will build it",
    zh: "您来设计，工匠来制作" },
  "Вход в кабинет": {
    uz: "Kabinetga kirish", tr: "Hesaba giriş",
    en: "Sign in", zh: "登录" },
  "Выйти": { uz: "Chiqish", tr: "Çıkış", en: "Sign out", zh: "退出" },
  "Выйти из кабинета?": {
    uz: "Kabinetdan chiqasizmi?", tr: "Hesaptan çıkılsın mı?",
    en: "Sign out?", zh: "确定退出？" },
  "Клиент": { uz: "Mijoz", tr: "Müşteri", en: "Client", zh: "客户" },
  "Мастер": { uz: "Usta", tr: "Usta", en: "Craftsman", zh: "工匠" },
  "Производитель": {
    uz: "Ishlab chiqaruvchi", tr: "Üretici",
    en: "Manufacturer", zh: "厂家" },
  "Администратор": {
    uz: "Administrator", tr: "Yönetici",
    en: "Administrator", zh: "管理员" },

  // --- Окно входа ---
  "Вход занимает несколько секунд и не требует пароля": {
    uz: "Kirish bir necha soniya oladi va parol talab qilmaydi",
    tr: "Giriş birkaç saniye sürer ve şifre gerektirmez",
    en: "Signing in takes a few seconds and needs no password",
    zh: "登录只需几秒，无需密码" },
  "Откройте нашего бота в Telegram": {
    uz: "Telegramda botimizni oching",
    tr: "Telegram’da botumuzu açın",
    en: "Open our bot in Telegram", zh: "在 Telegram 中打开我们的机器人" },
  "Нажмите в нём кнопку «Start»": {
    uz: "Unda «Start» tugmasini bosing",
    tr: "Orada «Start» düğmesine basın",
    en: "Press “Start” there", zh: "点击其中的“Start”" },
  "Вернитесь сюда — страница узнает вас сама": {
    uz: "Bu yerga qayting — sahifa sizni o‘zi taniydi",
    tr: "Buraya dönün — sayfa sizi kendisi tanır",
    en: "Come back here — the page will recognise you",
    zh: "返回本页，页面会自动识别您" },
  "Открыть Telegram": {
    uz: "Telegramni ochish", tr: "Telegram’ı aç",
    en: "Open Telegram", zh: "打开 Telegram" },
  "Ждём подтверждения в Telegram": {
    uz: "Telegramda tasdiqlashni kutmoqdamiz",
    tr: "Telegram’dan onay bekleniyor",
    en: "Waiting for confirmation in Telegram",
    zh: "等待 Telegram 确认" },
  "Код устарел": {
    uz: "Kod eskirdi", tr: "Kodun süresi doldu",
    en: "The code has expired", zh: "验证码已过期" },
  "Получить новый код": {
    uz: "Yangi kod olish", tr: "Yeni kod al",
    en: "Get a new code", zh: "获取新验证码" },
  "Попробовать снова": {
    uz: "Yana urinib ko‘rish", tr: "Tekrar dene",
    en: "Try again", zh: "重试" },

  "Вход через Telegram подключаем на следующем шаге": {
    uz: "Telegram orqali kirishni keyingi qadamda ulaymiz",
    tr: "Telegram ile giriş bir sonraki adımda eklenecek",
    en: "Telegram sign-in is coming in the next step",
    zh: "Telegram 登录将在下一步接入" },
  "Светлая тема": { uz: "Yorug‘ mavzu", tr: "Açık tema",
                    en: "Light theme", zh: "浅色主题" },
  "Тёмная тема": { uz: "Qorong‘i mavzu", tr: "Koyu tema",
                   en: "Dark theme", zh: "深色主题" },

  // --- Баннер конструктора ---
  "Нарисуй себе мебель": {
    uz: "O‘zingizga mebel chizing", tr: "Kendi mobilyanı tasarla",
    en: "Design your own furniture", zh: "自己设计家具" },
  "Бесплатно, без регистрации — платите только за документацию": {
    uz: "Bepul, ro‘yxatdan o‘tmasdan — faqat hujjatlar uchun to‘lanadi",
    tr: "Ücretsiz, kayıt olmadan — yalnızca teknik dosya için ödeme yapılır",
    en: "Free, no sign-up — you pay only for the documentation",
    zh: "免费，无需注册 — 仅图纸收费" },
  "Открыть конструктор": {
    uz: "Konstruktorni ochish", tr: "Tasarımcıyı aç",
    en: "Open the designer", zh: "打开设计器" },
  "Шкафы · Кухни · Гардеробные · Стеллажи": {
    uz: "Shkaflar · Oshxonalar · Garderoblar · Stellajlar",
    tr: "Dolaplar · Mutfaklar · Giyinme odaları · Raf sistemleri",
    en: "Wardrobes · Kitchens · Walk-ins · Shelving",
    zh: "衣柜 · 厨房 · 衣帽间 · 置物架" },

  // --- Рейтинги ---
  "Мастера с высоким рейтингом": {
    uz: "Yuqori reytingli ustalar", tr: "Yüksek puanlı ustalar",
    en: "Top-rated craftsmen", zh: "高评分工匠" },
  "Производители с высоким рейтингом": {
    uz: "Yuqori reytingli ishlab chiqaruvchilar",
    tr: "Yüksek puanlı üreticiler",
    en: "Top-rated manufacturers", zh: "高评分厂家" },
  "Все мастера": { uz: "Barcha ustalar", tr: "Tüm ustalar",
                   en: "All craftsmen", zh: "全部工匠" },
  "Все производители": {
    uz: "Barcha ishlab chiqaruvchilar", tr: "Tüm üreticiler",
    en: "All manufacturers", zh: "全部厂家" },
  "заказов": { uz: "buyurtma", tr: "sipariş", en: "orders", zh: "笔订单" },
  "Топ-мастер": { uz: "Top usta", tr: "Üst usta",
                  en: "Top craftsman", zh: "顶级工匠" },
  "Поиск: имя, город, специализация": {
    uz: "Qidiruv: ism, shahar, ixtisoslik",
    tr: "Arama: ad, şehir, uzmanlık",
    en: "Search: name, city, speciality", zh: "搜索：姓名、城市、专长" },
  "Никого не нашлось": {
    uz: "Hech kim topilmadi", tr: "Kimse bulunamadı",
    en: "Nobody found", zh: "未找到" },
  "Пока никого нет": {
    uz: "Hozircha hech kim yo‘q", tr: "Henüz kimse yok",
    en: "Nobody here yet", zh: "暂无" },

  // --- Чат ---
  "Живой чат": { uz: "Jonli chat", tr: "Canlı sohbet",
                 en: "Live chat", zh: "在线沟通" },
  "Чат доступен после входа в кабинет": {
    uz: "Chat kabinetga kirgandan keyin ishlaydi",
    tr: "Sohbet, hesaba giriş yaptıktan sonra kullanılabilir",
    en: "Chat is available after you sign in",
    zh: "登录后可使用聊天" },
  "Написать сообщение": {
    uz: "Xabar yozish", tr: "Mesaj yazın",
    en: "Write a message", zh: "写消息" },
  "Общение с мастером идёт внутри площадки — так сделка защищена": {
    uz: "Usta bilan muloqot platforma ichida boradi — shunda bitim "
      + "himoyalangan",
    tr: "Ustayla iletişim platform içinde yürür — anlaşma böyle güvence altındadır",
    en: "You talk to the craftsman inside the platform — that keeps the "
      + "deal protected",
    zh: "与工匠的沟通在平台内进行，交易更有保障" },

  // --- Реклама и география ---
  "Место для рекламы": {
    uz: "Reklama uchun joy", tr: "Reklam alanı",
    en: "Advertising space", zh: "广告位" },
  "Разместить рекламу": {
    uz: "Reklama joylashtirish", tr: "Reklam ver",
    en: "Place an ad", zh: "投放广告" },
  "Предложения рядом с вами": {
    uz: "Sizga yaqin takliflar", tr: "Yakınınızdaki teklifler",
    en: "Offers near you", zh: "附近的优惠" },
  "изменить": { uz: "o‘zgartirish", tr: "değiştir",
                en: "change", zh: "更改" },
  "Где вы находитесь": {
    uz: "Qayerdasiz", tr: "Neredesiniz",
    en: "Where are you", zh: "您在哪里" },
  "Показываем мастеров и предложения рядом с вами": {
    uz: "Sizga yaqin ustalar va takliflarni ko‘rsatamiz",
    tr: "Size yakın ustaları ve teklifleri gösteriyoruz",
    en: "We show craftsmen and offers near you",
    zh: "为您显示附近的工匠与优惠" },
  "Область": { uz: "Viloyat", tr: "Bölge",
               en: "Region", zh: "州" },
  "Город": { uz: "Shahar", tr: "Şehir", en: "City", zh: "城市" },
  "Район": { uz: "Tuman", tr: "İlçe", en: "District", zh: "区" },
  "Весь город": { uz: "Butun shahar", tr: "Tüm şehir",
                  en: "Whole city", zh: "全城" },
  "Районы не выделены": {
    uz: "Tumanlar ajratilmagan", tr: "İlçe ayrımı yok",
    en: "No districts listed", zh: "未划分区" },
  "Отмена": { uz: "Bekor qilish", tr: "Vazgeç",
              en: "Cancel", zh: "取消" },
  "Готово": { uz: "Tayyor", tr: "Tamam", en: "Done", zh: "完成" },
  "Мастера и производители на этой странице — демонстрационные": {
    uz: "Bu sahifadagi ustalar va ishlab chiqaruvchilar — namunali",
    tr: "Bu sayfadaki ustalar ve üreticiler tanıtım amaçlıdır",
    en: "Craftsmen and manufacturers on this page are demo data",
    zh: "本页的工匠与厂家为演示数据" },

  // --- Как это работает ---
  "Как это работает": {
    uz: "Bu qanday ishlaydi", tr: "Nasıl çalışır",
    en: "How it works", zh: "使用流程" },
  "Нарисуйте мебель": {
    uz: "Mebelni chizing", tr: "Mobilyanızı çizin",
    en: "Design your furniture", zh: "设计家具" },
  "Размеры, цвет, наполнение — всё видно сразу в 3D": {
    uz: "O‘lchamlar, rang, to‘ldirish — barchasi 3D da darhol ko‘rinadi",
    tr: "Ölçüler, renk, iç donanım — hepsi 3D’de anında görünür",
    en: "Sizes, colour, fittings — all visible in 3D at once",
    zh: "尺寸、颜色、内配，3D 中即时可见" },
  "Получите предложения": {
    uz: "Takliflarni oling", tr: "Teklifleri alın",
    en: "Receive offers", zh: "收到报价" },
  "Мастера вашего региона предложат цену и срок": {
    uz: "Hududingizdagi ustalar narx va muddat taklif qiladi",
    tr: "Bölgenizdeki ustalar fiyat ve teslim süresi önerir",
    en: "Craftsmen in your region will offer a price and a deadline",
    zh: "本地区工匠将给出价格与工期" },
  "Выберите мастера": {
    uz: "Ustani tanlang", tr: "Ustanızı seçin",
    en: "Choose a craftsman", zh: "选择工匠" },
  "Рейтинг, отзывы, портфолио — решаете вы": {
    uz: "Reyting, izohlar, portfolio — qaror sizda",
    tr: "Puan, yorumlar, portföy — karar sizin",
    en: "Rating, reviews, portfolio — the choice is yours",
    zh: "评分、评价、作品集 — 由您决定" },

  // --- Витрина исполнителей: слайдер топ-7 (этап 5) ---
  "Работы появятся здесь": {
    uz: "Ishlar shu yerda paydo bo‘ladi",
    tr: "Yapılan işler burada görünecek",
    en: "Work photos will appear here", zh: "作品照片将显示在此" },
  "Посмотреть работу": {
    uz: "Ishni kattalashtirish", tr: "İşi büyüt",
    en: "View the work", zh: "查看作品" },
  "Работа": { uz: "Ish", tr: "İş", en: "Work", zh: "作品" },
  "Написать": { uz: "Yozish", tr: "Mesaj gönder", en: "Message", zh: "发消息" },
  "Назад": { uz: "Orqaga", tr: "Geri", en: "Back", zh: "上一个" },
  "Вперёд": { uz: "Oldinga", tr: "İleri", en: "Next", zh: "下一个" },

  // --- Живой чат (этап 5) ---
  "Здесь появятся ваши переписки": {
    uz: "Bu yerda yozishmalaringiz paydo bo‘ladi",
    tr: "Yazışmalarınız burada görünecek",
    en: "Your conversations will appear here", zh: "您的对话将显示在此" },
  "Выберите мастера на витрине и нажмите «Написать»": {
    uz: "Vitrinadan ustani tanlang va «Yozish» tugmasini bosing",
    tr: "Vitrinden bir usta seçin ve «Mesaj gönder»e basın",
    en: "Pick a craftsman on the showcase and press “Message”",
    zh: "在展示区选择工匠并点击“发消息”" },
  "Нет сообщений": {
    uz: "Xabar yo‘q", tr: "Mesaj yok",
    en: "No messages", zh: "暂无消息" },
  "К списку переписок": {
    uz: "Yozishmalar ro‘yxatiga", tr: "Yazışma listesine dön",
    en: "Back to conversations", zh: "返回对话列表" },
  "Напишите первым — мастер получит уведомление в Telegram": {
    uz: "Birinchi bo‘lib yozing — usta Telegramda xabarnoma oladi",
    tr: "İlk siz yazın — ustaya Telegram’dan bildirim gider",
    en: "Write first — the craftsman gets a Telegram notification",
    zh: "先发消息 — 工匠会在 Telegram 收到通知" },
  "Восстанавливаем 3D…": {
    uz: "3D tiklanmoqda…", tr: "3D yeniden yükleniyor…",
    en: "Restoring 3D…", zh: "正在恢复 3D…" },

  // --- Кабинет исполнителя (этап 5) ---
  "Мой кабинет": {
    uz: "Mening kabinetim", tr: "Hesabım",
    en: "My cabinet", zh: "我的工作台" },
  "Мои работы и профиль": {
    uz: "Ishlarim va profilim", tr: "İşlerim ve profilim",
    en: "My work and profile", zh: "我的作品与资料" },
  "Мои работы": {
    uz: "Ishlarim", tr: "İşlerim", en: "My work", zh: "我的作品" },
  "Добавить фото": {
    uz: "Rasm qo‘shish", tr: "Fotoğraf ekle",
    en: "Add a photo", zh: "添加照片" },
  "Убрать работу": {
    uz: "Ishni olib tashlash", tr: "İşi kaldır",
    en: "Remove work", zh: "移除作品" },
  "Убрать эту работу?": {
    uz: "Bu ishni olib tashlaymizmi?", tr: "Bu iş kaldırılsın mı?",
    en: "Remove this work?", zh: "移除这件作品？" },
  "Первая работа станет главной на витрине": {
    uz: "Birinchi ish vitrinada asosiy bo‘ladi",
    tr: "İlk iş vitrinde ana görsel olur",
    en: "The first work becomes the main one on the showcase",
    zh: "第一件作品将作为展示主图" },
  "Профиль ждёт проверки — на витрину он попадёт после неё": {
    uz: "Profil tekshiruvni kutmoqda — vitrinaga undan keyin chiqadi",
    tr: "Profiliniz incelemeyi bekliyor — vitrine ondan sonra çıkar",
    en: "Your profile is awaiting review — it reaches the showcase after that",
    zh: "资料待审核，通过后才会出现在展示区" },
  "Название или имя": {
    uz: "Nomi yoki ismi", tr: "Ad veya firma adı",
    en: "Name or business name", zh: "名称或姓名" },
  "Специализация": {
    uz: "Ixtisoslik", tr: "Uzmanlık",
    en: "Specialisation", zh: "专长" },
  "Кухни, шкафы-купе, гардеробные": {
    uz: "Oshxonalar, kupe shkaflar, garderoblar",
    tr: "Mutfaklar, sürgülü dolaplar, giyinme odaları",
    en: "Kitchens, sliding wardrobes, walk-in closets",
    zh: "厨房、推拉衣柜、衣帽间" },
  "О себе": { uz: "O‘zim haqimda", tr: "Hakkımda",
              en: "About", zh: "关于我" },
  "Что делаете, сколько лет в деле, сроки": {
    uz: "Nima qilasiz, necha yil tajriba, muddatlar",
    tr: "Ne üretiyorsunuz, kaç yıldır bu işte, teslim süreleri",
    en: "What you make, years of experience, lead times",
    zh: "做什么、从业年限、工期" },
  // «Область» и «Город» уже переведены выше — в диалоге выбора места
  "Принимаю заказы": {
    uz: "Buyurtma qabul qilaman", tr: "Sipariş alıyorum",
    en: "Accepting orders", zh: "接受订单" },
  "Сохранить": { uz: "Saqlash", tr: "Kaydet",
                 en: "Save", zh: "保存" },
  "Сохранено": { uz: "Saqlandi", tr: "Kaydedildi",
                 en: "Saved", zh: "已保存" },
  "Закрыть": { uz: "Yopish", tr: "Kapat", en: "Close", zh: "关闭" },
  "Загружаем…": { uz: "Yuklanmoqda…", tr: "Yükleniyor…",
                  en: "Loading…", zh: "加载中…" },

  // --- Вкладки и страница правил (этап 5) ---
  "Конструктор": { uz: "Konstruktor", tr: "Tasarımcı",
                   en: "Designer", zh: "设计器" },
  "Мастера и производители": {
    uz: "Ustalar va ishlab chiqaruvchilar",
    tr: "Ustalar ve üreticiler",
    en: "Craftsmen and manufacturers", zh: "工匠与厂家" },
  "Как работает площадка": {
    uz: "Platforma qanday ishlaydi", tr: "Platform nasıl çalışır",
    en: "How the platform works", zh: "平台如何运作" },
  "Площадка не производит мебель. Здесь клиент рисует её сам, а делают мастера и цеха — те, кого вы выбрали.": {
    uz: "Platforma mebel ishlab chiqarmaydi. Mijoz uni o‘zi chizadi, "
      + "yasashni esa siz tanlagan ustalar va sexlar bajaradi.",
    tr: "Platform mobilya üretmez. Müşteri onu kendisi çizer, üretimi "
      + "ise sizin seçtiğiniz ustalar ve atölyeler yapar.",
    en: "The platform does not make furniture. The client designs it, "
      + "and the craftsmen and workshops you pick build it.",
    zh: "平台不生产家具。客户自己设计，由您挑选的工匠和工厂制作。" },
  "Клиенту": { uz: "Mijozga", tr: "Müşteriye",
               en: "For the client", zh: "给客户" },
  "Мастеру и производителю": {
    uz: "Usta va ishlab chiqaruvchiga", tr: "Ustaya ve üreticiye",
    en: "For craftsmen and manufacturers", zh: "给工匠与厂家" },
  "5 шагов": { uz: "5 qadam", tr: "5 adım", en: "5 steps", zh: "5 步" },
  "4 шага": { uz: "4 qadam", tr: "4 adım", en: "4 steps", zh: "4 步" },
  "Правила площадки": {
    uz: "Platforma qoidalari", tr: "Platform kuralları",
    en: "Platform rules", zh: "平台规则" },
  "Уже работает": { uz: "Allaqachon ishlaydi", tr: "Şu an çalışıyor",
                    en: "Already working", zh: "已上线" },
  "В разработке": { uz: "Ishlanmoqda", tr: "Geliştiriliyor",
                    en: "In progress", zh: "开发中" },

  // --- Кабинет: заявка на роль (этап 6) ---
  "Хотите принимать заказы?": {
    uz: "Buyurtma qabul qilmoqchimisiz?",
    tr: "Sipariş almak ister misiniz?",
    en: "Want to take orders?", zh: "想接单吗？" },
  "Мастер и производитель — разные роли: у частника цена и гибкость, у цеха сроки и объём. Выберите свою — администратор проверит и откроет кабинет с портфолио.": {
    uz: "Usta va ishlab chiqaruvchi — turli rollar: xususiy ustada narx "
      + "va moslashuvchanlik, sexda muddat va hajm. O‘zingiznikini "
      + "tanlang — administrator tekshirib, portfolioli kabinetni ochadi.",
    tr: "Usta ve üretici farklı rollerdir: bireyselde fiyat ve esneklik, "
      + "atölyede süre ve hacim. Kendinizinkini seçin — yönetici "
      + "inceleyip portföylü hesabı açar.",
    en: "Craftsman and manufacturer are different roles: a private "
      + "craftsman offers price and flexibility, a workshop offers "
      + "deadlines and volume. Pick yours — an administrator will review "
      + "it and open the cabinet with a portfolio.",
    zh: "工匠与厂家是不同角色：个人胜在价格与灵活，工厂胜在工期与产能。"
      + "选择您的角色，管理员审核后开通带作品集的工作台。" },
  "Я мастер": { uz: "Men ustaman", tr: "Ben ustayım",
                en: "I am a craftsman", zh: "我是工匠" },
  "Мы производство": {
    uz: "Biz ishlab chiqaruvchimiz", tr: "Biz üreticiyiz",
    en: "We are a workshop", zh: "我们是工厂" },
  "Заявка отправлена — администратор её посмотрит": {
    uz: "Ariza yuborildi — administrator ko‘rib chiqadi",
    tr: "Başvuru gönderildi — yönetici inceleyecek",
    en: "Application sent — an administrator will review it",
    zh: "申请已提交，管理员将进行审核" },
  "Ответ придёт в Telegram. Пока можно рисовать мебель и общаться с мастерами — это доступно всем.": {
    uz: "Javob Telegramga keladi. Shu vaqtda mebel chizish va ustalar "
      + "bilan muloqot qilish mumkin — bu hammaga ochiq.",
    tr: "Yanıt Telegram’a gelecek. Bu arada mobilya çizebilir ve "
      + "ustalarla yazışabilirsiniz — bunlar herkese açık.",
    en: "The answer will arrive in Telegram. Meanwhile you can design "
      + "furniture and talk to craftsmen — that is open to everyone.",
    zh: "答复将通过 Telegram 发送。在此期间您仍可设计家具并与工匠沟通。" },

  // --- Управление людьми (этап 6) ---
  "Люди": { uz: "Odamlar", tr: "Kişiler", en: "People", zh: "用户" },
  "Каталог и цены": {
    uz: "Katalog va narxlar", tr: "Katalog ve fiyatlar",
    en: "Catalogue and prices", zh: "目录与价格" },
  "Карточка на витрине": {
    uz: "Vitrinadagi karta", tr: "Vitrindeki kart",
    en: "Showcase card", zh: "展示卡片" },
  "Переписки": {
    uz: "Yozishmalar", tr: "Yazışmalar",
    en: "Conversations", zh: "对话" },
  "Как вас зовут": {
    uz: "Ismingiz nima", tr: "Adınız nedir",
    en: "Your name", zh: "您的姓名" },
  "Проектов пока нет": {
    uz: "Hozircha loyihalar yo‘q", tr: "Henüz proje yok",
    en: "No projects yet", zh: "暂无项目" },
  "Нарисованная мебель хранится за вами: открыть её можно с любого устройства, войдя в кабинет.": {
    uz: "Chizilgan mebel sizga biriktiriladi: kabinetga kirib, uni "
      + "istalgan qurilmadan ochish mumkin.",
    tr: "Çizdiğiniz mobilya hesabınıza bağlıdır: hesaba girerek "
      + "istediğiniz cihazdan açabilirsiniz.",
    en: "Your designs stay with your account: open them from any device "
      + "after signing in.",
    zh: "您设计的家具保存在账户中，登录后可在任意设备打开。" },
  "Так вас увидит клиент. Рейтинг и число заказов ставит площадка — их здесь нет намеренно.": {
    uz: "Mijoz sizni shunday ko‘radi. Reyting va buyurtmalar sonini "
      + "platforma qo‘yadi — ular bu yerda ataylab yo‘q.",
    tr: "Müşteri sizi böyle görür. Puanı ve sipariş sayısını platform "
      + "belirler — burada bilerek yok.",
    en: "This is how a client sees you. Rating and order count are set "
      + "by the platform — they are deliberately not here.",
    zh: "这就是客户看到的您。评分与订单数由平台给出，此处刻意不显示。" },
  "Материалы, фурнитура, наполнение, нормы цеха и расценки мастеров. Это математика конструктора: поменяли цену листа — сразу изменилась цена изделия у клиента.": {
    uz: "Materiallar, furnitura, to‘ldirish, sex me’yorlari va usta "
      + "narxlari. Bu konstruktor matematikasi: list narxini "
      + "o‘zgartirdingiz — mijozdagi narx ham darhol o‘zgaradi.",
    tr: "Malzemeler, aksesuar, iç donanım, atölye normları ve usta "
      + "fiyatları. Bu tasarımcının matematiğidir: levha fiyatını "
      + "değiştirdiniz — müşterideki fiyat da anında değişir.",
    en: "Materials, hardware, fittings, workshop norms and craftsmen "
      + "rates. This is the designer maths: change the sheet price and "
      + "the client price changes at once.",
    zh: "材料、五金、内配、车间标准与工匠费率。这是设计器的算法：改板材价，"
      + "客户端价格立即变化。" },
  "Открыть дашборд каталога": {
    uz: "Katalog boshqaruvini ochish", tr: "Katalog panelini aç",
    en: "Open the catalogue dashboard", zh: "打开目录面板" },
  "⚠️ Дашборд пока не закрыт паролем: пока сайт доступен только по внутренней сети, это терпимо, но до домена переменную MEBEL_ADMIN_TOKEN нужно задать.": {
    uz: "⚠️ Boshqaruv hali parol bilan yopilmagan: sayt faqat ichki "
      + "tarmoqda ochiq ekan, bunga chidasa bo‘ladi, lekin domengacha "
      + "MEBEL_ADMIN_TOKEN o‘zgaruvchisini belgilash kerak.",
    tr: "⚠️ Panel henüz parolayla kapatılmadı: site yalnızca iç ağdan "
      + "erişilebilirken buna katlanılır, ancak alan adına geçmeden "
      + "MEBEL_ADMIN_TOKEN tanımlanmalıdır.",
    en: "⚠️ The dashboard is not password-protected yet: tolerable while "
      + "the site is reachable only on the internal network, but "
      + "MEBEL_ADMIN_TOKEN must be set before going to a domain.",
    zh: "⚠️ 面板尚未设置密码：站点仅内网可访问时尚可接受，但上线域名前"
      + "必须设置 MEBEL_ADMIN_TOKEN。" },
  "Кабинет открывается после входа": {
    uz: "Kabinet kirgandan keyin ochiladi",
    tr: "Hesap, giriş yaptıktan sonra açılır",
    en: "The cabinet opens after signing in", zh: "登录后可进入工作台" },
  "Открыть мой кабинет": {
    uz: "Kabinetimni ochish", tr: "Hesabımı aç",
    en: "Open my cabinet", zh: "打开我的工作台" },
  "заявка отправлена": {
    uz: "ariza yuborildi", tr: "başvuru gönderildi",
    en: "application sent", zh: "申请已提交" },
  "Мой профиль": {
    uz: "Mening profilim", tr: "Profilim",
    en: "My profile", zh: "我的资料" },
  "Без имени": { uz: "Ismsiz", tr: "İsimsiz", en: "No name", zh: "未命名" },
  "демо": { uz: "namuna", tr: "demo", en: "demo", zh: "演示" },
  "заблокирован": {
    uz: "bloklangan", tr: "engellendi",
    en: "blocked", zh: "已封禁" },
  "работ": { uz: "ish", tr: "iş", en: "works", zh: "件作品" },
  "Просит роль": {
    uz: "Rol so‘ramoqda", tr: "Rol talep ediyor",
    en: "Requests role", zh: "申请角色" },
  "Профиль не одобрен — на витрине его нет": {
    uz: "Profil tasdiqlanmagan — vitrinada yo‘q",
    tr: "Profil onaylanmadı — vitrinde görünmüyor",
    en: "Profile not approved — it is not on the showcase",
    zh: "资料未审核通过，未在展示区显示" },
  "Роль": { uz: "Rol", tr: "Rol", en: "Role", zh: "角色" },
  "Одобрить на витрину": {
    uz: "Vitrinaga tasdiqlash", tr: "Vitrine onayla",
    en: "Approve for the showcase", zh: "批准展示" },
  "Снять с витрины": {
    uz: "Vitrinadan olib tashlash", tr: "Vitrinden kaldır",
    en: "Remove from the showcase", zh: "从展示区移除" },
  "Заблокировать": {
    uz: "Bloklash", tr: "Engelle", en: "Block", zh: "封禁" },
  "Вернуть": { uz: "Qaytarish", tr: "Geri aç",
               en: "Unblock", zh: "解封" },
  "Заблокировать этого человека?": {
    uz: "Bu odamni bloklaymizmi?", tr: "Bu kişi engellensin mi?",
    en: "Block this person?", zh: "封禁此用户？" },
  "Вернуть доступ?": {
    uz: "Kirishni qaytaramizmi?", tr: "Erişim geri verilsin mi?",
    en: "Restore access?", zh: "恢复其访问权限？" },
  "Поиск: имя или @username": {
    uz: "Qidiruv: ism yoki @username",
    tr: "Arama: ad veya @username",
    en: "Search: name or @username", zh: "搜索：姓名或 @username" },
  "Все роли": { uz: "Barcha rollar", tr: "Tüm roller",
                en: "All roles", zh: "全部角色" },
  "Только ждущие решения": {
    uz: "Faqat qaror kutayotganlar", tr: "Yalnızca karar bekleyenler",
    en: "Only awaiting a decision", zh: "仅待处理" },
  "Никто не ждёт решения — всё разобрано": {
    uz: "Hech kim qaror kutmayapti — hammasi hal qilingan",
    tr: "Karar bekleyen yok — hepsi tamam",
    en: "Nobody is waiting — everything is handled",
    zh: "无待处理事项" },
  "человек": { uz: "kishi", tr: "kişi", en: "people", zh: "人" },
  "мастеров": { uz: "usta", tr: "usta", en: "craftsmen", zh: "工匠" },
  "производств": {
    uz: "ishlab chiqaruvchi", tr: "üretici",
    en: "workshops", zh: "厂家" },
  "на витрине": {
    uz: "vitrinada", tr: "vitrinde",
    en: "on the showcase", zh: "在展示区" },
  "ждут решения": {
    uz: "qaror kutmoqda", tr: "karar bekliyor",
    en: "awaiting a decision", zh: "待处理" },
  "заблокировано": {
    uz: "bloklangan", tr: "engellenmiş",
    en: "blocked", zh: "已封禁" },
};

// Подмешиваем в общий словарь: `t()` конструктора начинает знать и
// строки сайта. Один движок, один язык, одна точка правды
Object.assign(DICT, SITE);

export { SITE };
