(function () {
  'use strict';

  const sphereEl = document.getElementById('ambient-sphere');
  const cards = Array.from(document.querySelectorAll('.pillar-card'));
  const goalButtons = Array.from(document.querySelectorAll('.goal-btn'));
  const matcherResult = document.getElementById('matcher-result');
  const recBadge = document.getElementById('rec-badge');
  const recTitle = document.getElementById('rec-title');
  const recDesc = document.getElementById('rec-desc');
  const recDemoLink = document.getElementById('rec-demo-link');
  const briefTextEl = document.getElementById('brief-text');
  const copyBriefBtn = document.getElementById('copy-brief-btn');

  let activeHoverCard = null;
  let lastCoords = { x: '50%', y: '50%' };
  let copyTimer = null;

  // =========================================================================
  // 1. Механика расширяющейся сферы
  // =========================================================================
  const canHover = window.matchMedia('(hover: hover)').matches;

  function getCardPoint(card, pointerEvent) {
    if (pointerEvent && typeof pointerEvent.clientX === 'number') {
      return {
        x: Math.round(pointerEvent.clientX) + 'px',
        y: Math.round(pointerEvent.clientY) + 'px'
      };
    }
    const rect = card.getBoundingClientRect();
    return {
      x: Math.round(rect.left + rect.width / 2) + 'px',
      y: Math.round(rect.top + rect.height / 2) + 'px'
    };
  }

  function expandSphereFromCard(card, pointerEvent) {
    if (!sphereEl) return;
    const theme = card.dataset.themeTarget;
    if (!theme) return;

    const point = getCardPoint(card, pointerEvent);
    lastCoords = point;

    sphereEl.style.setProperty('--x', point.x);
    sphereEl.style.setProperty('--y', point.y);
    sphereEl.dataset.sphere = theme;

    // Небольшой кадр на применение координат перед раскрытием, если сфера была закрыта
    if (!sphereEl.classList.contains('is-expanded')) {
      void sphereEl.offsetWidth;
    }

    sphereEl.classList.add('is-expanded');
    document.body.dataset.theme = theme;
  }

  function collapseSphere() {
    if (!sphereEl) return;
    sphereEl.style.setProperty('--x', lastCoords.x);
    sphereEl.style.setProperty('--y', lastCoords.y);
    sphereEl.classList.remove('is-expanded');
    delete document.body.dataset.theme;
  }

  cards.forEach(function (card) {
    if (canHover) {
      card.addEventListener('mouseenter', function (event) {
        activeHoverCard = card;
        expandSphereFromCard(card, event);
      });

      card.addEventListener('mouseleave', function () {
        if (activeHoverCard === card) {
          activeHoverCard = null;
        }
        // Стягиваем только если курсор ушёл со всех карточек
        requestAnimationFrame(function () {
          if (!activeHoverCard) {
            collapseSphere();
          }
        });
      });
    }

    card.addEventListener('focusin', function () {
      activeHoverCard = card;
      expandSphereFromCard(card, null);
    });

    card.addEventListener('focusout', function (event) {
      if (!card.contains(event.relatedTarget)) {
        if (activeHoverCard === card) {
          activeHoverCard = null;
        }
        requestAnimationFrame(function () {
          if (!activeHoverCard) {
            collapseSphere();
          }
        });
      }
    });
  });

  // =========================================================================
  // 2. Быстрый калькулятор / подбор формата под задачу
  // =========================================================================
  const GOAL_RECOMMENDATIONS = {
    ads: {
      pillars: ['sites', 'bots'],
      primaryTheme: 'sites',
      badge: 'Связка: Сайт + Бот-уведомления',
      title: 'Продающий лендинг + Telegram-бот для мгновенных заявок',
      desc: 'Лендинг прогревает трафик из рекламы и собирает контакты, а бот моментально пересылает каждую заявку вам в Telegram без потери лидов.',
      demoHref: './sites/index.html',
      demoLabel: 'Смотреть примеры сайтов →',
      brief:
        'Здравствуйте! Нужен продающий лендинг под рекламный трафик + отправка заявок с формы прямо в Telegram-бота.\n' +
        'Ниша: [укажите вашу нишу].\n' +
        'Есть ли уже тексты/дизайн: [да / нужна помощь со структурой].\n' +
        'Желаемый срок запуска: [укажите срок].'
    },
    tables: {
      pillars: ['parsers'],
      primaryTheme: 'parsers',
      badge: 'Решение: Парсер в CSV / Excel',
      title: 'Парсер каталога или цен конкурентов с выгрузкой в таблицу',
      desc: 'Скрипт сам обойдёт страницы источника, очистит дубли, приведёт цены к числам и соберёт готовый файл CSV/XLSX или обновит Google Таблицу.',
      demoHref: './parsers/index.html',
      demoLabel: 'Открыть стенд парсеров →',
      brief:
        'Здравствуйте! Нужно автоматизировать сбор данных с сайта и выгрузку в таблицу (CSV / Excel / Google Sheets).\n' +
        'Источник (URL): [вставьте ссылку].\n' +
        'Какие поля нужны: [название, цена, наличие, контакты и т.д.].\n' +
        'Периодичность: [разовый сбор / регулярный запуск].'
    },
    leads: {
      pillars: ['bots'],
      primaryTheme: 'bots',
      badge: 'Решение: Telegram-бот',
      title: 'Telegram-бот приёма заявок и структурирования обращений',
      desc: 'Бот по шагам уточнит услугу, имя и телефон клиента, проверит формат контакта и передаст вам готовую карточку заявки вместо хаоса в личке.',
      demoHref: './bots/index.html',
      demoLabel: 'Протестировать эмулятор бота →',
      brief:
        'Здравствуйте! Нужен Telegram-бот для автоматического приёма заявок и консультации клиентов.\n' +
        'Основные шаги сценария: [выбор услуги → имя → телефон / свой вариант].\n' +
        'Куда отправлять заявки: [в личку / группу менеджеров / таблицу].\n' +
        'Нужна ли админ-панель или рассылка: [да / нет].'
    }
  };

  function highlightRecommendedCards(pillarIds) {
    cards.forEach(function (card) {
      const isMatch = pillarIds.indexOf(card.dataset.pillar) !== -1;
      card.classList.toggle('is-recommended', isMatch);
      const badge = card.querySelector('.pillar-rec-badge');
      if (badge) {
        badge.hidden = !isMatch;
      }
    });
  }

  function selectGoal(goalKey) {
    const rec = GOAL_RECOMMENDATIONS[goalKey];
    if (!rec) return;

    goalButtons.forEach(function (btn) {
      const active = btn.dataset.goal === goalKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    highlightRecommendedCards(rec.pillars);

    recBadge.textContent = rec.badge;
    recTitle.textContent = rec.title;
    recDesc.textContent = rec.desc;
    recDemoLink.href = rec.demoHref;
    recDemoLink.textContent = rec.demoLabel;
    briefTextEl.textContent = rec.brief;
    matcherResult.hidden = false;

    // Сброс текста кнопки копирования при переключении цели
    copyBriefBtn.textContent = '📋 Скопировать текст ТЗ для Kwork';

    // На устройствах с hover можно мягко подсветить тему основной рекомендованной карточки
    if (canHover) {
      const primaryCard = cards.find(function (c) {
        return c.dataset.pillar === rec.primaryTheme;
      });
      if (primaryCard) {
        expandSphereFromCard(primaryCard, null);
      }
    }
  }

  goalButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectGoal(btn.dataset.goal);
    });
  });

  function copyBriefText() {
    const text = briefTextEl.textContent || '';
    if (!text) return;

    function markCopied() {
      copyBriefBtn.textContent = '✓ Скопировано!';
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(function () {
        copyBriefBtn.textContent = '📋 Скопировать текст ТЗ для Kwork';
      }, 2000);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markCopied).catch(function () {
        fallbackCopy(text, markCopied);
      });
    } else {
      fallbackCopy(text, markCopied);
    }
  }

  function fallbackCopy(text, onDone) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      onDone();
    } catch (e) {
      copyBriefBtn.textContent = 'Выделите и скопируйте текст вручную';
    }
    document.body.removeChild(area);
  }

  copyBriefBtn.addEventListener('click', copyBriefText);
})();