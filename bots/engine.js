(function (global) {
  'use strict';

  const scenarios = global.BOT_SCENARIOS || [];
  if (!scenarios.length) return;

  const dom = {
    switcher: document.getElementById('case-switcher'),
    avatar: document.getElementById('tg-avatar'),
    title: document.getElementById('tg-title'),
    subtitle: document.getElementById('tg-subtitle'),
    restartBtn: document.getElementById('tg-restart-btn'),
    roleBar: document.getElementById('tg-role-bar'),
    messages: document.getElementById('tg-messages'),
    replyKeyboard: document.getElementById('tg-reply-keyboard'),
    startBottomBtn: document.getElementById('tg-start-bottom-btn'),
    inputForm: document.getElementById('tg-input-form'),
    input: document.getElementById('tg-input'),

    techBadge: document.getElementById('tech-badge'),
    techTitle: document.getElementById('tech-title'),
    techGoal: document.getElementById('tech-goal'),
    techFeatures: document.getElementById('tech-features'),
    techStack: document.getElementById('tech-stack'),
    techArchitecture: document.getElementById('tech-architecture')
  };

  let activeScenario = scenarios[0];
  let sessionToken = 0;
  let typingTimer = null;
  let msgSeq = 0;
  let scenarioState = {};
  let messagesStore = new Map();
  let isStarted = false;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(date) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return h + ':' + m;
  }

  function formatRichText(htmlLike) {
    return String(htmlLike).replace(/\n/g, '<br>');
  }

  function scrollToBottom() {
    dom.messages.scrollTop = dom.messages.scrollHeight;
  }

  function clearPendingTyping() {
    if (typingTimer) {
      clearTimeout(typingTimer);
      typingTimer = null;
    }
    const existingTyping = dom.messages.querySelector('[data-typing-indicator="true"]');
    if (existingTyping) {
      existingTyping.remove();
    }
    dom.subtitle.textContent = 'bot';
    dom.subtitle.classList.remove('is-typing');
  }

  function findScenarioFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const queryKey = (params.get('case') || params.get('bot') || '').toLowerCase();
    const hashKey = window.location.hash.replace(/^#(?:case-)?/, '').toLowerCase();
    const target = queryKey || hashKey;

    if (!target) return scenarios[0];

    return (
      scenarios.find(function (sc) {
        return sc.id === target || (sc.aliases && sc.aliases.indexOf(target) !== -1);
      }) || scenarios[0]
    );
  }

  function updateUrl(scenarioId) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('case', scenarioId);
      url.hash = '';
      window.history.replaceState(null, '', url.toString());
    } catch (e) {
      // Игнорируем в средах без history API
    }
  }

  function renderCaseSwitcher() {
    dom.switcher.innerHTML = '';
    scenarios.forEach(function (sc) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'case-tab' + (sc.id === activeScenario.id ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', sc.id === activeScenario.id ? 'true' : 'false');
      btn.innerHTML =
        '<span class="case-tab-code">' + escapeHtml(sc.tabCode) + '</span>' +
        '<span class="case-tab-name">' + escapeHtml(sc.tabTitle) + '</span>' +
        '<span class="case-tab-desc">' + escapeHtml(sc.tabSubtitle) + '</span>';

      btn.addEventListener('click', function () {
        if (sc.id !== activeScenario.id) {
          selectScenario(sc, true);
        }
      });

      dom.switcher.appendChild(btn);
    });
  }

  function renderTechCard(sc) {
    dom.techBadge.textContent = sc.tech.badge;
    dom.techTitle.textContent = sc.tech.title;
    dom.techGoal.textContent = sc.tech.goal;
    dom.techArchitecture.textContent = sc.tech.architecture;

    dom.techFeatures.innerHTML = '';
    sc.tech.features.forEach(function (feat) {
      const li = document.createElement('li');
      li.textContent = feat;
      dom.techFeatures.appendChild(li);
    });

    dom.techStack.innerHTML = '';
    sc.tech.stack.forEach(function (tag) {
      const span = document.createElement('span');
      span.className = 'tech-tag';
      span.textContent = tag;
      dom.techStack.appendChild(span);
    });
  }

  function renderRoleBar(sc) {
    if (!sc.roles || !sc.roles.length) {
      dom.roleBar.hidden = true;
      dom.roleBar.innerHTML = '';
      return;
    }

    dom.roleBar.hidden = false;
    dom.roleBar.innerHTML = '';

    const currentRole = scenarioState.role || sc.roles[0].id;
    sc.roles.forEach(function (role) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tg-role-btn' + (role.id === currentRole ? ' is-active' : '');
      btn.textContent = role.label;

      btn.addEventListener('click', function () {
        if (scenarioState.role === role.id && isStarted) return;
        scenarioState.role = role.id;
        renderRoleBar(sc);

        if (!isStarted) {
          runStartCommand();
        } else if (typeof sc.onRoleChange === 'function') {
          sc.onRoleChange(createContext(sessionToken), role.id);
        }
      });

      dom.roleBar.appendChild(btn);
    });
  }

  function renderInlineKeyboard(container, rows, messageId) {
    container.innerHTML = '';
    if (!rows || !rows.length) {
      container.hidden = true;
      return;
    }

    container.hidden = false;
    rows.forEach(function (row) {
      const rowEl = document.createElement('div');
      rowEl.className = 'tg-inline-row';

      row.forEach(function (btnConfig) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tg-inline-btn';
        btn.textContent = btnConfig.text;

        if (btnConfig.callbackData === 'noop') {
          btn.disabled = true;
        } else {
          btn.addEventListener('click', function () {
            if (typeof activeScenario.onCallback === 'function') {
              activeScenario.onCallback(
                createContext(sessionToken),
                btnConfig.callbackData,
                messageId
              );
            }
          });
        }

        rowEl.appendChild(btn);
      });

      container.appendChild(rowEl);
    });
  }

  function appendMessageElement(sender, payload, isEdited) {
    const id = ++msgSeq;
    const row = document.createElement('div');
    row.className = 'tg-msg-row ' + (sender === 'user' ? 'is-user' : 'is-bot');
    row.dataset.msgId = String(id);

    const bubble = document.createElement('div');
    bubble.className = 'tg-bubble';

    const textEl = document.createElement('div');
    textEl.className = 'tg-bubble-text';
    textEl.innerHTML = sender === 'user'
      ? escapeHtml(payload.text).replace(/\n/g, '<br>')
      : formatRichText(payload.text);

    const meta = document.createElement('div');
    meta.className = 'tg-msg-meta';
    meta.innerHTML =
      (isEdited ? '<span class="tg-edited-tag">изм.</span>' : '') +
      '<span>' + formatTime(new Date()) + '</span>';

    bubble.appendChild(textEl);
    bubble.appendChild(meta);
    row.appendChild(bubble);

    let kbContainer = null;
    if (sender === 'bot') {
      kbContainer = document.createElement('div');
      kbContainer.className = 'tg-inline-kb';
      renderInlineKeyboard(kbContainer, payload.inlineKeyboard, id);
      row.appendChild(kbContainer);
    }

    dom.messages.appendChild(row);
    messagesStore.set(id, {
      row: row,
      textEl: textEl,
      meta: meta,
      kbContainer: kbContainer
    });

    scrollToBottom();
    return id;
  }

  function showIntroState(sc) {
    isStarted = false;
    clearPendingTyping();
    messagesStore.clear();
    dom.messages.innerHTML = '';
    dom.replyKeyboard.hidden = true;
    dom.replyKeyboard.innerHTML = '';

    dom.startBottomBtn.hidden = false;
    dom.inputForm.hidden = true;

    const card = document.createElement('div');
    card.className = 'tg-intro-card';
    card.innerHTML =
      '<h3>' + escapeHtml(sc.bot.introTitle) + '</h3>' +
      '<p>' + escapeHtml(sc.bot.introText) + '</p>';
    dom.messages.appendChild(card);
  }

  function setChatStartedUI() {
    isStarted = true;
    const intro = dom.messages.querySelector('.tg-intro-card');
    if (intro) intro.remove();

    dom.startBottomBtn.hidden = true;
    dom.inputForm.hidden = false;
  }

  function createContext(token) {
    return {
      escape: escapeHtml,

      getState: function () {
        return scenarioState;
      },

      setState: function (nextState) {
        scenarioState = nextState;
      },

      setInputPlaceholder: function (text) {
        if (token !== sessionToken) return;
        dom.input.placeholder = text || 'Написать сообщение...';
      },

      setReplyKeyboard: function (rows) {
        if (token !== sessionToken) return;
        dom.replyKeyboard.innerHTML = '';
        if (!rows || !rows.length) {
          dom.replyKeyboard.hidden = true;
          return;
        }

        dom.replyKeyboard.hidden = false;
        rows.forEach(function (row) {
          const rowEl = document.createElement('div');
          rowEl.className = 'tg-reply-row';

          row.forEach(function (label) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tg-reply-btn';
            btn.textContent = label;
            btn.addEventListener('click', function () {
              handleUserMessage(label);
            });
            rowEl.appendChild(btn);
          });

          dom.replyKeyboard.appendChild(rowEl);
        });
        scrollToBottom();
      },

      clearReplyKeyboard: function () {
        if (token !== sessionToken) return;
        dom.replyKeyboard.hidden = true;
        dom.replyKeyboard.innerHTML = '';
      },

      edit: function (messageId, payload) {
        if (token !== sessionToken) return;
        const entry = messagesStore.get(messageId);
        if (!entry) return;

        entry.textEl.innerHTML = formatRichText(payload.text);
        entry.meta.innerHTML =
          '<span class="tg-edited-tag">изм.</span>' +
          '<span>' + formatTime(new Date()) + '</span>';

        if (entry.kbContainer) {
          renderInlineKeyboard(entry.kbContainer, payload.inlineKeyboard, messageId);
        }
        scrollToBottom();
      },

      reply: function (payload) {
        return new Promise(function (resolve) {
          if (token !== sessionToken) {
            resolve(null);
            return;
          }

          clearPendingTyping();

          dom.subtitle.textContent = 'печатает...';
          dom.subtitle.classList.add('is-typing');

          const typingRow = document.createElement('div');
          typingRow.className = 'tg-msg-row is-bot';
          typingRow.dataset.typingIndicator = 'true';
          typingRow.innerHTML =
            '<div class="tg-typing-bubble" aria-label="Бот печатает">' +
            '<span class="tg-typing-dot"></span>' +
            '<span class="tg-typing-dot"></span>' +
            '<span class="tg-typing-dot"></span>' +
            '</div>';
          dom.messages.appendChild(typingRow);
          scrollToBottom();

          // Задержка ответа 350–550 мс для живой динамики
          const delay = 360 + Math.floor(Math.random() * 190);
          typingTimer = setTimeout(function () {
            typingTimer = null;
            if (token !== sessionToken) {
              resolve(null);
              return;
            }

            typingRow.remove();
            dom.subtitle.textContent = 'bot';
            dom.subtitle.classList.remove('is-typing');

            const id = appendMessageElement('bot', payload, false);
            resolve(id);
          }, delay);
        });
      }
    };
  }

  function runStartCommand() {
    sessionToken += 1;
    clearPendingTyping();
    messagesStore.clear();
    dom.messages.innerHTML = '';
    setChatStartedUI();

    appendMessageElement('user', { text: '/start' }, false);
    if (typeof activeScenario.onStart === 'function') {
      activeScenario.onStart(createContext(sessionToken));
    }
  }

  function handleUserMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;

    if (text === '/start') {
      runStartCommand();
      return;
    }

    if (!isStarted) {
      setChatStartedUI();
    }

    appendMessageElement('user', { text: text }, false);
    if (typeof activeScenario.onText === 'function') {
      activeScenario.onText(createContext(sessionToken), text);
    }
  }

  function selectScenario(sc, shouldUpdateUrl) {
    sessionToken += 1;
    clearPendingTyping();

    activeScenario = sc;
    scenarioState = sc.createInitialState ? sc.createInitialState() : {};

    dom.avatar.textContent = sc.bot.avatar;
    dom.avatar.style.background = sc.bot.avatarGradient;
    dom.title.textContent = sc.bot.name;
    dom.subtitle.textContent = 'bot';
    dom.subtitle.classList.remove('is-typing');
    dom.input.value = '';

    renderCaseSwitcher();
    renderTechCard(sc);
    renderRoleBar(sc);
    showIntroState(sc);

    if (shouldUpdateUrl) {
      updateUrl(sc.id);
    }
  }

  // Обработчики интерфейса
  dom.startBottomBtn.addEventListener('click', runStartCommand);
  dom.restartBtn.addEventListener('click', runStartCommand);

  dom.inputForm.addEventListener('submit', function (event) {
    event.preventDefault();
    const value = dom.input.value;
    dom.input.value = '';
    handleUserMessage(value);
  });

  window.addEventListener('hashchange', function () {
    const matched = findScenarioFromUrl();
    if (matched.id !== activeScenario.id) {
      selectScenario(matched, false);
    }
  });

  // Инициализация
  selectScenario(findScenarioFromUrl(), false);
})(window);
