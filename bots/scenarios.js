/**
 * Сценарии для Telegram-эмулятора.
 * Для добавления нового шага или изменения текстов достаточно отредактировать нужный кейс.
 */
(function (global) {
  'use strict';

  function formatPrice(value) {
    return Number(value).toLocaleString('ru-RU') + ' ₽';
  }

  function randomOrderId(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  }

  // =========================================================================
  // КЕЙС 01 (Базовый) — ServiceLeadBot
  // =========================================================================
  const serviceLeadScenario = {
    id: 'lead',
    aliases: ['01', '1', 'service'],
    tabCode: '01 · ЗАЯВКИ',
    tabTitle: 'Заявки и запись',
    tabSubtitle: 'Пошаговый FSM-сбор контактов',

    bot: {
      name: 'ServiceLeadBot',
      avatar: 'SL',
      avatarGradient: 'linear-gradient(135deg, #4b83bd, #2e5d8f)',
      introTitle: 'Что умеет этот бот?',
      introText:
        'Принимает заявки на услуги по шагам (FSM), проверяет корректность телефона и формирует карточку для менеджера.'
    },

    tech: {
      badge: '01 · Базовый уровень',
      title: 'Бот приёма заявок и записи (ServiceLeadBot)',
      goal: 'Автоматизирует первичный приём заявок 24/7, снимает нагрузку с администратора и передаёт менеджеру уже структурированные контакты с выбранной услугой.',
      features: [
        'Главное меню с быстрым доступом к записи, прайсу и контактам',
        'Пошаговый сценарий (FSM): выбор услуги → имя → телефон → подтверждение',
        'Валидация номера телефона с вежливым повторным запросом при ошибке',
        'Финальная карточка заявки с присвоением номера'
      ],
      stack: ['Python 3.11+', 'aiogram 3 (FSM)', 'SQLite / PostgreSQL', 'Уведомления в Telegram-чат'],
      architecture:
        'В боевом проекте состояния пользователей хранятся в FSM (Memory / Redis), валидированные заявки записываются в БД или Google Таблицу и мгновенно дублируются менеджеру.'
    },

    createInitialState: function () {
      return {
        step: 'menu', // 'menu' | 'await_name' | 'await_phone' | 'confirm'
        service: null,
        name: null,
        phone: null
      };
    },

    async onStart(ctx) {
      ctx.setState(this.createInitialState());
      ctx.clearReplyKeyboard();
      ctx.setInputPlaceholder('Выберите действие кнопкой выше или введите /start');
      await this.sendMainMenu(ctx, true);
    },

    async sendMainMenu(ctx, isGreeting) {
      const text = isGreeting
        ? '👋 Здравствуйте! Я помогу записаться на обслуживание, посмотреть цены и контакты.\n\nВыберите нужный раздел:'
        : '🏠 <b>Главное меню</b>\nВыберите действие:';

      await ctx.reply({
        text: text,
        inlineKeyboard: [
          [{ text: '📝 Записаться', callbackData: 'lead:book' }],
          [
            { text: '💼 Услуги и цены', callbackData: 'lead:services' },
            { text: '📍 Контакты', callbackData: 'lead:contacts' }
          ]
        ]
      });
    },

    async onCallback(ctx, data, messageId) {
      const state = ctx.getState();

      if (data === 'lead:menu') {
        state.step = 'menu';
        ctx.clearReplyKeyboard();
        await this.sendMainMenu(ctx, false);
        return;
      }

      if (data === 'lead:services') {
        await ctx.reply({
          text:
            '💼 <b>Услуги и ориентировочные цены:</b>\n\n' +
            '• <b>Диагностика</b> — 1 500 ₽ (30–40 мин)\n' +
            '• <b>ТО / Ремонт</b> — от 4 500 ₽\n' +
            '• <b>Консультация</b> — Бесплатно\n\n' +
            'Хотите выбрать удобное время?',
          inlineKeyboard: [
            [{ text: '📝 Записаться', callbackData: 'lead:book' }],
            [{ text: '← В меню', callbackData: 'lead:menu' }]
          ]
        });
        return;
      }

      if (data === 'lead:contacts') {
        await ctx.reply({
          text:
            '📍 <b>Контакты сервиса</b>\n\n' +
            'Адрес: ул. Профсоюзная, д. 42, бокс 3\n' +
            'График: ежедневно, 09:00 – 21:00\n' +
            'Телефон: <code>+7 (495) 000-12-34</code>',
          inlineKeyboard: [
            [{ text: '📝 Записаться', callbackData: 'lead:book' }],
            [{ text: '← В меню', callbackData: 'lead:menu' }]
          ]
        });
        return;
      }

      if (data === 'lead:book') {
        state.step = 'choose_service';
        ctx.clearReplyKeyboard();
        await ctx.reply({
          text: '🛠 <b>Шаг 1/3.</b> Выберите интересующую услугу:',
          inlineKeyboard: [
            [{ text: '🔍 Диагностика', callbackData: 'lead:srv:Диагностика' }],
            [{ text: '🔧 ТО / Ремонт', callbackData: 'lead:srv:ТО / Ремонт' }],
            [{ text: '💬 Консультация', callbackData: 'lead:srv:Консультация' }],
            [{ text: '← Отмена', callbackData: 'lead:cancel' }]
          ]
        });
        return;
      }

      if (data.startsWith('lead:srv:')) {
        state.service = data.replace('lead:srv:', '');
        state.step = 'await_name';
        ctx.clearReplyKeyboard();
        ctx.setInputPlaceholder('Введите ваше имя...');
        await ctx.reply({
          text:
            'Выбрана услуга: <b>' + ctx.escape(state.service) + '</b>\n\n' +
            '👤 <b>Шаг 2/3.</b> Как к вам обращаться? Напишите ваше имя:',
          inlineKeyboard: [[{ text: '← Отменить запись', callbackData: 'lead:cancel' }]]
        });
        return;
      }

      if (data === 'lead:confirm') {
        if (state.step !== 'confirm') return;
        const leadNumber = randomOrderId(4100, 4999);
        state.step = 'menu';
        ctx.clearReplyKeyboard();
        ctx.setInputPlaceholder('Написать сообщение...');

        // Фиксируем подтверждённую карточку на месте старой
        ctx.edit(messageId, {
          text:
            '📋 <b>Заявка #' + leadNumber + ' (Подтверждена)</b>\n\n' +
            '• Услуга: <b>' + ctx.escape(state.service) + '</b>\n' +
            '• Имя: <b>' + ctx.escape(state.name) + '</b>\n' +
            '• Телефон: <code>' + ctx.escape(state.phone) + '</code>',
          inlineKeyboard: []
        });

        await ctx.reply({
          text:
            '✅ <b>Заявка №' + leadNumber + ' отправлена менеджеру!</b>\n' +
            'Мы свяжемся с вами в ближайшее время для уточнения деталей.',
          inlineKeyboard: [[{ text: '🏠 Вернуться в меню', callbackData: 'lead:menu' }]]
        });
        return;
      }

      if (data === 'lead:cancel') {
        ctx.setState(this.createInitialState());
        ctx.clearReplyKeyboard();
        ctx.setInputPlaceholder('Написать сообщение...');
        await ctx.reply({
          text: '❌ Запись отменена. Вы всегда можете начать заново.',
          inlineKeyboard: [[{ text: '🏠 Вернуться в меню', callbackData: 'lead:menu' }]]
        });
      }
    },

    async onText(ctx, text) {
      const state = ctx.getState();

      if (state.step === 'await_name') {
        const cleanName = text.trim();
        if (cleanName.length < 2 || /^\d+$/.test(cleanName)) {
          await ctx.reply({
            text: 'Пожалуйста, введите корректное имя (минимум 2 буквы).'
          });
          return;
        }

        state.name = cleanName;
        state.step = 'await_phone';
        ctx.setInputPlaceholder('Например: +7 999 123-45-67');
        ctx.setReplyKeyboard([['+7 (999) 123-45-67']]);

        await ctx.reply({
          text:
            'Приятно познакомиться, <b>' + ctx.escape(state.name) + '</b>!\n\n' +
            '📞 <b>Шаг 3/3.</b> Укажите контактный телефон.\n' +
            '<i>Можете ввести свой номер, тест-строку для проверки валидации или нажать кнопку внизу.</i>',
          inlineKeyboard: [[{ text: '← Отменить запись', callbackData: 'lead:cancel' }]]
        });
        return;
      }

      if (state.step === 'await_phone') {
        const digits = text.replace(/\D/g, '');
        const hasLetters = /[a-zA-Zа-яА-ЯёЁ]/.test(text);

        if (hasLetters || digits.length < 10 || digits.length > 15) {
          await ctx.reply({
            text:
              '⚠️ Похоже, номер телефона указан некорректно.\n' +
              'Введите от 10 до 15 цифр без букв, например: <code>+7 999 123-45-67</code>.'
          });
          return;
        }

        state.phone = text.trim();
        state.step = 'confirm';
        ctx.clearReplyKeyboard();
        ctx.setInputPlaceholder('Подтвердите заявку кнопкой выше');

        await ctx.reply({
          text:
            '📋 <b>Проверьте данные заявки:</b>\n\n' +
            '• Услуга: <b>' + ctx.escape(state.service) + '</b>\n' +
            '• Имя: <b>' + ctx.escape(state.name) + '</b>\n' +
            '• Телефон: <code>' + ctx.escape(state.phone) + '</code>\n\n' +
            'Всё верно?',
          inlineKeyboard: [
            [
              { text: '✅ Подтвердить', callbackData: 'lead:confirm' },
              { text: '❌ Отменить', callbackData: 'lead:cancel' }
            ]
          ]
        });
        return;
      }

      await ctx.reply({
        text: 'Используйте кнопки меню выше или отправьте <code>/start</code>, чтобы начать сначала.'
      });
    }
  };

  // =========================================================================
  // КЕЙС 02 (Средний) — ShopCartBot
  // =========================================================================
  const SHOP_CATALOG = {
    catA: {
      title: 'Категория А · Аксессуары',
      items: [
        {
          id: 'a1',
          name: 'Док-станция MagDock 3-в-1',
          price: 3490,
          desc: 'Быстрая беспроводная зарядка 15W для смартфона, часов и наушников.'
        },
        {
          id: 'a2',
          name: 'Кабель Type-C Pro (2 м)',
          price: 890,
          desc: 'Нейлоновая оплётка, поддержка Power Delivery до 100W.'
        },
        {
          id: 'a3',
          name: 'Чехол Matte Armor',
          price: 1290,
          desc: 'Матовое покрытие soft-touch с усиленной защитой камеры.'
        }
      ]
    },
    catB: {
      title: 'Категория Б · Девайсы',
      items: [
        {
          id: 'b1',
          name: 'Лампа монитора DeskLight Bar',
          price: 2990,
          desc: 'Асимметричный свет без бликов на экране, регулировка температуры.'
        },
        {
          id: 'b2',
          name: 'Механический нумпад KeyMini',
          price: 4200,
          desc: 'Тихие линейные свитчи, подключение по USB-C и Bluetooth.'
        },
        {
          id: 'b3',
          name: 'Мини-увлажнитель AirPure',
          price: 1950,
          desc: 'Бесшумный ультразвуковой формат для рабочего стола.'
        }
      ]
    }
  };

  const shopCartScenario = {
    id: 'shop',
    aliases: ['02', '2', 'cart'],
    tabCode: '02 · МАГАЗИН',
    tabTitle: 'Каталог и корзина',
    tabSubtitle: 'Витрина в «одном окне» + оплата',

    bot: {
      name: 'ShopCartBot',
      avatar: 'SC',
      avatarGradient: 'linear-gradient(135deg, #3b937a, #236150)',
      introTitle: 'Что умеет этот бот?',
      introText:
        'Показывает каталог товаров с пагинацией и счётчиком количества внутри одного сообщения, считает корзину и оформляет заказ.'
    },

    tech: {
      badge: '02 · Средний уровень',
      title: 'Каталог и корзина в «одном окне» (ShopCartBot)',
      goal: 'Позволяет клиенту выбрать товары, изменить количество и оформить заказ прямо в Telegram без перехода на внешний сайт и без захламления чата десятками сообщений.',
      features: [
        'Редактирование текущего сообщения (edit_message_text) при листании товаров',
        'Счётчик количества (+1 / -1) с мгновенным пересчётом цены',
        'Корзина с суммой, очисткой и выбором способа оплаты',
        'Итоговая карточка заказа со статусом'
      ],
      stack: ['Python + aiogram 3', 'CallbackData фабрики', 'PostgreSQL + Redis', 'ЮKassa / СБП API'],
      architecture:
        'В продакшене товары подгружаются из БД или админ-таблицы, корзина хранится в PostgreSQL/Redis, а кнопка «Карта / СБП» генерирует платёжную ссылку с проверкой webhook.'
    },

    createInitialState: function () {
      return {
        currentCat: 'catA',
        itemIndex: 0,
        qty: 1,
        cart: {}, // { itemId: { item, qty } }
        lastNotice: ''
      };
    },

    getCartSummary(state) {
      const entries = Object.values(state.cart);
      let count = 0;
      let total = 0;
      entries.forEach(function (entry) {
        count += entry.qty;
        total += entry.qty * entry.item.price;
      });
      return { entries: entries, count: count, total: total };
    },

    buildCategoriesView(state) {
      const summary = this.getCartSummary(state);
      const cartLabel = summary.count > 0
        ? '🛒 Корзина (' + summary.count + ' · ' + formatPrice(summary.total) + ')'
        : '🛒 Корзина (пусто)';

      return {
        text:
          '🛍 <b>Витрина магазина</b>\n\n' +
          'Выберите категорию товаров. Листание и счётчики работают в одном окне без спама сообщениями.',
        inlineKeyboard: [
          [{ text: '📦 Категория А · Аксессуары', callbackData: 'shop:cat:catA' }],
          [{ text: '🎧 Категория Б · Девайсы', callbackData: 'shop:cat:catB' }],
          [{ text: cartLabel, callbackData: 'shop:cart' }]
        ]
      };
    },

    buildProductView(state) {
      const cat = SHOP_CATALOG[state.currentCat];
      const item = cat.items[state.itemIndex];
      const totalItems = cat.items.length;
      const summary = this.getCartSummary(state);
      const inCartQty = state.cart[item.id] ? state.cart[item.id].qty : 0;

      const noticeLine = state.lastNotice
        ? '<i>' + state.lastNotice + '</i>\n\n'
        : '';

      const inCartLine = inCartQty > 0
        ? '\nВ корзине сейчас: <b>' + inCartQty + ' шт.</b>'
        : '';

      const text =
        noticeLine +
        '<b>' + ctxEscape(cat.title) + '</b>\n\n' +
        '📦 <b>' + ctxEscape(item.name) + '</b>\n' +
        ctxEscape(item.desc) + '\n\n' +
        'Цена за 1 шт.: <b>' + formatPrice(item.price) + '</b>' +
        inCartLine;

      const cartBtnText = summary.count > 0
        ? '🛒 Корзина (' + summary.count + ')'
        : '🛒 Корзина';

      return {
        text: text,
        inlineKeyboard: [
          [
            { text: '← Назад', callbackData: 'shop:prev' },
            { text: (state.itemIndex + 1) + ' / ' + totalItems, callbackData: 'noop' },
            { text: 'Вперёд →', callbackData: 'shop:next' }
          ],
          [
            { text: '−1', callbackData: 'shop:qty:-1' },
            { text: state.qty + ' шт. (' + formatPrice(state.qty * item.price) + ')', callbackData: 'noop' },
            { text: '+1', callbackData: 'shop:qty:1' }
          ],
          [{ text: '➕ Добавить в корзину', callbackData: 'shop:add' }],
          [
            { text: '← Категории', callbackData: 'shop:home' },
            { text: cartBtnText, callbackData: 'shop:cart' }
          ]
        ]
      };
    },

    buildCartView(state) {
      const summary = this.getCartSummary(state);

      if (summary.entries.length === 0) {
        return {
          text: '🛒 <b>Корзина пуста</b>\n\nДобавьте товары из каталога, чтобы оформить заказ.',
          inlineKeyboard: [[{ text: '← К категориям', callbackData: 'shop:home' }]]
        };
      }

      const lines = summary.entries.map(function (entry, idx) {
        return (
          (idx + 1) + '. <b>' + ctxEscape(entry.item.name) + '</b> — ' +
          entry.qty + ' шт. × ' + formatPrice(entry.item.price) + ' = <b>' +
          formatPrice(entry.qty * entry.item.price) + '</b>'
        );
      });

      return {
        text:
          '🛒 <b>Ваша корзина</b>\n\n' +
          lines.join('\n') + '\n\n' +
          'Итого: <b>' + formatPrice(summary.total) + '</b>',
        inlineKeyboard: [
          [{ text: '✅ Оформить заказ', callbackData: 'shop:checkout' }],
          [
            { text: '🗑 Очистить', callbackData: 'shop:clear' },
            { text: '← К категориям', callbackData: 'shop:home' }
          ]
        ]
      };
    },

    async onStart(ctx) {
      const state = this.createInitialState();
      ctx.setState(state);
      ctx.clearReplyKeyboard();
      ctx.setInputPlaceholder('Используйте кнопки каталога или введите /start');
      await ctx.reply(this.buildCategoriesView(state));
    },

    async onCallback(ctx, data, messageId) {
      if (data === 'noop') return;
      const state = ctx.getState();
      state.lastNotice = '';

      if (data === 'shop:home') {
        ctx.edit(messageId, this.buildCategoriesView(state));
        return;
      }

      if (data.startsWith('shop:cat:')) {
        state.currentCat = data.replace('shop:cat:', '');
        state.itemIndex = 0;
        state.qty = 1;
        ctx.edit(messageId, this.buildProductView(state));
        return;
      }

      if (data === 'shop:prev' || data === 'shop:next') {
        const items = SHOP_CATALOG[state.currentCat].items;
        const delta = data === 'shop:next' ? 1 : -1;
        state.itemIndex = (state.itemIndex + delta + items.length) % items.length;
        state.qty = 1;
        ctx.edit(messageId, this.buildProductView(state));
        return;
      }

      if (data === 'shop:qty:-1' || data === 'shop:qty:1') {
        const delta = data === 'shop:qty:1' ? 1 : -1;
        state.qty = Math.max(1, Math.min(20, state.qty + delta));
        ctx.edit(messageId, this.buildProductView(state));
        return;
      }

      if (data === 'shop:add') {
        const item = SHOP_CATALOG[state.currentCat].items[state.itemIndex];
        if (!state.cart[item.id]) {
          state.cart[item.id] = { item: item, qty: 0 };
        }
        state.cart[item.id].qty += state.qty;
        state.lastNotice = '✅ Добавлено: ' + item.name + ' (' + state.qty + ' шт.)';
        state.qty = 1;
        ctx.edit(messageId, this.buildProductView(state));
        return;
      }

      if (data === 'shop:cart') {
        ctx.edit(messageId, this.buildCartView(state));
        return;
      }

      if (data === 'shop:clear') {
        state.cart = {};
        ctx.edit(messageId, this.buildCartView(state));
        return;
      }

      if (data === 'shop:checkout') {
        const summary = this.getCartSummary(state);
        if (summary.count === 0) {
          ctx.edit(messageId, this.buildCartView(state));
          return;
        }
        ctx.edit(messageId, {
          text:
            '💳 <b>Оформление заказа</b>\n\n' +
            'Товаров в заказе: <b>' + summary.count + ' шт.</b>\n' +
            'Сумма к оплате: <b>' + formatPrice(summary.total) + '</b>\n\n' +
            'Выберите способ оплаты:',
          inlineKeyboard: [
            [{ text: '💳 Карта / СБП', callbackData: 'shop:pay:sbp' }],
            [{ text: '📦 При получении', callbackData: 'shop:pay:cash' }],
            [{ text: '← Назад в корзину', callbackData: 'shop:cart' }]
          ]
        });
        return;
      }

      if (data.startsWith('shop:pay:')) {
        const summary = this.getCartSummary(state);
        if (summary.count === 0) {
          ctx.edit(messageId, this.buildCategoriesView(state));
          return;
        }

        const method = data.replace('shop:pay:', '');
        const orderId = randomOrderId(7100, 7999);
        const statusText = method === 'sbp'
          ? '⏳ Ожидает оплаты (СБП / Карта)'
          : '✅ Подтверждён (оплата при получении)';

        const itemsSummary = summary.entries
          .map(function (e) {
            return '• ' + ctxEscape(e.item.name) + ' × ' + e.qty + ' шт.';
          })
          .join('\n');

        state.cart = {};

        ctx.edit(messageId, {
          text:
            '🧾 <b>Заказ №' + orderId + ' оформлен!</b>\n\n' +
            'Статус: <b>' + statusText + '</b>\n' +
            'Сумма: <b>' + formatPrice(summary.total) + '</b>\n\n' +
            '<b>Состав заказа:</b>\n' + itemsSummary,
          inlineKeyboard: [[{ text: '🛍 Вернуться в витрину', callbackData: 'shop:home' }]]
        });
      }
    },

    async onText(ctx) {
      await ctx.reply({
        text: 'В этом демо навигация работает по inline-кнопкам в окне витрины. Нажмите кнопку в карточке выше или введите <code>/start</code>.'
      });
    }
  };

  // =========================================================================
  // КЕЙС 03 (Продвинутый) — OpsAdminBot
  // =========================================================================
  const DEMO_ORDERS = {
    '#1042': {
      status: '🔧 В работе у инженера',
      detail: 'Диагностика завершена, согласована замена узла. Готовность: сегодня к 18:00.'
    },
    '#1048': {
      status: '✅ Готова к выдаче',
      detail: 'Заказ полностью собран и ожидает на пункте выдачи.'
    },
    '#1051': {
      status: '⏳ На модерации',
      detail: 'Ожидает подтверждения администратором.'
    }
  };

  const opsAdminScenario = {
    id: 'ops',
    aliases: ['03', '3', 'admin', 'b2b'],
    tabCode: '03 · АДМИН / B2B',
    tabTitle: 'Клиент + Админ-режим',
    tabSubtitle: 'Роли, модерация и рассылка',

    bot: {
      name: 'OpsAdminBot',
      avatar: 'OA',
      avatarGradient: 'linear-gradient(135deg, #6b63b8, #443d8a)',
      introTitle: 'Что умеет этот бот?',
      introText:
        'Совмещает клиентский сервис (проверка статуса заказа, поддержка) и админ-панель (сводка, модерация заявок, предпросмотр рассылок).'
    },

    roles: [
      { id: 'client', label: '👤 Режим: Клиент' },
      { id: 'admin', label: '🛡 Режим: Админ' }
    ],

    tech: {
      badge: '03 · Продвинутый уровень',
      title: 'Клиент + Админ-режим и рассылка (OpsAdminBot)',
      goal: 'Объединяет в одном боте сервис для клиентов и оперативную админку для команды: сотрудники видят метрики, модерируют заявки в один клик и запускают рассылки без отдельного сайта.',
      features: [
        'Переключение роли прямо в интерфейсе (Клиент / Админ)',
        'Клиент: проверка статуса заявки по номеру (#1042, #1048) и тикет в поддержку',
        'Админ: живая сводка, модерация заявок (Одобрить / Отклонить) со сменой статуса',
        'Админ: конструктор тестовой рассылки с предпросмотром и постановкой в очередь'
      ],
      stack: ['Python + aiogram 3', 'Role Middleware / RBAC', 'PostgreSQL', 'APScheduler / Celery / Redis'],
      architecture:
        'Права доступа проверяются через middleware по Telegram user_id. Рассылки отправляются фоновым воркером с соблюдением лимитов Telegram API (до ~25–30 сообщений/сек).'
    },

    createInitialState: function () {
      return {
        role: 'client', // 'client' | 'admin'
        step: 'menu',   // 'menu' | 'client_status' | 'client_support' | 'admin_broadcast'
        broadcastDraft: '',
        stats: {
          todayLeads: 14,
          openTickets: 3,
          activeUsers: 1240
        },
        moderationIndex: 0,
        moderationQueue: [
          {
            id: '#1051',
            client: 'Иван П.',
            topic: 'Корпоративное обслуживание (5 ед.)',
            budget: '45 000 ₽',
            status: 'pending' // 'pending' | 'approved' | 'rejected'
          },
          {
            id: '#1052',
            client: 'Мария К.',
            topic: 'Срочный выезд специалиста',
            budget: '12 500 ₽',
            status: 'pending'
          }
        ]
      };
    },

    async onStart(ctx) {
      const prevState = ctx.getState();
      const keptRole = prevState && prevState.role ? prevState.role : 'client';
      const state = this.createInitialState();
      state.role = keptRole;
      ctx.setState(state);
      ctx.clearReplyKeyboard();
      await this.sendRoleHome(ctx, true);
    },

    async onRoleChange(ctx, roleId) {
      const state = ctx.getState();
      state.role = roleId;
      state.step = 'menu';
      ctx.clearReplyKeyboard();
      await this.sendRoleHome(ctx, false);
    },

    async sendRoleHome(ctx, isStart) {
      const state = ctx.getState();

      if (state.role === 'client') {
        ctx.setInputPlaceholder('Выберите действие или введите код заявки...');
        await ctx.reply({
          text:
            (isStart ? '👋 <b>OpsAdminBot запущен.</b>\n' : '🔄 <b>Переключён режим: Клиент</b>\n') +
            'Вы можете проверить статус своего заказа или создать обращение в поддержку:',
          inlineKeyboard: [
            [{ text: '🔍 Проверить статус заявки', callbackData: 'ops:c:status' }],
            [{ text: '💬 Обращение в поддержку', callbackData: 'ops:c:support' }]
          ]
        });
        return;
      }

      const pendingCount = state.moderationQueue.filter(function (q) {
        return q.status === 'pending';
      }).length;

      ctx.setInputPlaceholder('Выберите раздел админ-панели...');
      await ctx.reply({
        text:
          (isStart ? '🛡 <b>OpsAdminBot · Панель администратора</b>\n' : '🔄 <b>Переключён режим: Админ</b>\n') +
          'Доступны сводка показателей, модерация входящих заявок и тестовая рассылка:',
        inlineKeyboard: [
          [{ text: '📊 Сводка за сегодня', callbackData: 'ops:a:stats' }],
          [{ text: '📥 Модерация заявок (' + pendingCount + ')', callbackData: 'ops:a:mod' }],
          [{ text: '📣 Тестовая рассылка', callbackData: 'ops:a:broadcast' }]
        ]
      });
    },

    buildStatsView(state) {
      const pendingCount = state.moderationQueue.filter(function (q) {
        return q.status === 'pending';
      }).length;

      return {
        text:
          '📊 <b>Оперативная сводка за сегодня</b>\n\n' +
          '• Заявок за сегодня: <b>' + state.stats.todayLeads + '</b>\n' +
          '• Ожидают модерации: <b>' + pendingCount + '</b>\n' +
          '• Открытых обращений: <b>' + state.stats.openTickets + '</b>\n' +
          '• Активных пользователей: <b>' + state.stats.activeUsers + '</b>',
        inlineKeyboard: [
          [{ text: '🔄 Обновить', callbackData: 'ops:a:stats:refresh' }],
          [{ text: '← В админ-меню', callbackData: 'ops:a:home' }]
        ]
      };
    },

    buildModerationView(state) {
      const item = state.moderationQueue[state.moderationIndex];
      const total = state.moderationQueue.length;

      let statusLabel = '⏳ Ожидает решения';
      if (item.status === 'approved') statusLabel = '✅ Одобрена';
      if (item.status === 'rejected') statusLabel = '❌ Отклонена';

      const rows = [];
      if (item.status === 'pending') {
        rows.push([
          { text: '✅ Одобрить', callbackData: 'ops:a:mod:approve' },
          { text: '❌ Отклонить', callbackData: 'ops:a:mod:reject' }
        ]);
      }

      if (total > 1) {
        rows.push([
          { text: '← Пред.', callbackData: 'ops:a:mod:prev' },
          { text: (state.moderationIndex + 1) + ' / ' + total, callbackData: 'noop' },
          { text: 'След. →', callbackData: 'ops:a:mod:next' }
        ]);
      }

      rows.push([{ text: '← В админ-меню', callbackData: 'ops:a:home' }]);

      return {
        text:
          '📥 <b>Модерация входящей заявки ' + ctxEscape(item.id) + '</b>\n\n' +
          '• Клиент: <b>' + ctxEscape(item.client) + '</b>\n' +
          '• Запрос: ' + ctxEscape(item.topic) + '\n' +
          '• Оценка бюджета: <b>' + ctxEscape(item.budget) + '</b>\n' +
          '• Статус: <b>' + statusLabel + '</b>',
        inlineKeyboard: rows
      };
    },

    async onCallback(ctx, data, messageId) {
      if (data === 'noop') return;
      const state = ctx.getState();

      // --- Клиентские колбэки ---
      if (data === 'ops:c:home') {
        state.step = 'menu';
        ctx.clearReplyKeyboard();
        await this.sendRoleHome(ctx, false);
        return;
      }

      if (data === 'ops:c:status') {
        state.step = 'client_status';
        ctx.setInputPlaceholder('Введите код заявки (например, #1042)...');
        ctx.setReplyKeyboard([['#1042', '#1048', '#1051']]);
        await ctx.reply({
          text:
            '🔍 <b>Проверка статуса</b>\n\n' +
            'Введите номер заявки или выберите пример на кнопках внизу (<code>#1042</code>, <code>#1048</code> или любой другой код):',
          inlineKeyboard: [[{ text: '← В меню клиента', callbackData: 'ops:c:home' }]]
        });
        return;
      }

      if (data === 'ops:c:support') {
        state.step = 'client_support';
        ctx.setInputPlaceholder('Опишите ваш вопрос...');
        ctx.setReplyKeyboard([['Не приходит чек на почту', 'Нужно перенести время визита']]);
        await ctx.reply({
          text:
            '💬 <b>Обращение в поддержку</b>\n\n' +
            'Опишите вашу ситуацию одним сообщением — мы создадим тикет и сразу увидим его в админке:',
          inlineKeyboard: [[{ text: '← В меню клиента', callbackData: 'ops:c:home' }]]
        });
        return;
      }

      // --- Админские колбэки ---
      if (data === 'ops:a:home') {
        state.step = 'menu';
        ctx.clearReplyKeyboard();
        await this.sendRoleHome(ctx, false);
        return;
      }

      if (data === 'ops:a:stats') {
        await ctx.reply(this.buildStatsView(state));
        return;
      }

      if (data === 'ops:a:stats:refresh') {
        ctx.edit(messageId, this.buildStatsView(state));
        return;
      }

      if (data === 'ops:a:mod') {
        await ctx.reply(this.buildModerationView(state));
        return;
      }

      if (data === 'ops:a:mod:prev' || data === 'ops:a:mod:next') {
        const len = state.moderationQueue.length;
        const delta = data === 'ops:a:mod:next' ? 1 : -1;
        state.moderationIndex = (state.moderationIndex + delta + len) % len;
        ctx.edit(messageId, this.buildModerationView(state));
        return;
      }

      if (data === 'ops:a:mod:approve' || data === 'ops:a:mod:reject') {
        const current = state.moderationQueue[state.moderationIndex];
        current.status = data === 'ops:a:mod:approve' ? 'approved' : 'rejected';
        if (current.status === 'approved') {
          state.stats.todayLeads += 1;
        }
        ctx.edit(messageId, this.buildModerationView(state));
        return;
      }

      if (data === 'ops:a:broadcast') {
        state.step = 'admin_broadcast';
        ctx.setInputPlaceholder('Введите текст рассылки...');
        ctx.setReplyKeyboard([['🔥 На этой неделе действует скидка 15% на плановое ТО!']]);
        await ctx.reply({
          text:
            '📣 <b>Конструктор тестовой рассылки</b>\n\n' +
            'Введите текст сообщения (или выберите шаблон внизу), чтобы увидеть предпросмотр перед отправкой:',
          inlineKeyboard: [[{ text: '← В админ-меню', callbackData: 'ops:a:home' }]]
        });
        return;
      }

      if (data === 'ops:a:broadcast:send') {
        state.step = 'menu';
        ctx.clearReplyKeyboard();
        ctx.edit(messageId, {
          text:
            '📣 <b>Предпросмотр рассылки</b>\n\n' +
            '<blockquote>' + ctx.escape(state.broadcastDraft) + '</blockquote>\n\n' +
            '✅ <b>Поставлено в очередь на тест</b> (получателей в тест-группе: 3).',
          inlineKeyboard: [[{ text: '← В админ-меню', callbackData: 'ops:a:home' }]]
        });
      }
    },

    async onText(ctx, text) {
      const state = ctx.getState();

      if (state.step === 'client_status') {
        const normalized = text.trim().startsWith('#') ? text.trim() : '#' + text.trim();
        const found = DEMO_ORDERS[normalized];

        if (found) {
          await ctx.reply({
            text:
              '📄 <b>Заявка ' + ctx.escape(normalized) + '</b>\n' +
              'Статус: <b>' + found.status + '</b>\n\n' +
              found.detail,
            inlineKeyboard: [[{ text: '← В меню клиента', callbackData: 'ops:c:home' }]]
          });
        } else {
          await ctx.reply({
            text:
              '📄 <b>Заявка ' + ctx.escape(normalized) + '</b> (демо-ответ)\n' +
              'Статус: <b>🟡 Принята в обработку</b>\n\n' +
              'Ориентировочный срок обновления статуса: в течение 2 часов.',
            inlineKeyboard: [[{ text: '← В меню клиента', callbackData: 'ops:c:home' }]]
          });
        }
        return;
      }

      if (state.step === 'client_support') {
        state.step = 'menu';
        state.stats.openTickets += 1;
        ctx.clearReplyKeyboard();
        const ticketId = 'T-' + randomOrderId(200, 999);

        await ctx.reply({
          text:
            '✅ <b>Обращение #' + ticketId + ' зарегистрировано</b>\n\n' +
            'Ваш текст: «' + ctx.escape(text.trim()) + '»\n' +
            'Оператор ответит прямо в этот чат. (Обратите внимание: счётчик открытых обращений в админ-сводке обновился.)',
          inlineKeyboard: [[{ text: '← В меню клиента', callbackData: 'ops:c:home' }]]
        });
        return;
      }

      if (state.step === 'admin_broadcast') {
        state.broadcastDraft = text.trim();
        state.step = 'menu';
        ctx.clearReplyKeyboard();

        await ctx.reply({
          text:
            '📣 <b>Предпросмотр рассылки</b>\n' +
            'Так сообщение увидят пользователи (' + state.stats.activeUsers + ' чел.):\n\n' +
            '<i>«' + ctx.escape(state.broadcastDraft) + '»</i>',
          inlineKeyboard: [
            [{ text: '🚀 Отправить тест', callbackData: 'ops:a:broadcast:send' }],
            [
              { text: '✏️ Изменить текст', callbackData: 'ops:a:broadcast' },
              { text: '← В админ-меню', callbackData: 'ops:a:home' }
            ]
          ]
        });
        return;
      }

      await ctx.reply({
        text: 'Выберите нужный пункт через кнопки меню выше или переключите роль в верхней панели.'
      });
    }
  };

  function ctxEscape(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  global.BOT_SCENARIOS = [
    serviceLeadScenario,
    shopCartScenario,
    opsAdminScenario
  ];
})(window);