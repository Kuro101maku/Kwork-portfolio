/**
 * Конфигурация 3 сценариев парсеров для интерактивного стенда.
 */
(function (global) {
  'use strict';

  function normalizePhoneRu(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 11 && (digits[0] === '7' || digits[0] === '8')) {
      return (
        '+7 (' +
        digits.slice(1, 4) +
        ') ' +
        digits.slice(4, 7) +
        '-' +
        digits.slice(7, 9) +
        '-' +
        digits.slice(9, 11)
      );
    }
    return null;
  }

  // =========================================================================
  // КЕЙС 01 (Базовый) — Парсер каталога товаров и прайсов
  // =========================================================================
  const CATALOG_RAW_PAGES = [
    {
      page: 1,
      items: [
        { sku: 'PRD-1041', name: 'Беспроводная мышь Aero M2', priceRaw: '2 490 ₽', priceNum: 2490, oldPriceRaw: '2 990 ₽', oldPriceNum: 2990, inStock: true, url: 'https://shop.demo/p/aero-m2' },
        { sku: 'PRD-1042', name: 'Механическая клавиатура K87', priceRaw: '5 890 ₽', priceNum: 5890, oldPriceRaw: '6 500 ₽', oldPriceNum: 6500, inStock: true, url: 'https://shop.demo/p/k87' },
        { sku: 'PRD-1043', name: 'Подставка под ноутбук AluStand', priceRaw: '1 790 ₽', priceNum: 1790, oldPriceRaw: '', oldPriceNum: '', inStock: false, url: 'https://shop.demo/p/alustand' },
        { sku: 'PRD-1044', name: 'USB-C хаб 7-в-1 ProDock', priceRaw: '3 190 ₽', priceNum: 3190, oldPriceRaw: '3 690 ₽', oldPriceNum: 3690, inStock: true, url: 'https://shop.demo/p/prodock' }
      ]
    },
    {
      page: 2,
      items: [
        { sku: 'PRD-1045', name: 'Веб-камера StreamCam 2K', priceRaw: '4 450 ₽', priceNum: 4450, oldPriceRaw: '4 990 ₽', oldPriceNum: 4990, inStock: true, url: 'https://shop.demo/p/streamcam' },
        { sku: 'PRD-1046', name: 'Коврик XXL DeskMat', priceRaw: '1 150 ₽', priceNum: 1150, oldPriceRaw: '', oldPriceNum: '', inStock: false, url: 'https://shop.demo/p/deskmat' },
        { sku: 'PRD-1047', name: 'Микрофон StudioMini USB', priceRaw: '3 990 ₽', priceNum: 3990, oldPriceRaw: '4 500 ₽', oldPriceNum: 4500, inStock: true, url: 'https://shop.demo/p/studiomini' },
        { sku: 'PRD-1048', name: 'Лампа на монитор LightBar', priceRaw: '2 890 ₽', priceNum: 2890, oldPriceRaw: '3 200 ₽', oldPriceNum: 3200, inStock: true, url: 'https://shop.demo/p/lightbar' }
      ]
    },
    {
      page: 3,
      items: [
        { sku: 'PRD-1049', name: 'Зарядная станция GaN 65W', priceRaw: '2 690 ₽', priceNum: 2690, oldPriceRaw: '3 100 ₽', oldPriceNum: 3100, inStock: true, url: 'https://shop.demo/p/gan65' },
        { sku: 'PRD-1050', name: 'Кабель Type-C 100W (2 м)', priceRaw: '790 ₽', priceNum: 790, oldPriceRaw: '', oldPriceNum: '', inStock: false, url: 'https://shop.demo/p/cable-2m' },
        { sku: 'PRD-1051', name: 'Держатель наушников HookPro', priceRaw: '950 ₽', priceNum: 950, oldPriceRaw: '1 200 ₽', oldPriceNum: 1200, inStock: true, url: 'https://shop.demo/p/hookpro' },
        { sku: 'PRD-1052', name: 'Внешний SSD Box NVMe', priceRaw: '2 190 ₽', priceNum: 2190, oldPriceRaw: '2 490 ₽', oldPriceNum: 2490, inStock: true, url: 'https://shop.demo/p/nvme-box' }
      ]
    }
  ];

  const catalogScenario = {
    id: 'catalog',
    aliases: ['01', '1', 'shop', 'price'],
    tabCode: '01 · КАТАЛОГ',
    tabTitle: 'Каталог и прайсы',
    tabSubtitle: 'Пагинация, наличие, нормализация цен',
    tableTitle: 'Выгрузка каталога товаров',

    options: [
      { id: 'onlyInStock', label: 'Только в наличии', defaultChecked: true },
      { id: 'normalizePrice', label: 'Нормализовать цены в числа', defaultChecked: true },
      { id: 'includeOldPrice', label: 'Включать старую цену', defaultChecked: true }
    ],

    details: {
      badge: '01 · Базовый уровень',
      title: 'Парсер каталога товаров и прайсов',
      goal: 'Избавляет от многочасового ручного копирования карточек с сайта поставщика или маркетплейса. За пару минут собирает актуальный прайс-лист с ценами, остатками и ссылками.',
      features: [
        'Постраничный обход каталога (?page=1..3)',
        'Фильтр «Только в наличии» — пропуск позиций с остатком 0',
        'Очистка цен от символов валюты и пробелов в числа для Excel',
        'Мгновенная выгрузка собранной таблицы в CSV (UTF-8 BOM) и JSON'
      ],
      stack: ['Python 3.11+', 'requests / httpx', 'BeautifulSoup4 / lxml', 'pandas / openpyxl'],
      architecture:
        'Скрипт обходит пагинацию и карточки товаров, очищает цены регулярными выражениями, отсеивает неактуальные позиции и сохраняет итоговую таблицу в Excel/CSV или отправляет по расписанию.'
    },

    buildRunPlan: function (opts) {
      const columns = [
        { key: 'sku', label: 'Артикул', type: 'mono' },
        { key: 'name', label: 'Название', type: 'text' },
        { key: 'price', label: opts.normalizePrice ? 'Цена (число)' : 'Цена', type: 'mono' }
      ];

      if (opts.includeOldPrice) {
        columns.push({ key: 'oldPrice', label: 'Старая цена', type: 'mono' });
      }

      columns.push({ key: 'stock', label: 'Наличие', type: 'badge' });
      columns.push({ key: 'url', label: 'Ссылка', type: 'url' });

      const steps = [];
      let found = 0;
      let skipped = 0;
      let exported = 0;

      steps.push({
        delay: 260,
        progress: 8,
        logs: [
          { level: 'info', text: 'Инициализация сессии · Целевой ресурс: https://shop.demo/catalog' },
          { level: 'muted', text: 'Фильтр «Только в наличии»: ' + (opts.onlyInStock ? 'ВКЛ' : 'ВЫКЛ') }
        ],
        metrics: [
          { label: 'Найдено', value: 0 },
          { label: 'Пропущено', value: 0 },
          { label: 'В выгрузке', value: 0 }
        ]
      });

      const totalPages = CATALOG_RAW_PAGES.length;

      CATALOG_RAW_PAGES.forEach(function (pageObj, pIdx) {
        const pageProgress = Math.round(((pIdx + 1) / totalPages) * 84) + 10;
        const pageLogs = [
          { level: 'info', text: 'GET /catalog?page=' + pageObj.page + ' — 200 OK (' + pageObj.items.length + ' карточек)' }
        ];
        const rows = [];
        const exportRows = [];

        pageObj.items.forEach(function (item) {
          found += 1;

          if (opts.onlyInStock && !item.inStock) {
            skipped += 1;
            pageLogs.push({
              level: 'warn',
              text: 'Пропущено (нет в наличии): ' + item.sku + ' · ' + item.name
            });
            return;
          }

          exported += 1;

          const priceValue = opts.normalizePrice ? item.priceNum : item.priceRaw;
          const oldPriceValue = opts.normalizePrice
            ? (item.oldPriceNum !== '' ? item.oldPriceNum : '—')
            : (item.oldPriceRaw || '—');

          const displayRow = {
            sku: item.sku,
            name: item.name,
            price: String(priceValue),
            stock: {
              text: item.inStock ? 'В наличии' : 'Нет в наличии',
              tone: item.inStock ? 'success' : 'warn'
            },
            url: item.url
          };

          const exportRow = {
            sku: item.sku,
            name: item.name,
            price: priceValue
          };

          if (opts.includeOldPrice) {
            displayRow.oldPrice = String(oldPriceValue);
            exportRow.oldPrice = opts.normalizePrice
              ? (item.oldPriceNum !== '' ? item.oldPriceNum : null)
              : (item.oldPriceRaw || '');
          }

          exportRow.inStock = item.inStock;
          exportRow.url = item.url;

          rows.push(displayRow);
          exportRows.push(exportRow);
        });

        if (opts.normalizePrice) {
          pageLogs.push({
            level: 'muted',
            text: 'Страница ' + pageObj.page + ': цены приведены к числовому формату'
          });
        }

        steps.push({
          delay: 480,
          progress: pageProgress,
          logs: pageLogs,
          rows: rows,
          exportRows: exportRows,
          metrics: [
            { label: 'Найдено', value: found },
            { label: 'Пропущено', value: skipped },
            { label: 'В выгрузке', value: exported }
          ]
        });
      });

      steps.push({
        delay: 280,
        progress: 100,
        logs: [
          { level: 'success', text: 'Готово! Собрано позиций: ' + exported + ' (пропущено: ' + skipped + ')' }
        ],
        metrics: [
          { label: 'Найдено', value: found },
          { label: 'Пропущено', value: skipped },
          { label: 'В выгрузке', value: exported }
        ]
      });

      return { columns: columns, steps: steps };
    }
  };

  // =========================================================================
  // КЕЙС 02 (Средний) — Мониторинг цен и сравнение конкурентов
  // =========================================================================
  const MONITOR_ITEMS = [
    { sku: 'SKU-401', product: 'Смарт-часы Pulse S4', ourPrice: 11900, competitor: 'TechMarket', compPrice: 10950, ua: 'Chrome/128 (Windows 10)' },
    { sku: 'SKU-402', product: 'Наушники AirBeat Pro', ourPrice: 7490, competitor: 'GadgetStore', compPrice: 7890, ua: 'Safari/17.5 (macOS)' },
    { sku: 'SKU-403', product: 'Портативный монитор 15.6"', ourPrice: 18500, competitor: 'ElectroHub', compPrice: 17200, ua: 'Firefox/130 (Linux)' },
    { sku: 'SKU-404', product: 'Роутер Wi-Fi 6 AX3000', ourPrice: 5290, competitor: 'TechMarket', compPrice: 5290, ua: 'Chrome/128 (Android)' },
    { sku: 'SKU-405', product: 'SSD NVMe 1 ТБ Gen4', ourPrice: 8900, competitor: 'ElectroHub', compPrice: 8100, ua: 'Edge/128 (Windows 11)' },
    { sku: 'SKU-406', product: 'Веб-камера Focus 4K', ourPrice: 6400, competitor: 'GadgetStore', compPrice: 6750, ua: 'Safari/17.6 (iOS)' },
    { sku: 'SKU-407', product: 'Микрофон VoiceCast', ourPrice: 4800, competitor: 'TechMarket', compPrice: 4650, ua: 'Chrome/127 (macOS)' },
    { sku: 'SKU-408', product: 'ИБП Office 850VA', ourPrice: 7100, competitor: 'ElectroHub', compPrice: 7350, ua: 'Firefox/129 (Windows 10)' }
  ];

  const monitorScenario = {
    id: 'monitor',
    aliases: ['02', '2', 'prices', 'competitors'],
    tabCode: '02 · МОНИТОРИНГ',
    tabTitle: 'Мониторинг конкурентов',
    tabSubtitle: 'Ротация UA, сравнение цен, демпинг',
    tableTitle: 'Сводка отклонений цен конкурентов',

    options: [
      { id: 'rotateUa', label: 'Ротация User-Agent + паузы', defaultChecked: true },
      { id: 'onlyDumping', label: 'Показать только демпинг', defaultChecked: false },
      { id: 'highlightCritical', label: 'Отмечать критичный демпинг (>5%)', defaultChecked: true }
    ],

    details: {
      badge: '02 · Средний уровень',
      title: 'Мониторинг цен и выявление демпинга конкурентов',
      goal: 'Позволяет отделу закупок или селлеру ежедневно отслеживать цены конкурентов по заданным SKU, оперативно реагировать на демпинг и не терять маржу.',
      features: [
        'Имитация ротации User-Agent и вежливых пауз между запросами',
        'Автоматический расчёт разницы в процентах относительно вашей цены',
        'Цветовые индикаторы статуса («Демпинг», «Критичный демпинг», «Мы дешевле»)',
        'Фильтр отчёта только по проблемным позициям перед выгрузкой'
      ],
      stack: ['Python + httpx (async)', 'Playwright (для JS-сайтов)', 'Proxy / UA rotation', 'Google Sheets API / Telegram-алерты'],
      architecture:
        'Для сайтов с динамической загрузкой цен применяется Playwright или перехват XHR-запросов, настраивается ротация User-Agent/прокси и отправка уведомлений в Telegram при падении цены ниже порога.'
    },

    buildRunPlan: function (opts) {
      const columns = [
        { key: 'product', label: 'Позиция', type: 'text' },
        { key: 'ourPrice', label: 'Наша цена', type: 'mono' },
        { key: 'competitor', label: 'Конкурент', type: 'text' },
        { key: 'compPrice', label: 'Цена конк.', type: 'mono' },
        { key: 'diff', label: 'Разница %', type: 'mono' },
        { key: 'status', label: 'Индикатор', type: 'badge' }
      ];

      const steps = [];
      let checked = 0;
      let dumpingCount = 0;
      let exported = 0;

      steps.push({
        delay: 260,
        progress: 6,
        logs: [
          { level: 'info', text: 'Загружен список отслеживания: ' + MONITOR_ITEMS.length + ' SKU · Источники: 3 площадки' },
          { level: 'muted', text: opts.rotateUa ? 'Включена ротация User-Agent и случайные паузы 0.4–0.9s' : 'Режим без ротации заголовков' }
        ],
        metrics: [
          { label: 'Проверено SKU', value: 0 },
          { label: 'Демпинг', value: 0 },
          { label: 'В таблице', value: 0 }
        ]
      });

      MONITOR_ITEMS.forEach(function (item, idx) {
        checked += 1;
        const diffPctNum = ((item.compPrice - item.ourPrice) / item.ourPrice) * 100;
        const diffFormatted = (diffPctNum > 0 ? '+' : '') + diffPctNum.toFixed(1) + '%';
        const isDumping = item.compPrice < item.ourPrice;
        const isCritical = opts.highlightCritical && diffPctNum <= -5;

        if (isDumping) dumpingCount += 1;

        const logs = [];
        if (opts.rotateUa) {
          logs.push({
            level: 'muted',
            text: '[' + item.competitor + '] UA: ' + item.ua + ' · пауза 0.' + (4 + (idx % 5)) + 's'
          });
        }

        if (isDumping) {
          logs.push({
            level: 'warn',
            text: item.sku + ' · ' + item.product + ': конкурент дешевле (' + item.compPrice + ' vs ' + item.ourPrice + ', ' + diffFormatted + ')'
          });
        } else {
          logs.push({
            level: 'info',
            text: item.sku + ' · ' + item.product + ': ' + item.compPrice + ' ₽ (' + diffFormatted + ')'
          });
        }

        const rows = [];
        const exportRows = [];

        if (!opts.onlyDumping || isDumping) {
          exported += 1;

          let badgeText = 'Паритет';
          let badgeTone = 'neutral';

          if (isCritical) {
            badgeText = 'Критичный демпинг';
            badgeTone = 'danger';
          } else if (isDumping) {
            badgeText = 'Демпинг';
            badgeTone = 'warn';
          } else if (item.compPrice > item.ourPrice) {
            badgeText = 'Мы дешевле';
            badgeTone = 'success';
          }

          rows.push({
            product: item.product,
            ourPrice: item.ourPrice + ' ₽',
            competitor: item.competitor,
            compPrice: item.compPrice + ' ₽',
            diff: diffFormatted,
            status: { text: badgeText, tone: badgeTone }
          });

          exportRows.push({
            sku: item.sku,
            product: item.product,
            ourPrice: item.ourPrice,
            competitor: item.competitor,
            competitorPrice: item.compPrice,
            diffPercent: Number(diffPctNum.toFixed(1)),
            status: badgeText
          });
        }

        const progress = Math.round(((idx + 1) / MONITOR_ITEMS.length) * 88) + 8;

        steps.push({
          delay: opts.rotateUa ? 430 : 280,
          progress: progress,
          logs: logs,
          rows: rows,
          exportRows: exportRows,
          metrics: [
            { label: 'Проверено SKU', value: checked },
            { label: 'Демпинг', value: dumpingCount },
            { label: 'В таблице', value: exported }
          ]
        });
      });

      steps.push({
        delay: 250,
        progress: 100,
        logs: [
          { level: 'success', text: 'Мониторинг завершён · Выявлено случаев демпинга: ' + dumpingCount + ' из ' + checked }
        ],
        metrics: [
          { label: 'Проверено SKU', value: checked },
          { label: 'Демпинг', value: dumpingCount },
          { label: 'В таблице', value: exported }
        ]
      });

      return { columns: columns, steps: steps };
    }
  };

  // =========================================================================
  // КЕЙС 03 (Продвинутый) — Сбор и очистка базы контактов / объявлений
  // =========================================================================
  const CONTACTS_BATCHES = [
    {
      source: 'Справочник · стр. 1',
      items: [
        { name: 'ООО «ТехноСтрой»', category: 'Стройматериалы', phone: '8 (495) 234-56-78', site: 'tehnostroy.demo', city: 'Москва' },
        { name: 'Сервис «АвтоМастер»', category: 'Автосервис', phone: '+79261112233', site: 'avtomaster.demo', city: 'Москва' },
        { name: 'ООО «ТехноСтрой» (филиал)', category: 'Стройматериалы', phone: '84952345678', site: 'tehnostroy.demo', city: 'Москва', isDuplicateOf: '8 (495) 234-56-78' },
        { name: 'ИП Волков Д.А.', category: 'Грузоперевозки', phone: 'нет номера', site: '—', city: 'Химки', isBroken: true },
        { name: 'Студия «Грань»', category: 'Дизайн интерьеров', phone: '8-812-555-01-99', site: 'gran-studio.demo', city: 'Санкт-Петербург' }
      ]
    },
    {
      source: 'Справочник · стр. 2',
      items: [
        { name: 'Клиника «МедПлюс»', category: 'Медицина', phone: '+7 (495) 777-88-99', site: 'medplus.demo', city: 'Москва' },
        { name: 'Агентство «Вектор»', category: 'B2B-маркетинг', phone: '8 (812) 309-44-12', site: 'vektor-b2b.demo', city: 'Санкт-Петербург' },
        { name: 'АвтоМастер СТО', category: 'Автосервис', phone: '8 (926) 111-22-33', site: 'avtomaster.demo', city: 'Москва', isDuplicateOf: '+79261112233' },
        { name: 'Типография «Лист»', category: 'Полиграфия', phone: '89164445566', site: 'list-print.demo', city: 'Подольск' },
        { name: 'Склад «Логистик»', category: 'Складские услуги', phone: '12345', site: 'broken-url', city: 'Казань', isBroken: true }
      ]
    },
    {
      source: 'Справочник · стр. 3',
      items: [
        { name: 'Центр «ПрофБух»', category: 'Бухгалтерия', phone: '8 (499) 600-12-34', site: 'profbuh.demo', city: 'Москва' },
        { name: 'Фабрика «УралМебель»', category: 'Мебель оптом', phone: '+73432223344', site: 'uralmebel.demo', city: 'Екатеринбург' },
        { name: 'Студия «Грань» (дубль)', category: 'Дизайн интерьеров', phone: '+7 812 555 01 99', site: 'gran-studio.demo', city: 'Санкт-Петербург', isDuplicateOf: '8-812-555-01-99' },
        { name: 'Пекарня «Сдоба»', category: 'Общепит', phone: '8 (843) 210-98-76', site: 'sdoba.demo', city: 'Казань' },
        { name: 'IT-интегратор «Синтез»', category: 'Автоматизация', phone: '+79035557788', site: 'sintez-it.demo', city: 'Новосибирск' }
      ]
    }
  ];

  const contactsScenario = {
    id: 'contacts',
    aliases: ['03', '3', 'leads', 'b2b'],
    tabCode: '03 · БАЗА / B2B',
    tabTitle: 'Сбор и очистка базы',
    tabSubtitle: 'Дедупликация, валидация, нормализация',
    tableTitle: 'Очищенная база контактов для CRM',

    options: [
      { id: 'dedupe', label: 'Убирать дубли', defaultChecked: true },
      { id: 'cleanPhones', label: 'Очищать формат телефонов (+7)', defaultChecked: true },
      { id: 'dropBroken', label: 'Отсеивать битые записи', defaultChecked: true }
    ],

    details: {
      badge: '03 · Продвинутый уровень',
      title: 'Сбор и очистка базы контактов / объявлений',
      goal: 'Готовит чистую контактную базу для отдела продаж, холодного обзвона или импорта в CRM (amoCRM / Bitrix24) без ручной чистки дублей и битых номеров.',
      features: [
        'Автоматическая дедупликация по нормализованному номеру телефона',
        'Приведение разнородных телефонов к единому формату +7 (XXX) XXX-XX-XX',
        'Отсев битых и пустых записей с детальным отчётом в логах',
        'Готовый CSV/JSON на выходе без мусора'
      ],
      stack: ['Python 3.11+', 'Playwright / aiohttp', 'phonenumbers / regex', 'SQLite / pandas / CRM API'],
      architecture:
        'Пайплайн разделён на этапы Extract → Transform → Load: сначала сырые карточки складываются в промежуточную БД, затем проходят дедупликацию и валидацию формата телефонов/доменов перед экспортом.'
    },

    buildRunPlan: function (opts) {
      const columns = [
        { key: 'name', label: 'Компания', type: 'text' },
        { key: 'category', label: 'Ниша', type: 'text' },
        { key: 'phone', label: 'Телефон', type: 'mono' },
        { key: 'site', label: 'Сайт', type: 'url' },
        { key: 'city', label: 'Город', type: 'text' },
        { key: 'validation', label: 'Статус', type: 'badge' }
      ];

      const steps = [];
      const seenPhones = new Set();
      let found = 0;
      let removedDupes = 0;
      let removedBroken = 0;
      let exported = 0;

      steps.push({
        delay: 260,
        progress: 6,
        logs: [
          { level: 'info', text: 'Запуск ETL-пайплайна очистки контактов · Источников: ' + CONTACTS_BATCHES.length },
          {
            level: 'muted',
            text:
              'Правила: дубли=' + (opts.dedupe ? 'удалять' : 'оставлять') +
              ', формат телефона=' + (opts.cleanPhones ? '+7' : 'сырой') +
              ', битые=' + (opts.dropBroken ? 'отсеивать' : 'оставлять')
          }
        ],
        metrics: [
          { label: 'Найдено', value: 0 },
          { label: 'Дублей удалено', value: 0 },
          { label: 'Битых отсеяно', value: 0 },
          { label: 'В итог', value: 0 }
        ]
      });

      CONTACTS_BATCHES.forEach(function (batch, bIdx) {
        const batchLogs = [
          { level: 'info', text: 'Загрузка батча [' + batch.source + '] — ' + batch.items.length + ' записей' }
        ];
        const rows = [];
        const exportRows = [];

        batch.items.forEach(function (item) {
          found += 1;
          const normalizedPhone = normalizePhoneRu(item.phone);
          const dedupeKey = normalizedPhone || item.phone;
          const isInvalid = Boolean(item.isBroken) || !normalizedPhone;
          const isDupe = !isInvalid && seenPhones.has(dedupeKey);

          if (!isInvalid) {
            seenPhones.add(dedupeKey);
          }

          if (isInvalid && opts.dropBroken) {
            removedBroken += 1;
            batchLogs.push({
              level: 'warn',
              text: 'Отсеяна битая запись: ' + item.name + ' (телефон: «' + item.phone + '»)'
            });
            return;
          }

          if (isDupe && opts.dedupe) {
            removedDupes += 1;
            batchLogs.push({
              level: 'warn',
              text: 'Удалён дубль: ' + item.name + ' (' + dedupeKey + ')'
            });
            return;
          }

          exported += 1;
          const finalPhone = (opts.cleanPhones && normalizedPhone) ? normalizedPhone : item.phone;

          let statusText = 'Валидна';
          let statusTone = 'success';
          if (isInvalid) {
            statusText = 'Ошибка формата';
            statusTone = 'danger';
          } else if (isDupe) {
            statusText = 'Дубль';
            statusTone = 'warn';
          }

          rows.push({
            name: item.name,
            category: item.category,
            phone: finalPhone,
            site: item.site,
            city: item.city,
            validation: { text: statusText, tone: statusTone }
          });

          exportRows.push({
            company: item.name,
            category: item.category,
            phone: finalPhone,
            website: item.site,
            city: item.city,
            status: statusText
          });
        });

        const progress = Math.round(((bIdx + 1) / CONTACTS_BATCHES.length) * 86) + 10;

        steps.push({
          delay: 520,
          progress: progress,
          logs: batchLogs,
          rows: rows,
          exportRows: exportRows,
          metrics: [
            { label: 'Найдено', value: found },
            { label: 'Дублей удалено', value: removedDupes },
            { label: 'Битых отсеяно', value: removedBroken },
            { label: 'В итог', value: exported }
          ]
        });
      });

      steps.push({
        delay: 280,
        progress: 100,
        logs: [
          {
            level: 'success',
            text:
              'Итог: Найдено: ' + found +
              ' · Дублей удалено: ' + removedDupes +
              ' · Битых отсеяно: ' + removedBroken +
              ' · В итог: ' + exported
          }
        ],
        metrics: [
          { label: 'Найдено', value: found },
          { label: 'Дублей удалено', value: removedDupes },
          { label: 'Битых отсеяно', value: removedBroken },
          { label: 'В итог', value: exported }
        ]
      });

      return { columns: columns, steps: steps };
    }
  };

  global.PARSER_SCENARIOS = [
    catalogScenario,
    monitorScenario,
    contactsScenario
  ];
})(window);