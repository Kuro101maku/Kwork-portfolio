(function (global) {
  'use strict';

  const scenarios = global.PARSER_SCENARIOS || [];
  if (!scenarios.length) return;

  const dom = {
    switcher: document.getElementById('case-switcher'),
    optionsGroup: document.getElementById('options-group'),
    runBtn: document.getElementById('run-btn'),
    resetBtn: document.getElementById('reset-btn'),

    statusLabel: document.getElementById('status-label'),
    progressPercent: document.getElementById('progress-percent'),
    progressFill: document.getElementById('progress-fill'),
    progressRole: document.getElementById('progress-bar-role'),
    metricsRow: document.getElementById('metrics-row'),

    terminalLogs: document.getElementById('terminal-logs'),
    tableTitle: document.getElementById('table-title'),
    thead: document.getElementById('results-thead'),
    tbody: document.getElementById('results-tbody'),
    tableEmpty: document.getElementById('table-empty'),

    exportCsvBtn: document.getElementById('export-csv-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),

    caseBadge: document.getElementById('case-badge'),
    caseTitle: document.getElementById('case-title'),
    caseGoal: document.getElementById('case-goal'),
    caseFeatures: document.getElementById('case-features'),
    caseStack: document.getElementById('case-stack'),
    caseArchitecture: document.getElementById('case-architecture')
  };

  let activeScenario = scenarios[0];
  let optionValues = {};
  let runToken = 0;
  let pendingTimer = null;
  let isRunning = false;
  let isCompleted = false;
  let collectedExportRows = [];
  let currentColumns = [];

  function formatTime(date) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    return '[' + h + ':' + m + ':' + s + ']';
  }

  function findScenarioFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const queryKey = (params.get('case') || '').toLowerCase();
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

  function clearTimer() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function renderCaseSwitcher() {
    dom.switcher.replaceChildren();
    scenarios.forEach(function (sc) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'case-tab' + (sc.id === activeScenario.id ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', sc.id === activeScenario.id ? 'true' : 'false');

      const codeSpan = document.createElement('span');
      codeSpan.className = 'case-tab-code';
      codeSpan.textContent = sc.tabCode;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'case-tab-name';
      nameSpan.textContent = sc.tabTitle;

      const descSpan = document.createElement('span');
      descSpan.className = 'case-tab-desc';
      descSpan.textContent = sc.tabSubtitle;

      btn.appendChild(codeSpan);
      btn.appendChild(nameSpan);
      btn.appendChild(descSpan);

      btn.addEventListener('click', function () {
        if (sc.id !== activeScenario.id) {
          selectScenario(sc, true);
        }
      });

      dom.switcher.appendChild(btn);
    });
  }

  function renderOptions(sc) {
    dom.optionsGroup.replaceChildren();
    sc.options.forEach(function (opt) {
      const label = document.createElement('label');
      label.className = 'option-chip' + (isRunning ? ' is-disabled' : '');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(optionValues[opt.id]);
      checkbox.disabled = isRunning;

      checkbox.addEventListener('change', function () {
        optionValues[opt.id] = checkbox.checked;
      });

      const textSpan = document.createElement('span');
      textSpan.textContent = opt.label;

      label.appendChild(checkbox);
      label.appendChild(textSpan);
      dom.optionsGroup.appendChild(label);
    });
  }

  function setOptionsDisabled(disabled) {
    const chips = dom.optionsGroup.querySelectorAll('.option-chip');
    chips.forEach(function (chip) {
      chip.classList.toggle('is-disabled', disabled);
      const input = chip.querySelector('input');
      if (input) input.disabled = disabled;
    });
  }

  function renderDetails(sc) {
    dom.caseBadge.textContent = sc.details.badge;
    dom.caseTitle.textContent = sc.details.title;
    dom.caseGoal.textContent = sc.details.goal;
    dom.caseArchitecture.textContent = sc.details.architecture;

    dom.caseFeatures.replaceChildren();
    sc.details.features.forEach(function (feat) {
      const li = document.createElement('li');
      li.textContent = feat;
      dom.caseFeatures.appendChild(li);
    });

    dom.caseStack.replaceChildren();
    sc.details.stack.forEach(function (tag) {
      const span = document.createElement('span');
      span.className = 'tech-tag';
      span.textContent = tag;
      dom.caseStack.appendChild(span);
    });
  }

  function renderMetrics(metrics) {
    dom.metricsRow.replaceChildren();
    (metrics || []).forEach(function (m) {
      const pill = document.createElement('div');
      pill.className = 'metric-pill';

      const labelNode = document.createTextNode(m.label + ': ');
      const strong = document.createElement('strong');
      strong.textContent = String(m.value);

      pill.appendChild(labelNode);
      pill.appendChild(strong);
      dom.metricsRow.appendChild(pill);
    });
  }

  function renderTableHeader(columns) {
    dom.thead.replaceChildren();
    const tr = document.createElement('tr');
    columns.forEach(function (col) {
      const th = document.createElement('th');
      th.textContent = col.label;
      tr.appendChild(th);
    });
    dom.thead.appendChild(tr);
  }

  function appendTableRows(columns, rows) {
    if (!rows || !rows.length) return;
    dom.tableEmpty.hidden = true;

    rows.forEach(function (row) {
      const tr = document.createElement('tr');

      columns.forEach(function (col) {
        const td = document.createElement('td');
        const val = row[col.key];

        if (col.type === 'badge' && val && typeof val === 'object') {
          const badge = document.createElement('span');
          badge.className = 'status-badge badge-' + (val.tone || 'neutral');
          badge.textContent = val.text;
          td.appendChild(badge);
        } else if (col.type === 'url') {
          const span = document.createElement('span');
          span.className = 'cell-url';
          span.textContent = String(val || '—');
          td.appendChild(span);
        } else if (col.type === 'mono') {
          td.className = 'cell-mono';
          td.textContent = String(val !== undefined && val !== null ? val : '—');
        } else {
          td.textContent = String(val !== undefined && val !== null ? val : '—');
        }

        tr.appendChild(td);
      });

      dom.tbody.appendChild(tr);
    });
  }

  function appendLog(level, text) {
    const line = document.createElement('div');
    line.className = 'log-line' + (level ? ' is-' + level : '');

    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = formatTime(new Date());

    const msgSpan = document.createElement('span');
    msgSpan.className = 'log-msg';
    msgSpan.textContent = text;

    line.appendChild(timeSpan);
    line.appendChild(msgSpan);
    dom.terminalLogs.appendChild(line);
    dom.terminalLogs.scrollTop = dom.terminalLogs.scrollHeight;
  }

  function setProgress(percent, statusText, mode) {
    const safePct = Math.max(0, Math.min(100, percent));
    dom.progressFill.style.width = safePct + '%';
    dom.progressPercent.textContent = safePct + '%';
    dom.progressRole.setAttribute('aria-valuenow', String(safePct));

    dom.statusLabel.textContent = statusText;
    dom.statusLabel.classList.remove('is-running', 'is-done');
    if (mode === 'running') dom.statusLabel.classList.add('is-running');
    if (mode === 'done') dom.statusLabel.classList.add('is-done');
  }

  function updateButtonsState() {
    dom.runBtn.disabled = isRunning;
    dom.runBtn.textContent = isRunning ? 'Выполняется...' : '▶ Запустить парсер';

    const canExport = isCompleted && !isRunning && collectedExportRows.length > 0;
    dom.exportCsvBtn.disabled = !canExport;
    dom.exportJsonBtn.disabled = !canExport;
  }

  function resetWorkbench() {
    runToken += 1;
    clearTimer();
    isRunning = false;
    isCompleted = false;
    collectedExportRows = [];

    setOptionsDisabled(false);
    setProgress(0, 'Ожидание запуска', 'idle');

    dom.terminalLogs.replaceChildren();
    appendLog('muted', 'Стенд готов: выберите настройки и нажмите «▶ Запустить парсер».');

    const previewPlan = activeScenario.buildRunPlan(optionValues);
    currentColumns = previewPlan.columns;
    renderTableHeader(currentColumns);
    dom.tbody.replaceChildren();
    dom.tableEmpty.hidden = false;

    const initialStep = previewPlan.steps[0];
    renderMetrics(initialStep ? initialStep.metrics : []);
    updateButtonsState();
  }

  function runSimulation() {
    if (isRunning) return;

    runToken += 1;
    const currentToken = runToken;
    clearTimer();

    isRunning = true;
    isCompleted = false;
    collectedExportRows = [];
    setOptionsDisabled(true);

    dom.terminalLogs.replaceChildren();
    dom.tbody.replaceChildren();
    dom.tableEmpty.hidden = false;

    const plan = activeScenario.buildRunPlan(optionValues);
    currentColumns = plan.columns;
    renderTableHeader(currentColumns);
    setProgress(0, 'Парсер запущен...', 'running');
    updateButtonsState();

    const steps = plan.steps;
    let stepIndex = 0;

    function executeNextStep() {
      if (currentToken !== runToken) return;

      if (stepIndex >= steps.length) {
        isRunning = false;
        isCompleted = true;
        setOptionsDisabled(false);
        setProgress(100, 'Сбор завершён · Файлы готовы к скачиванию', 'done');
        updateButtonsState();
        return;
      }

      const step = steps[stepIndex];
      stepIndex += 1;

      pendingTimer = setTimeout(function () {
        if (currentToken !== runToken) return;

        if (step.logs) {
          step.logs.forEach(function (l) {
            appendLog(l.level, l.text);
          });
        }

        if (step.rows && step.rows.length) {
          appendTableRows(currentColumns, step.rows);
        }

        if (step.exportRows && step.exportRows.length) {
          collectedExportRows = collectedExportRows.concat(step.exportRows);
        }

        if (step.metrics) {
          renderMetrics(step.metrics);
        }

        setProgress(step.progress, 'Выполняется сбор данных...', 'running');
        executeNextStep();
      }, step.delay || 350);
    }

    executeNextStep();
  }

  function escapeCsvCell(value) {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[;"\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function exportCsv() {
    if (!isCompleted || !collectedExportRows.length) return;
    const keys = Object.keys(collectedExportRows[0]);
    // Разделитель ';' + UTF-8 BOM (\uFEFF) для корректного открытия в русском Excel
    const headerLine = keys.map(escapeCsvCell).join(';');
    const dataLines = collectedExportRows.map(function (row) {
      return keys.map(function (k) {
        return escapeCsvCell(row[k]);
      }).join(';');
    });

    const csvContent = '\uFEFF' + [headerLine].concat(dataLines).join('\r\n');
    triggerDownload('parser-' + activeScenario.id + '.csv', csvContent, 'text/csv;charset=utf-8;');
    appendLog('success', 'Файл parser-' + activeScenario.id + '.csv сгенерирован и скачан.');
  }

  function exportJson() {
    if (!isCompleted || !collectedExportRows.length) return;
    const jsonContent = JSON.stringify(collectedExportRows, null, 2);
    triggerDownload('parser-' + activeScenario.id + '.json', jsonContent, 'application/json;charset=utf-8;');
    appendLog('success', 'Файл parser-' + activeScenario.id + '.json сгенерирован и скачан.');
  }

  function selectScenario(sc, shouldUpdateUrl) {
    activeScenario = sc;
    optionValues = {};
    sc.options.forEach(function (opt) {
      optionValues[opt.id] = Boolean(opt.defaultChecked);
    });

    dom.tableTitle.textContent = sc.tableTitle;
    renderCaseSwitcher();
    renderOptions(sc);
    renderDetails(sc);
    resetWorkbench();

    if (shouldUpdateUrl) {
      updateUrl(sc.id);
    }
  }

  // События кнопок
  dom.runBtn.addEventListener('click', runSimulation);
  dom.resetBtn.addEventListener('click', resetWorkbench);
  dom.exportCsvBtn.addEventListener('click', exportCsv);
  dom.exportJsonBtn.addEventListener('click', exportJson);

  window.addEventListener('hashchange', function () {
    const matched = findScenarioFromUrl();
    if (matched.id !== activeScenario.id) {
      selectScenario(matched, false);
    }
  });

  // Инициализация
  selectScenario(findScenarioFromUrl(), false);
})(window);