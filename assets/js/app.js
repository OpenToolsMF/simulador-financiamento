(function initializeApplication() {
  'use strict';

  const finance = window.FinanceSimulator;
  const i18n = window.FinancingI18n;
  const simulationState = window.FinancingSimulationState;
  const chartData = window.FinancingChartData;
  const STORAGE_KEY = 'financing-simulator:form-state:v1';
  const TR_CACHE_KEY = 'financing-simulator:tr-cache:v2';
  const BCB_CREDIT_RATES_CACHE_KEY = 'financing-simulator:bcb-credit-rates-cache:v2';
  const PRIVACY_NOTICE_STORAGE_KEY = 'financing-simulator:privacy-notice-dismissed:v1';
  const appScriptUrl = document.currentScript?.src || document.querySelector('script[src*="assets/js/app.js"]')?.src;
  const ASSET_BASE_URL = appScriptUrl ? new URL('../', appScriptUrl).href : new URL('./assets/', document.baseURI).href;
  const assetUrl = (path) => new URL(path, ASSET_BASE_URL).href;
  const TR_DATA_URL = assetUrl('data/tr-bacen.json');
  const BCB_CREDIT_RATES_DATA_URL = assetUrl('data/bcb-credit-rates.json');
  const CHART_JS_URL = assetUrl('vendor/chartjs/chart.umd.min.js');
  const LOGO_URL = assetUrl('image/logo.png');
  const CHART_PRELOAD_ROOT_MARGIN = '700px 0px';
  const PRINT_CHART_WIDTH = 1200;
  const PRINT_CHART_HEIGHT = 680;
  const DEFAULT_FINANCED_VALUE_CENTS = 40_000_000;
  const DEFAULT_MONTHLY_EXTRA_COST_CENTS = 19_500;
  const PRINT_REPORT_CLEANUP_DELAY_MS = 300000;
  const PRINT_CHART_ORDER = ['debt', 'composition', 'payment', 'costs'];

  const languageSelect = document.querySelector('#language-select');
  const form = document.querySelector('#simulation-form');
  const privacyNotice = document.querySelector('#privacy-notice');
  const privacyNoticeDismissButton = document.querySelector('#privacy-notice-dismiss');
  const resetFormButton = document.querySelector('#reset-form');
  const exportPdfButton = document.querySelector('#export-pdf');
  const exportCsvButton = document.querySelector('#export-csv');
  const financedValueInput = document.querySelector('#financed-value');
  const monthlyExtraCostInput = document.querySelector('#monthly-extra-cost');
  const termInput = document.querySelector('#term');
  const interestRateInput = document.querySelector('#interest-rate');
  const interestRateReferenceHelp = document.querySelector('#interest-rate-reference-help');
  const ratePeriodInput = document.querySelector('#rate-period');
  const annualRateTypeField = document.querySelector('#annual-rate-type-field');
  const annualRateTypeInput = document.querySelector('#annual-rate-type');
  const annualRateTypeHelp = document.querySelector('#annual-rate-type-help');
  const firstDueDateInput = document.querySelector('#first-due-date');
  const correctionModeInput = document.querySelector('#correction-mode');
  const fixedCorrectionField = document.querySelector('#fixed-correction-field');
  const monthlyCorrectionRateInput = document.querySelector('#monthly-correction-rate');
  const monthlyCorrectionRateHelp = document.querySelector('#monthly-correction-rate-help');
  const trAverageInfoButton = document.querySelector('#tr-average-info');
  const useLatestTrButton = document.querySelector('#use-latest-tr');
  const customCorrectionField = document.querySelector('#custom-correction-field');
  const monthlyCorrectionSeriesInput = document.querySelector('#monthly-correction-series');
  const extrasList = document.querySelector('#extras-list');
  const extrasEmpty = document.querySelector('#extras-empty');
  const extrasMixedWarning = document.querySelector('#extras-mixed-warning');
  const extrasOrderStatus = document.querySelector('#extras-order-status');
  const extraTemplate = document.querySelector('#extra-template');
  const formAlert = document.querySelector('#form-alert');
  const results = document.querySelector('#results');
  const printReportRoot = document.querySelector('#print-report-root');
  const simulationWarning = document.querySelector('#simulation-warning');
  const printParametersBody = document.querySelector('#print-parameters-body');
  const printSummaryBody = document.querySelector('#print-summary-body');
  const summaryGrid = document.querySelector('#summary-grid');
  const summaryDetailBody = document.querySelector('#summary-detail-body');
  const projectionNote = document.querySelector('#projection-note');
  const chartSection = document.querySelector('.chart-section');
  const chartStatus = document.querySelector('#charts-status');
  const chartCanvases = {
    debt: document.querySelector('#debt-chart'),
    payment: document.querySelector('#payment-chart'),
    composition: document.querySelector('#composition-chart'),
    costs: document.querySelector('#costs-chart'),
  };
  const comparisonBody = document.querySelector('#comparison-body');
  const tableEmpty = document.querySelector('#table-empty');
  const tableContent = document.querySelector('#table-content');
  const installmentsBody = document.querySelector('#installments-body');
  const installmentFilter = document.querySelector('#installment-filter');
  const goToInstallment = document.querySelector('#go-to-installment');
  const pageSizeSelect = document.querySelector('#page-size');
  const pageStatus = document.querySelector('#page-status');
  const previousPage = document.querySelector('#previous-page');
  const nextPage = document.querySelector('#next-page');
  const bcbRatesModal = document.querySelector('#bcb-rates-modal');
  const bcbCreditRealEstateButton = document.querySelector('#bcb-credit-real-estate');
  const bcbCreditVehicleButton = document.querySelector('#bcb-credit-vehicle');
  const bcbInstitutionFilter = document.querySelector('#bcb-institution-filter');
  const bcbRatesStatus = document.querySelector('#bcb-rates-status');
  const bcbRatesBody = document.querySelector('#bcb-rates-body');
  const simulationLinkNotice = document.querySelector('#simulation-link-notice');
  const simulationLinkMessage = document.querySelector('#simulation-link-message');
  const restoreSavedSimulationButton = document.querySelector('#restore-saved-simulation');
  const dismissSimulationLinkNoticeButton = document.querySelector('#dismiss-simulation-link-notice');

  let extraSequence = 0;
  let simulatedRows = [];
  let currentPage = 1;
  let autoCalculationTimer = null;
  let hasCalculated = false;
  let charts = {};
  let isPreparingPrint = false;
  let currentComparison = null;
  let currentConfig = null;
  let printCleanupTimer = null;
  let currentTrReferenceInfo = null;
  let currentBcbCreditRates = null;
  let currentBcbCreditRatesExpiresAt = '';
  let currentBcbRateReference = null;
  let currentBcbModalRows = [];
  let selectedBcbCreditType = 'realEstate';
  let bcbCreditRatesLoadPromise = null;
  let chartJsLoadPromise = null;
  let chartObserver = null;
  let chartsRequested = false;
  let pendingChartComparison = null;
  let chartRenderVersion = 0;
  let latestRenderedChartVersion = 0;
  let chartStatusState = 'idle';
  let suppressFormPersistence = false;
  let urlSimulationActive = false;
  let savedStateBeforeUrl = null;
  let mixedGoalMonths = [];

  function t(key, params) {
    return i18n.t(key, params);
  }

  function formatCurrency(cents) {
    return i18n.formatCurrency(cents);
  }

  function formatSignedCurrency(cents) {
    if (cents === 0) return formatCurrency(0);
    return `${cents > 0 ? '+' : '−'} ${formatCurrency(Math.abs(cents))}`;
  }

  function formatDate(isoDate) {
    return i18n.formatDate(isoDate);
  }

  function formatPercent(value) {
    return i18n.formatPercent(value);
  }

  function formatMonths(count) {
    return `${count} ${t(count === 1 ? 'unit.month' : 'unit.months')}`;
  }

  function formatRateInput(ratePercent) {
    return i18n.formatRatePercent(ratePercent, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }

  function formatInterestRateInput(ratePercent) {
    return i18n.formatRateInputValue(ratePercent);
  }

  function formatTrMonth(month) {
    return i18n.formatMonth(month);
  }

  function formatReferencePeriod(period) {
    if (period && typeof period === 'object') {
      return `${i18n.formatDate(period.startDate)} – ${i18n.formatDate(period.endDate)}`;
    }
    return i18n.formatMonth(period);
  }

  function normalizeSearchText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function bcbModalityLabel(modalityKey) {
    return t(`bcb.modality.${modalityKey}`);
  }

  function renderChartStatus() {
    if (!chartStatus) return;

    chartStatus.classList.toggle('chart-status-error', chartStatusState === 'error');
    chartStatus.setAttribute('aria-busy', chartStatusState === 'loading' ? 'true' : 'false');

    if (chartStatusState === 'loading') {
      chartStatus.setAttribute('role', 'status');
      chartStatus.textContent = t('charts.loading');
      return;
    }

    if (chartStatusState === 'error') {
      chartStatus.setAttribute('role', 'alert');
      chartStatus.innerHTML = `${escapeHtml(t('charts.loadError'))} <button type="button" class="btn btn-link btn-sm p-0" data-action="retry-charts">${escapeHtml(t('charts.retry'))}</button>`;
      return;
    }

    chartStatus.setAttribute('role', 'status');
    chartStatus.textContent = '';
  }

  function setChartStatus(state) {
    chartStatusState = state;
    renderChartStatus();
  }

  function loadChartJs() {
    if (window.Chart) return Promise.resolve(window.Chart);
    if (chartJsLoadPromise) return chartJsLoadPromise;

    chartJsLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CHART_JS_URL;
      script.async = true;
      script.dataset.chartjsLoader = 'true';

      script.onload = () => {
        script.onload = null;
        script.onerror = null;
        if (window.Chart) {
          resolve(window.Chart);
          return;
        }
        script.remove();
        reject(new Error(`Chart.js loaded but window.Chart is unavailable from ${CHART_JS_URL}`));
      };

      script.onerror = () => {
        script.onload = null;
        script.onerror = null;
        script.remove();
        reject(new Error(`Unable to load Chart.js from ${CHART_JS_URL}`));
      };

      document.body.appendChild(script);
    }).catch((error) => {
      chartJsLoadPromise = null;
      throw error;
    });

    return chartJsLoadPromise;
  }

  function disconnectChartObserver() {
    if (!chartObserver) return;
    chartObserver.disconnect();
    chartObserver = null;
  }

  function validateTrData(data) {
    const rates = data?.rates;
    return Boolean(
      Array.isArray(rates)
      && rates.length > 0
      && rates.every((rate) => (
        typeof rate.startDate === 'string'
        && /^\d{4}-\d{2}-\d{2}$/.test(rate.startDate)
        && typeof rate.endDate === 'string'
        && /^\d{4}-\d{2}-\d{2}$/.test(rate.endDate)
        && Number.isFinite(rate.ratePercent)
        && rate.ratePercent >= 0
      )),
    );
  }

  function validateTrReference(reference) {
    return Boolean(
      reference
      && Number.isFinite(reference.ratePercent)
      && reference.ratePercent >= 0
      && typeof reference.startDate === 'string'
      && typeof reference.endDate === 'string'
      && typeof reference.selectedDate === 'string'
      && Number.isInteger(reference.observationCount)
      && reference.observationCount > 0
    );
  }

  function validBcbInstitution(item) {
    return Boolean(
      item
      && typeof item.institution === 'string'
      && item.institution.trim()
      && typeof item.cnpj8 === 'string'
      && Number.isInteger(item.position)
      && item.position > 0
      && Number.isFinite(item.monthlyRatePercent)
      && item.monthlyRatePercent > 0
      && Number.isFinite(item.annualRatePercent)
      && item.annualRatePercent > 0
    );
  }

  function validBcbReferencePeriod(reference) {
    if (typeof reference === 'string') return /^\d{4}-\d{2}$/.test(reference);
    return Boolean(
      reference
      && typeof reference.startDate === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(reference.startDate)
      && typeof reference.endDate === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(reference.endDate)
    );
  }

  function validBcbCreditType(creditType, key, allowedModalityKeys) {
    return Boolean(
      creditType
      && creditType.key === key
      && typeof creditType.label === 'string'
      && validBcbReferencePeriod(creditType.referencePeriod)
      && Array.isArray(creditType.modalities)
      && creditType.modalities.length > 0
      && creditType.modalities.every((modality) => (
        modality
        && allowedModalityKeys.includes(modality.key)
        && typeof modality.code === 'string'
        && typeof modality.label === 'string'
        && Array.isArray(modality.institutions)
        && modality.institutions.every(validBcbInstitution)
      ))
    );
  }

  function validateBcbCreditRatesData(data) {
    const realEstate = data?.creditTypes?.realEstate;
    const vehicle = data?.creditTypes?.vehicle;
    const defaultRate = data?.defaultInterestRate;
    return Boolean(
      data
      && typeof data.generatedAt === 'string'
      && typeof data.sourceUrl === 'string'
      && typeof data.referencePeriod === 'string'
      && defaultRate
      && defaultRate.creditType === 'realEstate'
      && defaultRate.modalityKey === 'marketTr'
      && defaultRate.method === 'median-market-tr-annual'
      && Number.isFinite(defaultRate.monthlyRatePercent)
      && defaultRate.monthlyRatePercent > 0
      && Number.isFinite(defaultRate.annualEquivalentRatePercent)
      && defaultRate.annualEquivalentRatePercent > 0
      && Number.isInteger(defaultRate.institutionCount)
      && defaultRate.institutionCount > 0
      && validBcbCreditType(realEstate, 'realEstate', ['marketFixed', 'marketTr', 'marketIpca'])
      && (!vehicle || validBcbCreditType(vehicle, 'vehicle', ['vehicleFixed']))
    );
  }

  function nextLocalMidnightIso() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  }

  function readBcbCreditRatesCache() {
    let cache;
    try {
      cache = JSON.parse(window.localStorage.getItem(BCB_CREDIT_RATES_CACHE_KEY));
    } catch (error) {
      return null;
    }

    if (
      !cache
      || cache.version !== 1
      || !validateBcbCreditRatesData(cache.data)
      || typeof cache.expiresAt !== 'string'
      || Date.parse(cache.expiresAt) <= Date.now()
    ) {
      return null;
    }

    return {
      data: cache.data,
      expiresAt: cache.expiresAt,
    };
  }

  function writeBcbCreditRatesCache(data) {
    const expiresAt = nextLocalMidnightIso();
    try {
      window.localStorage.setItem(BCB_CREDIT_RATES_CACHE_KEY, JSON.stringify({
        version: 1,
        data,
        fetchedAt: new Date().toISOString(),
        expiresAt,
      }));
    } catch (error) {
      // The simulator remains fully functional when storage is unavailable.
    }
    return expiresAt;
  }

  function readTrCache() {
    let cache;
    try {
      cache = JSON.parse(window.localStorage.getItem(TR_CACHE_KEY));
    } catch (error) {
      return null;
    }

    if (
      !cache
      || cache.version !== 3
      || !validateTrReference(cache.reference)
      || typeof cache.expiresAt !== 'string'
      || Date.parse(cache.expiresAt) <= Date.now()
    ) {
      return null;
    }

    return cache;
  }

  function writeTrCache({ reference, generatedAt, sourceUrl }) {
    try {
      window.localStorage.setItem(TR_CACHE_KEY, JSON.stringify({
        version: 3,
        reference,
        generatedAt: typeof generatedAt === 'string' ? generatedAt : '',
        sourceUrl: typeof sourceUrl === 'string' ? sourceUrl : '',
        fetchedAt: new Date().toISOString(),
        expiresAt: nextLocalMidnightIso(),
      }));
    } catch (error) {
      // The simulator remains fully functional when storage is unavailable.
    }
  }

  function highestRecentTrRate(rates, months = 12) {
    const sortedRates = [...rates].sort((left, right) => left.startDate.localeCompare(right.startDate));
    const latestDate = sortedRates.at(-1).startDate;
    const threshold = new Date(`${latestDate}T00:00:00Z`);
    threshold.setUTCMonth(threshold.getUTCMonth() - months);
    const thresholdIso = threshold.toISOString().slice(0, 10);
    const recentRates = sortedRates.filter((rate) => rate.startDate >= thresholdIso);
    const selectedRate = recentRates.reduce((highest, rate) => (
      rate.ratePercent > highest.ratePercent ? rate : highest
    ), recentRates[0]);
    return {
      ratePercent: selectedRate.ratePercent,
      startDate: recentRates[0].startDate,
      endDate: recentRates.at(-1).startDate,
      selectedDate: selectedRate.startDate,
      selectedEndDate: selectedRate.endDate,
      months,
      observationCount: recentRates.length,
    };
  }

  function setTooltipText(element, message) {
    if (!element) return;
    element.setAttribute('data-bs-title', message);
    element.setAttribute('title', message);
    element.setAttribute('aria-label', message);

    const tooltip = window.bootstrap?.Tooltip?.getOrCreateInstance(element);
    if (tooltip?.setContent) {
      tooltip.setContent({ '.tooltip-inner': message });
    }
  }

  function setTrReferenceHelp(reference, generatedAt) {
    currentTrReferenceInfo = { reference, generatedAt };
    const rateText = formatRateInput(reference.ratePercent);
    const periodText = reference.startDate === reference.endDate
      ? formatDate(reference.endDate)
      : `${formatDate(reference.startDate)} ${t('common.rangeSeparator')} ${formatDate(reference.endDate)}`;
    const updatedText = typeof generatedAt === 'string' ? t('tr.updatedAt', { date: formatDate(generatedAt.slice(0, 10)) }) : '';
    const message = t('tr.highestTooltip', {
      months: reference.months,
      period: periodText,
      selectedMonth: formatDate(reference.selectedDate),
      rate: rateText,
      updated: updatedText,
    });
    setTooltipText(trAverageInfoButton, message);
    monthlyCorrectionRateHelp.textContent = '';
  }

  function parseCurrencyToCents(rawValue) {
    const value = i18n.parseLocalizedNumber(rawValue);
    return Number.isFinite(value) ? Math.round(value * 100) : Number.NaN;
  }

  function parseDecimal(rawValue) {
    const value = i18n.parseRatePercent(rawValue);
    return Number.isFinite(value) && value >= 0 ? value : Number.NaN;
  }

  function parseCorrectionSeries(rawValue) {
    const value = String(rawValue).trim();
    if (!value) return null;
    const tokenPattern = /\d+(?:[,.]\d+)?/g;
    const tokens = value.match(tokenPattern) || [];
    const leftover = value.replace(tokenPattern, '').replace(/[\s,;]+/g, '');
    if (tokens.length === 0 || leftover) return null;
    const rates = tokens.map((token) => parseDecimal(token) / 100);
    return rates.every(Number.isFinite) ? rates : null;
  }

  function formatMoneyInput(input) {
    const cents = parseCurrencyToCents(input.value);
    if (Number.isFinite(cents)) input.value = i18n.formatNumber(cents / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatMoneyWhileTyping(input, event) {
    const storedDigits = input.dataset.moneyDigits;
    const insertedDigits = String(event.data ?? '').replace(/\D/g, '');
    const replacingAll = input.dataset.replaceMoneyDigits === 'true';
    let digits;

    if (storedDigits !== undefined && event.inputType?.startsWith('delete')) {
      digits = replacingAll ? '' : storedDigits.slice(0, -1);
    } else if (storedDigits !== undefined && insertedDigits) {
      digits = `${replacingAll ? '' : storedDigits}${insertedDigits}`;
    } else {
      digits = input.value.replace(/\D/g, '');
    }

    delete input.dataset.replaceMoneyDigits;
    digits = digits.replace(/^0+(?=\d)/, '').slice(0, 15);
    input.dataset.moneyDigits = digits;

    if (!digits) {
      input.value = '';
      return;
    }

    input.value = i18n.formatNumber(Number(digits) / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function clearErrors() {
    document.querySelectorAll('.is-invalid').forEach((field) => {
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
    });
    document.querySelectorAll('.invalid-feedback').forEach((message) => { message.textContent = ''; });
    formAlert.classList.add('d-none');
    formAlert.textContent = '';
  }

  function setFieldError(field, message, errorElement) {
    field.classList.add('is-invalid');
    field.setAttribute('aria-invalid', 'true');
    if (errorElement) errorElement.textContent = message;
  }

  function showGeneralError(message) {
    formAlert.textContent = message;
    formAlert.classList.remove('d-none');
  }

  function setText(selector, key, root = document) {
    const element = root.querySelector(selector);
    if (element) element.textContent = t(key);
  }

  function setHtml(selector, key, root = document) {
    const element = root.querySelector(selector);
    if (element) element.innerHTML = t(key);
  }

  function setAttr(selector, attribute, key, root = document) {
    const element = root.querySelector(selector);
    if (element) element.setAttribute(attribute, t(key));
  }

  function setRequiredLabel(selector, key) {
    const element = document.querySelector(selector);
    if (!element) return;
    element.innerHTML = `${escapeHtml(t(key))} <span class="required-marker" aria-hidden="true">*</span>`;
  }

  function setOptionText(selector, value, key, root = document) {
    const option = root.querySelector(`${selector} option[value="${value}"]`);
    if (option) option.textContent = t(key);
  }

  function updateSelectOptions() {
    setOptionText('#language-select', 'pt-BR', 'language.pt-BR');
    setOptionText('#language-select', 'en', 'language.en');
    setOptionText('#language-select', 'es', 'language.es');
    setOptionText('#rate-period', 'annual', 'option.rateAnnual');
    setOptionText('#rate-period', 'monthly', 'option.rateMonthly');
    setOptionText('#annual-rate-type', 'effective', 'option.annualEffective');
    setOptionText('#annual-rate-type', 'nominal', 'option.annualNominal');
    setOptionText('#correction-mode', 'fixed', 'option.correctionFixed');
    setOptionText('#correction-mode', 'custom', 'option.correctionCustom');
    setOptionText('#correction-mode', 'none', 'option.correctionNone');
    setOptionText('#system', 'sac', 'option.systemSac');
    setOptionText('#system', 'price', 'option.systemPrice');
    setOptionText('#installment-filter', 'all', 'installments.filterAll');
    setOptionText('#installment-filter', 'extras', 'installments.filterExtras');
    setOptionText('#page-size', 'all', 'installments.pageSizeAll');
  }

  function translateExtraCard(card) {
    setText('.extra-card-header h3', 'extras.cardTitle', card);
    setText('[data-action="remove-extra"]', 'extras.remove', card);
    setText('[data-action="move-extra-up"] [data-action-label]', 'extras.moveUp', card);
    setText('[data-action="move-extra-down"] [data-action-label]', 'extras.moveDown', card);
    setAttr('.extra-card-actions', 'aria-label', 'extras.orderControlsAria', card);

    const labelKeys = {
      type: 'extras.type',
      value: 'extras.value',
      month: 'extras.month',
      startMonth: 'extras.startMonth',
      frequency: 'extras.frequency',
      customFrequency: 'extras.customFrequency',
      endMonth: 'extras.endMonth',
      goal: 'extras.goal',
    };
    Object.entries(labelKeys).forEach(([name, key]) => {
      const label = card.querySelector(`[data-label="${name}"]`);
      if (label) label.textContent = t(key);
    });

    const typeSelect = card.querySelector('[data-field="type"]');
    if (typeSelect) {
      typeSelect.querySelector('option[value="single"]').textContent = t('extras.typeSingle');
      typeSelect.querySelector('option[value="recurring"]').textContent = t('extras.typeRecurring');
    }

    const frequencySelect = card.querySelector('[data-field="frequency"]');
    if (frequencySelect) {
      ['1', '2', '3', '6', '12'].forEach((value) => {
        frequencySelect.querySelector(`option[value="${value}"]`).textContent = t(`extras.frequency${value}`);
      });
      frequencySelect.querySelector('option[value="custom"]').textContent = t('extras.frequencyCustom');
    }

    const goalSelect = card.querySelector('[data-field="goal"]');
    if (goalSelect) {
      goalSelect.querySelector('option[value="term"]').textContent = t('extras.goalTerm');
      goalSelect.querySelector('option[value="payment"]').textContent = t('extras.goalPayment');
    }

    const valueInput = card.querySelector('[data-field="value"]');
    if (valueInput) valueInput.setAttribute('placeholder', moneyPlaceholder());
    const customFrequencyUnit = card.querySelector('.custom-frequency-field .input-group-text');
    if (customFrequencyUnit) customFrequencyUnit.textContent = t('unit.months');
  }

  function installmentColumnKeys() {
    return [
      'installments.col.number',
      'installments.col.date',
      'installments.col.openingBalance',
      'installments.col.correctionRate',
      'installments.col.correction',
      'installments.col.correctedBalance',
      'installments.col.interest',
      'installments.col.regularAmortization',
      'installments.col.regularPayment',
      'installments.col.extraPayment',
      'installments.col.monthlyExtraCosts',
      'installments.col.totalPayment',
      'installments.col.closingBalance',
      'installments.col.extraGoal',
    ];
  }

  function updateInstallmentTableHeader() {
    const headerCells = document.querySelectorAll('.installments-table thead tr:last-child th');
    const keys = installmentColumnKeys();
    headerCells.forEach((cell, index) => {
      cell.textContent = t(keys[index]);
      if (keys[index] === 'installments.col.regularAmortization') {
        cell.setAttribute('title', t('installments.regularAmortizationTitle'));
      }
    });
  }

  function reinitializeTooltips() {
    document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((element) => {
      window.bootstrap?.Tooltip?.getInstance(element)?.dispose();
      window.bootstrap?.Tooltip?.getOrCreateInstance(element);
    });
  }

  function moneyPlaceholder() {
    return i18n.formatNumber(0, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function updateLocalizedLinks() {
    const currentPage = i18n.getCurrentPageKind();
    document.querySelectorAll('a[data-route]').forEach((link) => {
      link.setAttribute('href', i18n.localizedPathForLanguage(i18n.getLanguage(), link.dataset.route));
      if (link.closest('.site-footer, .site-primary-nav')) {
        if (link.dataset.route === currentPage) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
    });
  }

  function applyStaticTranslations() {
    i18n.setLanguage(i18n.getLanguage());
    if (languageSelect) languageSelect.value = i18n.getLanguage();
    updateLocalizedLinks();

    setText('.site-header .eyebrow', 'header.eyebrow');
    setText('.site-header h1', 'header.title');
    setText('.site-header .lead', 'header.lead');
    setText('.language-switcher label', 'language.label');
    setAttr('#language-select', 'aria-label', 'language.label');
    setText('#financing-title', 'config.title');
    setText('[aria-labelledby="financing-title"] .section-kicker', 'config.kicker');
    setText('#reset-form', 'config.reset');
    setText('#privacy-notice-title', 'privacyNotice.title');
    setText('#privacy-notice-text', 'privacyNotice.text');
    setAttr('#privacy-notice-dismiss', 'aria-label', 'privacyNotice.dismissAria');
    document.querySelectorAll('.site-footer [data-i18n]').forEach((element) => {
      element.textContent = t(element.dataset.i18n);
    });
    document.querySelectorAll('.site-primary-nav [data-i18n]').forEach((element) => {
      element.textContent = t(element.dataset.i18n);
    });
    document.querySelector('.site-primary-nav')?.setAttribute('aria-label', t('nav.label'));
    setText('#faq-kicker', 'faq.kicker');
    setText('#faq-title', 'faq.title');
    setText('#home-comparison-kicker', 'homeComparison.kicker');
    setText('#home-comparison-title', 'homeComparison.title');
    setText('#home-comparison-description', 'homeComparison.description');
    setText('#home-comparison-link', 'homeComparison.cta');
    setText('#home-guides-kicker', 'guides.homeKicker');
    setText('#home-guides-title', 'guides.homeTitle');
    setText('#home-guides-description', 'guides.homeDescription');
    setText('#home-guides-link', 'guides.homeCta');
    setText('#restore-saved-simulation', 'simulationLink.restore');
    setText('#dismiss-simulation-link-notice', 'simulationLink.dismiss');
    document.querySelectorAll('[data-faq-item]').forEach((item, index) => {
      const number = index + 1;
      setText('[data-faq-question]', `faq.${number}.question`, item);
      setHtml('[data-faq-answer]', `faq.${number}.answer`, item);
    });
    setRequiredLabel('label[for="financed-value"]', 'form.financedValue');
    setRequiredLabel('label[for="term"]', 'form.term');
    setRequiredLabel('label[for="interest-rate"]', 'form.interestRate');
    setText('#open-bcb-rates', 'form.viewBcbRatesShort');
    setAttr('#open-bcb-rates', 'aria-label', 'form.viewBcbRates');
    setAttr('#open-bcb-rates', 'title', 'form.viewBcbRates');
    setText('label[for="rate-period"]', 'form.ratePeriod');
    setText('label[for="annual-rate-type"]', 'form.annualRateType');
    setText('label[for="monthly-extra-cost"]', 'form.monthlyExtraCost');
    setText('#monthly-extra-cost-help', 'form.monthlyExtraCostHelp');
    setText('label[for="correction-mode"]', 'form.correctionMode');
    setText('label[for="monthly-correction-rate"]', 'form.monthlyCorrectionRate');
    setText('#use-latest-tr', 'form.useTr12m');
    setText('#fixed-correction-field a.small', 'form.viewTr');
    setText('label[for="first-due-date"]', 'form.firstDueDate');
    setText('label[for="system"]', 'form.system');
    setText('label[for="monthly-correction-series"]', 'form.customSeries');
    setText('#monthly-correction-series-help', 'form.customSeriesHelp');
    setAttr('#monthly-correction-series', 'placeholder', 'form.customSeriesPlaceholder');
    setAttr('#system + .form-select', 'aria-label', 'form.system');
    setAttr('[data-bs-target="#system-info-modal"]', 'aria-label', 'form.systemInfoAria');
    document.querySelector('#financed-value')?.setAttribute('placeholder', moneyPlaceholder());
    document.querySelector('#monthly-extra-cost')?.setAttribute('placeholder', moneyPlaceholder());
    document.querySelector('#monthly-correction-rate')?.setAttribute('placeholder', moneyPlaceholder());
    const termUnit = document.querySelector('#term + .input-group-text');
    if (termUnit) termUnit.textContent = t('unit.months');

    setText('#extras-title', 'extras.title');
    setText('[aria-labelledby="extras-title"] .section-kicker', 'extras.kicker');
    setText('[aria-labelledby="extras-title"] .section-description', 'extras.description');
    setText('#extras-order-help', 'extras.orderHelp');
    setText('#add-extra', 'extras.add');
    setText('#extras-empty p', 'extras.empty');

    setAttr('#results .print-report-header', 'aria-label', 'print.reportHeaderLabel');
    setText('.print-report-header h2', 'print.brandTitle');
    setText('#print-parameters .section-kicker', 'print.parametersKicker');
    setText('#print-parameters-title', 'print.parametersTitle');
    setText('#summary-title', 'results.title');
    setText('[aria-labelledby="summary-title"] .section-kicker', 'results.kicker');
    setText('#summary-detail-title', 'summary.detailsTitle');
    setText('[aria-labelledby="summary-detail-title"] .section-kicker', 'results.kicker');
    const summaryDetailHeaders = document.querySelectorAll('#summary-detail-table thead th');
    ['comparison.indicator', 'summary.value', 'comparison.indicator', 'summary.value'].forEach((key, index) => {
      if (summaryDetailHeaders[index]) summaryDetailHeaders[index].textContent = t(key);
    });
    setText('#export-pdf', 'results.exportPdf');
    setText('#export-csv', 'results.exportCsv');
    setText('[data-csv-mode="formatted"]', 'results.exportCsvFormatted');
    setText('[data-csv-mode="raw"]', 'results.exportCsvRaw');
    setText('#projection-note', 'results.projectionNote');

    setText('#charts-title', 'charts.title');
    setText('[aria-labelledby="charts-title"] .section-kicker', 'charts.kicker');
    setText('.chart-panel:nth-child(1) h3', 'charts.debtTitle');
    setText('.chart-panel:nth-child(2) h3', 'charts.compositionTitle');
    setText('.chart-panel:nth-child(3) h3', 'charts.paymentTitle');
    setText('.chart-panel:nth-child(4) h3', 'charts.costsTitle');
    setAttr('#debt-chart', 'aria-label', 'charts.debtAria');
    setAttr('#payment-chart', 'aria-label', 'charts.paymentAria');
    setAttr('#composition-chart', 'aria-label', 'charts.compositionAria');
    setAttr('#costs-chart', 'aria-label', 'charts.costsAria');
    renderChartStatus();

    setText('#comparison-title', 'comparison.title');
    setText('[aria-labelledby="comparison-title"] .section-kicker', 'comparison.kicker');
    const comparisonHeaders = document.querySelectorAll('[aria-labelledby="comparison-title"] .comparison-table thead th');
    ['comparison.indicator', 'comparison.withoutExtras', 'comparison.withExtras', 'comparison.difference'].forEach((key, index) => {
      if (comparisonHeaders[index]) comparisonHeaders[index].textContent = t(key);
    });

    setText('#installments-title', 'installments.title');
    setText('[aria-labelledby="installments-title"] .section-kicker', 'installments.kicker');
    setText('label[for="installment-filter"]', 'installments.show');
    setText('label[for="go-to-installment"]', 'installments.goTo');
    setText('#go-button', 'installments.go');
    setText('label[for="page-size"]', 'installments.pageSize');
    setAttr('.installments-table-wrap', 'aria-label', 'installments.tableAria');
    setAttr('.pagination-bar .btn-group', 'aria-label', 'installments.paginationAria');
    setText('#previous-page', 'installments.previous');
    setText('#next-page', 'installments.next');
    tableEmpty.textContent = hasCalculated ? t('installments.emptyStale') : t('installments.emptyPrompt');
    setText('.print-table-brand span:last-child', 'print.brandTitle');
    setText('.print-table-title-row .section-kicker', 'installments.kicker');
    setText('.print-table-title', 'installments.title');
    updateInstallmentTableHeader();

    const notice = document.querySelector('.estimate-notice');
    if (notice) {
      notice.setAttribute('aria-label', t('notice.aria'));
      notice.innerHTML = `<strong>${escapeHtml(t('notice.strong'))}</strong> ${escapeHtml(t('notice.text'))}`;
    }

    setText('#system-info-title', 'modal.title');
    setAttr('#system-info-modal .btn-close', 'aria-label', 'modal.close');
    setText('#system-info-modal .modal-body h3:nth-of-type(1)', 'modal.sacTitle');
    setText('#system-info-modal .modal-body p:nth-of-type(1)', 'modal.sacBody');
    setText('#system-info-modal .modal-body h3:nth-of-type(2)', 'modal.priceTitle');
    setText('#system-info-modal .modal-body p:nth-of-type(2)', 'modal.priceBody');
    setText('#system-info-modal .modal-body p:nth-of-type(3)', 'modal.note');
    setText('#system-info-modal .modal-footer .btn', 'modal.ok');
    setText('#bcb-rates-title', 'bcb.title');
    setAttr('#bcb-rates-modal .btn-close', 'aria-label', 'bcb.close');
    setText('#bcb-rates-disclaimer', 'bcb.disclaimer');
    setText('#bcb-comparison-link', 'bcb.openComparison');
    setText('#bcb-credit-type-label', 'bcb.creditType');
    setText('#bcb-credit-real-estate', 'bcb.realEstate');
    setText('#bcb-credit-vehicle', 'bcb.vehicle');
    setText('label[for="bcb-institution-filter"]', 'bcb.institutionFilter');
    setAttr('#bcb-institution-filter', 'placeholder', 'bcb.institutionPlaceholder');
    const bcbHeaders = document.querySelectorAll('#bcb-rates-modal thead th');
    ['bcb.col.institution', 'bcb.col.modality', 'bcb.col.annualRate', 'bcb.col.period', 'bcb.col.action'].forEach((key, index) => {
      if (bcbHeaders[index]) bcbHeaders[index].textContent = t(key);
    });

    updateSelectOptions();
    extrasList.querySelectorAll('[data-extra-card]').forEach(translateExtraCard);
    updateExtraOrderUi();
    renderMixedGoalWarning();
    renderInterestRateReferenceHelp();
    renderBcbRatesModal();

    if (currentTrReferenceInfo) {
      setTrReferenceHelp(currentTrReferenceInfo.reference, currentTrReferenceInfo.generatedAt);
    } else {
      setTooltipText(trAverageInfoButton, t('form.trInfoDefault'));
    }
    updateCorrectionRateHelp();
    reinitializeTooltips();
  }

  function updateRatePeriod() {
    annualRateTypeField.classList.toggle('d-none', ratePeriodInput.value !== 'annual');
    updateAnnualRateTypeHelp();
  }

  function updateAnnualRateTypeHelp() {
    annualRateTypeHelp.textContent = '';
  }

  function updateCorrectionFields() {
    fixedCorrectionField.classList.toggle('d-none', correctionModeInput.value !== 'fixed');
    customCorrectionField.classList.toggle('d-none', correctionModeInput.value !== 'custom');
    updateCorrectionRateHelp();
  }

  function updateCorrectionRateHelp() {
    if (correctionModeInput.value !== 'fixed') return;
    const monthlyCorrectionPercent = parseDecimal(monthlyCorrectionRateInput.value);
    if (!Number.isFinite(monthlyCorrectionPercent) || monthlyCorrectionPercent < 0) {
      monthlyCorrectionRateHelp.textContent = t('form.monthlyCorrectionHelp');
      return;
    }
    const annualEquivalent = (Math.pow(1 + monthlyCorrectionPercent / 100, 12) - 1) * 100;
    monthlyCorrectionRateHelp.textContent = t('form.monthlyCorrectionEquivalent', {
      monthly: formatRateInput(monthlyCorrectionPercent),
      annual: formatRateInput(annualEquivalent),
    });
  }

  function assignExtraFieldIds(card, id) {
    card.dataset.extraId = id;
    const title = card.querySelector('.extra-card-header h3');
    const number = card.querySelector('.extra-number');
    if (title) {
      title.id = `extra-${id}-title`;
      if (number) number.id = `extra-${id}-number`;
      card.setAttribute('aria-labelledby', number ? `${number.id} ${title.id}` : title.id);
    }
    card.querySelectorAll('[data-field]').forEach((field) => {
      const name = field.dataset.field;
      if (name === 'goal') field.name = `extra-${id}-goal`;
      field.id = `extra-${id}-${name}`;
      const label = card.querySelector(`[data-label="${name}"]`);
      if (label) label.htmlFor = field.id;
      const error = card.querySelector(`[data-error="${name}"]`);
      if (error) {
        error.id = `${field.id}-error`;
        field.setAttribute('aria-describedby', error.id);
      }
    });
  }

  function announceExtraOrder(key, params) {
    if (!extrasOrderStatus) return;
    extrasOrderStatus.textContent = '';
    window.requestAnimationFrame(() => {
      extrasOrderStatus.textContent = t(key, params);
    });
  }

  function updateExtraOrderUi() {
    const cards = [...extrasList.querySelectorAll('[data-extra-card]')];
    cards.forEach((card, index) => {
      const position = index + 1;
      card.dataset.extraPosition = String(position);
      const number = card.querySelector('.extra-number');
      if (number) number.textContent = String(position);

      const moveUp = card.querySelector('[data-action="move-extra-up"]');
      const moveDown = card.querySelector('[data-action="move-extra-down"]');
      const remove = card.querySelector('[data-action="remove-extra"]');
      if (moveUp) {
        moveUp.disabled = index === 0;
        moveUp.setAttribute('aria-label', t('extras.moveUpAria', { number: position }));
        moveUp.setAttribute('title', t('extras.moveUp'));
        moveUp.setAttribute('aria-describedby', 'extras-order-help');
      }
      if (moveDown) {
        moveDown.disabled = index === cards.length - 1;
        moveDown.setAttribute('aria-label', t('extras.moveDownAria', { number: position }));
        moveDown.setAttribute('title', t('extras.moveDown'));
        moveDown.setAttribute('aria-describedby', 'extras-order-help');
      }
      if (remove) remove.setAttribute('aria-label', t('extras.removeAria', { number: position }));
    });
    updateExtrasEmptyState();
  }

  function renderMixedGoalWarning(months = mixedGoalMonths) {
    mixedGoalMonths = Array.isArray(months) ? months : [];
    if (!extrasMixedWarning) return;
    if (mixedGoalMonths.length === 0) {
      extrasMixedWarning.textContent = '';
      extrasMixedWarning.classList.add('d-none');
      return;
    }
    extrasMixedWarning.textContent = t('extras.mixedWarning');
    extrasMixedWarning.classList.remove('d-none');
  }

  function updateExtraVisibility(card) {
    const recurring = card.querySelector('[data-field="type"]').value === 'recurring';
    card.querySelectorAll('.single-fields').forEach((element) => element.classList.toggle('d-none', recurring));
    card.querySelectorAll('.recurring-fields').forEach((element) => element.classList.toggle('d-none', !recurring));
    const custom = recurring && card.querySelector('[data-field="frequency"]').value === 'custom';
    card.querySelector('.custom-frequency-field').classList.toggle('d-none', !custom);
  }

  function updateExtrasEmptyState() {
    const hasExtras = Boolean(extrasList.querySelector('[data-extra-card]'));
    extrasEmpty.classList.toggle('d-none', hasExtras);
    if (!hasExtras) renderMixedGoalWarning([]);
  }

  function syncMoneyDigits(input) {
    const cents = parseCurrencyToCents(input.value);
    input.dataset.moneyDigits = Number.isFinite(cents) ? String(cents) : '';
  }

  function clearMoneyDigits(input) {
    delete input.dataset.moneyDigits;
    delete input.dataset.replaceMoneyDigits;
  }

  function setFirstDueDateToToday() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    firstDueDateInput.value = `${year}-${month}-${day}`;
  }

  function setDefaultSimulationValues() {
    financedValueInput.value = i18n.formatNumber(DEFAULT_FINANCED_VALUE_CENTS / 100, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    syncMoneyDigits(financedValueInput);
    monthlyExtraCostInput.value = i18n.formatNumber(DEFAULT_MONTHLY_EXTRA_COST_CENTS / 100, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    syncMoneyDigits(monthlyExtraCostInput);
  }

  function clearInterestRateReferenceHelp() {
    currentBcbRateReference = null;
    if (interestRateReferenceHelp) interestRateReferenceHelp.textContent = '';
  }

  function renderInterestRateReferenceHelp() {
    if (!interestRateReferenceHelp || !currentBcbRateReference) return;
    if (currentBcbRateReference.type === 'selected') {
      interestRateReferenceHelp.textContent = t('form.interestRateReferenceSelected', {
        institution: currentBcbRateReference.institution,
        modality: bcbModalityLabel(currentBcbRateReference.modalityKey),
        monthly: formatInterestRateInput(currentBcbRateReference.monthlyRatePercent),
        annual: formatRateInput(currentBcbRateReference.annualRatePercent),
        period: formatReferencePeriod(currentBcbRateReference.referencePeriod),
      });
      return;
    }

    interestRateReferenceHelp.textContent = t('form.interestRateReferenceDefault', {
      monthly: formatInterestRateInput(currentBcbRateReference.monthlyRatePercent),
      annual: formatRateInput(currentBcbRateReference.annualRatePercent),
      count: currentBcbRateReference.institutionCount,
      period: formatReferencePeriod(currentBcbRateReference.referencePeriod),
    });
  }

  function applyBcbRateToInterestField(reference) {
    ratePeriodInput.value = 'annual';
    annualRateTypeInput.value = 'effective';
    updateRatePeriod();
    interestRateInput.value = formatInterestRateInput(reference.annualRatePercent);
    interestRateInput.classList.remove('is-invalid');
    interestRateInput.removeAttribute('aria-invalid');
    document.querySelector('#interest-rate-error').textContent = '';
    currentBcbRateReference = reference;
    renderInterestRateReferenceHelp();
  }

  async function loadBcbCreditRatesData() {
    if (
      currentBcbCreditRates
      && currentBcbCreditRatesExpiresAt
      && Date.parse(currentBcbCreditRatesExpiresAt) > Date.now()
    ) {
      return currentBcbCreditRates;
    }

    currentBcbCreditRates = null;
    currentBcbCreditRatesExpiresAt = '';
    const cachedData = readBcbCreditRatesCache();
    if (cachedData) {
      currentBcbCreditRates = cachedData.data;
      currentBcbCreditRatesExpiresAt = cachedData.expiresAt;
      return cachedData.data;
    }

    if (bcbCreditRatesLoadPromise) return bcbCreditRatesLoadPromise;

    bcbCreditRatesLoadPromise = fetch(BCB_CREDIT_RATES_DATA_URL, { cache: 'no-cache' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!validateBcbCreditRatesData(data)) throw new Error(t('bcb.invalidJson'));
        currentBcbCreditRatesExpiresAt = writeBcbCreditRatesCache(data);
        currentBcbCreditRates = data;
        return data;
      })
      .catch((error) => {
        bcbCreditRatesLoadPromise = null;
        throw error;
      });

    return bcbCreditRatesLoadPromise;
  }

  function applyTrReferenceToCorrectionField(reference, generatedAt) {
    correctionModeInput.value = 'fixed';
    updateCorrectionFields();
    monthlyCorrectionRateInput.value = i18n.formatRateInputValue(reference.ratePercent, { minimumFractionDigits: 4 });
    monthlyCorrectionRateInput.classList.remove('is-invalid');
    monthlyCorrectionRateInput.removeAttribute('aria-invalid');
    document.querySelector('#monthly-correction-rate-error').textContent = '';
    setTrReferenceHelp(reference, generatedAt);
  }

  function addExtraPayment(initialValues = null, { focus = true, schedule = true } = {}) {
    extraSequence += 1;
    const fragment = extraTemplate.content.cloneNode(true);
    const card = fragment.querySelector('[data-extra-card]');
    assignExtraFieldIds(card, extraSequence);
    translateExtraCard(card);
    extrasList.append(fragment);

    if (initialValues) {
      const field = (name) => card.querySelector(`[data-field="${name}"]`);
      field('type').value = initialValues.type === 'recurring' ? 'recurring' : 'single';
      field('value').value = typeof initialValues.value === 'string' ? initialValues.value : '';
      syncMoneyDigits(field('value'));
      field('month').value = initialValues.month ?? '';
      field('startMonth').value = initialValues.startMonth ?? '';
      field('endMonth').value = initialValues.endMonth ?? '';
      field('frequency').value = ['1', '2', '3', '6', '12', 'custom'].includes(initialValues.frequency) ? initialValues.frequency : '1';
      field('customFrequency').value = initialValues.customFrequency ?? '';
      field('goal').value = initialValues.goal === 'payment' ? 'payment' : 'term';
    }

    updateExtraVisibility(card);
    updateExtraOrderUi();
    if (focus) card.querySelector('[data-field="value"]').focus();
    if (schedule) scheduleAutomaticCalculation();
    return card;
  }

  function captureFormState() {
    return {
      version: 1,
      financedValue: financedValueInput.value,
      monthlyExtraCost: monthlyExtraCostInput.value,
      term: termInput.value,
      interestRate: interestRateInput.value,
      ratePeriod: ratePeriodInput.value,
      annualRateType: annualRateTypeInput.value,
      firstDueDate: firstDueDateInput.value,
      correctionMode: correctionModeInput.value,
      monthlyCorrectionRate: monthlyCorrectionRateInput.value,
      monthlyCorrectionSeries: monthlyCorrectionSeriesInput.value,
      system: form.elements.system.value,
      extraPayments: [...extrasList.querySelectorAll('[data-extra-card]')].map((card) => {
        const field = (name) => card.querySelector(`[data-field="${name}"]`);
        return {
          type: field('type').value,
          value: field('value').value,
          month: field('month').value,
          startMonth: field('startMonth').value,
          endMonth: field('endMonth').value,
          frequency: field('frequency').value,
          customFrequency: field('customFrequency').value,
          goal: field('goal').value,
        };
      }),
    };
  }

  function persistFormState() {
    if (suppressFormPersistence) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(captureFormState()));
    } catch (error) {
      // The simulator remains fully functional when storage is unavailable.
    }
  }

  function isPrivacyNoticeDismissed() {
    try {
      return window.localStorage.getItem(PRIVACY_NOTICE_STORAGE_KEY) === 'true';
    } catch (error) {
      return false;
    }
  }

  function dismissPrivacyNotice() {
    privacyNotice?.classList.add('d-none');
    try {
      window.localStorage.setItem(PRIVACY_NOTICE_STORAGE_KEY, 'true');
    } catch (error) {
      // The notice remains dismissed for the current page when storage is unavailable.
    }
  }

  function clearPersistedFormState() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // The simulator remains fully functional when storage is unavailable.
    }
  }

  function readStoredFormState() {
    let state;
    try {
      state = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      return null;
    }
    return state && state.version === 1 ? state : null;
  }

  function applyStoredFormState(state) {
    if (!state || state.version !== 1) return false;
    extrasList.innerHTML = '';
    extraSequence = 0;
    financedValueInput.value = typeof state.financedValue === 'string' ? state.financedValue : '';
    syncMoneyDigits(financedValueInput);
    monthlyExtraCostInput.value = typeof state.monthlyExtraCost === 'string' ? state.monthlyExtraCost : '';
    syncMoneyDigits(monthlyExtraCostInput);
    termInput.value = typeof state.term === 'string' ? state.term : '360';
    interestRateInput.value = typeof state.interestRate === 'string' ? state.interestRate : '';
    ratePeriodInput.value = state.ratePeriod === 'monthly' ? 'monthly' : 'annual';
    annualRateTypeInput.value = state.annualRateType === 'nominal' ? 'nominal' : 'effective';
    firstDueDateInput.value = typeof state.firstDueDate === 'string' ? state.firstDueDate : '';
    correctionModeInput.value = ['none', 'fixed', 'custom'].includes(state.correctionMode) ? state.correctionMode : 'none';
    monthlyCorrectionRateInput.value = typeof state.monthlyCorrectionRate === 'string' ? state.monthlyCorrectionRate : '';
    monthlyCorrectionSeriesInput.value = typeof state.monthlyCorrectionSeries === 'string' ? state.monthlyCorrectionSeries : '';
    const system = state.system === 'price' ? 'price' : 'sac';
    form.elements.system.value = system;

    if (Array.isArray(state.extraPayments)) {
      state.extraPayments.slice(0, 100).forEach((extraPayment) => {
        if (extraPayment && typeof extraPayment === 'object') {
          addExtraPayment(extraPayment, { focus: false, schedule: false });
        }
      });
    }
    updateExtraOrderUi();
    return true;
  }

  function restoreFormState() {
    return applyStoredFormState(readStoredFormState());
  }

  function localizedMoneyValue(cents) {
    return i18n.formatNumber(cents / 100, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function localizedRateValue(ratePercent) {
    return i18n.formatRateInputValue(ratePercent, { minimumFractionDigits: 0 });
  }

  function applyCanonicalSimulationState(state) {
    extrasList.innerHTML = '';
    extraSequence = 0;
    financedValueInput.value = localizedMoneyValue(state.amountCents);
    syncMoneyDigits(financedValueInput);
    monthlyExtraCostInput.value = state.monthlyExtraCostCents
      ? localizedMoneyValue(state.monthlyExtraCostCents)
      : '';
    if (monthlyExtraCostInput.value) syncMoneyDigits(monthlyExtraCostInput);
    else clearMoneyDigits(monthlyExtraCostInput);
    termInput.value = String(state.term);
    interestRateInput.value = localizedRateValue(state.ratePercent);
    ratePeriodInput.value = state.ratePeriod;
    annualRateTypeInput.value = state.annualRateType;
    firstDueDateInput.value = state.firstDueDate || '';
    correctionModeInput.value = state.correction.mode;
    monthlyCorrectionRateInput.value = state.correction.mode === 'fixed'
      ? localizedRateValue(state.correction.monthlyRatePercent)
      : '';
    monthlyCorrectionSeriesInput.value = state.correction.mode === 'custom'
      ? state.correction.monthlyRatesPercent.map((rate) => localizedRateValue(rate)).join('\n')
      : '';
    form.elements.system.value = state.system;

    state.extraPayments.forEach((extra) => {
      const standardFrequencies = [1, 2, 3, 6, 12];
      addExtraPayment({
        type: extra.type,
        value: localizedMoneyValue(extra.valueCents),
        month: extra.month ?? '',
        startMonth: extra.startMonth ?? '',
        endMonth: extra.endMonth ?? '',
        frequency: extra.type === 'recurring' && !standardFrequencies.includes(extra.frequencyMonths)
          ? 'custom'
          : String(extra.frequencyMonths || 1),
        customFrequency: extra.type === 'recurring' && !standardFrequencies.includes(extra.frequencyMonths)
          ? extra.frequencyMonths
          : '',
        goal: extra.goal,
      }, { focus: false, schedule: false });
    });
    updateRatePeriod();
    updateCorrectionFields();
    updateExtraOrderUi();
  }

  function removeSimulationSearchParameter() {
    const url = new URL(window.location.href);
    url.searchParams.delete('sim');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function showSimulationLinkNotice(key, { invalid = false, canRestore = false } = {}) {
    if (!simulationLinkNotice || !simulationLinkMessage) return;
    simulationLinkMessage.textContent = t(key);
    simulationLinkNotice.classList.remove('d-none');
    simulationLinkNotice.classList.toggle('is-invalid-link', invalid);
    restoreSavedSimulationButton?.classList.toggle('d-none', !canRestore);
  }

  function hideSimulationLinkNotice() {
    simulationLinkNotice?.classList.add('d-none');
  }

  function leaveUrlSimulationMode({ removeParameter = true } = {}) {
    if (!urlSimulationActive) return;
    urlSimulationActive = false;
    suppressFormPersistence = false;
    if (removeParameter) removeSimulationSearchParameter();
    hideSimulationLinkNotice();
  }

  function activateUrlSimulationFromLocation() {
    if (!simulationState) return { status: 'absent' };
    const decoded = simulationState.readSimulationStateFromSearch(window.location.search);
    if (decoded.status === 'valid') {
      savedStateBeforeUrl = readStoredFormState();
      suppressFormPersistence = true;
      urlSimulationActive = true;
      applyCanonicalSimulationState(decoded.state);
      showSimulationLinkNotice('simulationLink.loaded', {
        canRestore: Boolean(savedStateBeforeUrl),
      });
    } else if (decoded.status === 'invalid') {
      showSimulationLinkNotice('simulationLink.invalid', { invalid: true });
    }
    return decoded;
  }

  function readExtraPayments(term, errors, showErrors) {
    return [...extrasList.querySelectorAll('[data-extra-card]')].map((card) => {
      const field = (name) => card.querySelector(`[data-field="${name}"]`);
      const error = (name) => card.querySelector(`[data-error="${name}"]`);
      const addError = (target, message, errorElement) => {
        if (showErrors) setFieldError(target, message, errorElement);
        errors.push(target);
      };
      const type = field('type').value;
      const valueCents = parseCurrencyToCents(field('value').value);
      const goal = field('goal').value;

      if (!Number.isFinite(valueCents) || valueCents <= 0) {
        addError(field('value'), t('validation.positiveValue'), error('value'));
      }

      if (type === 'single') {
        const month = Number(field('month').value);
        if (!Number.isInteger(month) || month < 1 || month > term) {
          addError(field('month'), t('validation.monthBetween', { term: term || 600 }), error('month'));
        }
        return { id: card.dataset.extraId, type, valueCents, goal, month };
      }

      const startMonth = Number(field('startMonth').value);
      const rawEndMonth = field('endMonth').value;
      const endMonth = rawEndMonth === '' ? null : Number(rawEndMonth);
      const frequency = field('frequency').value === 'custom' ? Number(field('customFrequency').value) : Number(field('frequency').value);

      if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > term) {
        addError(field('startMonth'), t('validation.monthBetween', { term: term || 600 }), error('startMonth'));
      }
      if (endMonth !== null && (!Number.isInteger(endMonth) || endMonth < startMonth || endMonth > term)) {
        addError(field('endMonth'), t('validation.monthBetweenStart', { term: term || 600 }), error('endMonth'));
      }
      if (!Number.isInteger(frequency) || frequency < 1) {
        const frequencyField = field('frequency').value === 'custom' ? field('customFrequency') : field('frequency');
        addError(frequencyField, t('validation.frequency'), error('customFrequency'));
      }

      return { id: card.dataset.extraId, type, valueCents, goal, startMonth, endMonth, frequency };
    });
  }

  function readConfiguration({ showErrors = true, focusOnError = true } = {}) {
    if (showErrors) clearErrors();
    const errors = [];
    const addError = (field, message, errorElement) => {
      if (showErrors) setFieldError(field, message, errorElement);
      errors.push(field);
    };
    const financedCents = parseCurrencyToCents(financedValueInput.value);
    const monthlyExtraCostCents = monthlyExtraCostInput.value === '' ? 0 : parseCurrencyToCents(monthlyExtraCostInput.value);
    const term = Number(termInput.value);
    const ratePercent = parseDecimal(interestRateInput.value);
    const correctionMode = correctionModeInput.value;
    const monthlyCorrectionRatePercent = parseDecimal(monthlyCorrectionRateInput.value);
    const monthlyCorrectionRates = parseCorrectionSeries(monthlyCorrectionSeriesInput.value);

    if (!Number.isFinite(financedCents) || financedCents <= 0) {
      addError(financedValueInput, t('validation.financedValue'), document.querySelector('#financed-value-error'));
    }
    if (!Number.isFinite(monthlyExtraCostCents) || monthlyExtraCostCents < 0) {
      addError(monthlyExtraCostInput, t('validation.monthlyExtraCost'), document.querySelector('#monthly-extra-cost-error'));
    }
    if (!Number.isInteger(term) || term < 1 || term > 600) {
      addError(termInput, t('validation.term'), document.querySelector('#term-error'));
    }
    if (!Number.isFinite(ratePercent) || ratePercent < 0) {
      addError(interestRateInput, t('validation.rate'), document.querySelector('#interest-rate-error'));
    }
    if (correctionMode === 'fixed' && (!Number.isFinite(monthlyCorrectionRatePercent) || monthlyCorrectionRatePercent < 0)) {
      addError(monthlyCorrectionRateInput, t('validation.monthlyCorrection'), document.querySelector('#monthly-correction-rate-error'));
    }
    if (correctionMode === 'custom' && (!monthlyCorrectionRates || monthlyCorrectionRates.some((rate) => rate < 0))) {
      addError(monthlyCorrectionSeriesInput, t('validation.correctionSeries'), document.querySelector('#monthly-correction-series-error'));
    }

    const extraPayments = readExtraPayments(term, errors, showErrors);
    renderMixedGoalWarning(finance.findMixedGoalMonths(extraPayments, term));

    if (errors.length > 0) {
      if (showErrors) {
        if (formAlert.classList.contains('d-none')) showGeneralError(t('validation.reviewFields'));
        if (focusOnError) {
          const focusTarget = errors.find((item) => typeof item.focus === 'function');
          if (focusTarget) focusTarget.focus();
          else formAlert.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      return null;
    }

    return {
      financedCents,
      monthlyExtraCostCents,
      term,
      system: form.elements.system.value,
      ratePercent,
      ratePeriod: ratePeriodInput.value,
      annualRateType: annualRateTypeInput.value,
      monthlyRate: finance.monthlyRateFromPercent(ratePercent, ratePeriodInput.value, annualRateTypeInput.value),
      firstDueDate: firstDueDateInput.value || null,
      correctionMode,
      monthlyCorrectionRate: correctionMode === 'fixed' ? monthlyCorrectionRatePercent / 100 : 0,
      monthlyCorrectionRates: correctionMode === 'custom' ? monthlyCorrectionRates : [],
      extraPayments,
    };
  }

  function summaryHighlightItems(stats) {
    return [
      [t('summary.initialTotalPayment'), formatCurrency(stats.initialTotalPaymentCents), 'primary'],
      [t('summary.finalTotalPayment'), formatCurrency(stats.finalTotalPaymentCents), ''],
      [t('summary.highestPayment'), formatCurrency(stats.highestPaymentCents), ''],
      [t('summary.totalPaid'), formatCurrency(stats.totalPaidCents), ''],
      [t('summary.effectiveTerm'), formatMonths(stats.effectiveTerm), ''],
      [t('summary.reducedMonths'), formatMonths(stats.reducedMonths), stats.reducedMonths > 0 ? 'positive' : ''],
      [t('summary.interestSavings'), formatCurrency(stats.interestSavingsCents), stats.interestSavingsCents > 0 ? 'positive' : ''],
      [t('summary.totalInterest'), formatCurrency(stats.totalInterestCents), ''],
    ];
  }

  function summaryDetailItems(stats) {
    return [
      [t('summary.initialPayment'), formatCurrency(stats.initialPaymentCents)],
      [t('summary.finalPayment'), formatCurrency(stats.finalPaymentCents)],
      [t('summary.averagePayment'), formatCurrency(stats.averagePaymentCents)],
      [t('summary.totalAmortized'), formatCurrency(stats.totalAmortizedCents)],
      [t('summary.totalCorrection'), formatCurrency(stats.totalCorrectionCents)],
      [t('summary.totalExtras'), formatCurrency(stats.totalExtraCents)],
      [t('summary.totalMonthlyExtraCosts'), formatCurrency(stats.totalMonthlyExtraCostsCents)],
      [t('summary.originalTerm'), formatMonths(stats.originalTerm)],
    ];
  }

  function summaryAllItems(stats) {
    return [...summaryHighlightItems(stats), ...summaryDetailItems(stats)];
  }

  function printSummaryItems(stats) {
    return summaryAllItems(stats).filter(([label]) => label !== t('summary.originalTerm'));
  }

  function renderSummary(stats) {
    if (stats.correctionAboveAmortizationMonth) {
      simulationWarning.textContent = t('results.warningCorrectionAbove', { month: stats.correctionAboveAmortizationMonth });
      simulationWarning.classList.remove('d-none');
    } else {
      simulationWarning.classList.add('d-none');
      simulationWarning.textContent = '';
    }

    const cards = summaryHighlightItems(stats);
    summaryGrid.innerHTML = cards.map(([label, value, variant]) => `<div class="col-12 col-sm-6 col-lg-4 col-xl-3"><div class="stat-card ${variant}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span></div></div>`).join('');
    summaryDetailBody.innerHTML = renderSummaryDetailRows(summaryDetailItems(stats));
    renderPrintKeyValueRows(printSummaryItems(stats), printSummaryBody, 3);
    projectionNote.classList.toggle('d-none', !(stats.totalCorrectionCents > 0 || stats.totalMonthlyExtraCostsCents > 0));
  }

  function renderSummaryDetailRows(items) {
    const rows = [];
    for (let index = 0; index < items.length; index += 2) {
      const first = items[index];
      const second = items[index + 1] || ['', ''];
      rows.push(`<tr><th scope="row">${escapeHtml(first[0])}</th><td>${escapeHtml(first[1])}</td><th scope="row">${escapeHtml(second[0])}</th><td>${escapeHtml(second[1])}</td></tr>`);
    }
    return rows.join('');
  }

  function comparisonRows(base, current) {
    const moneyRows = [
      [t('summary.totalInterest'), base.totalInterestCents, current.totalInterestCents],
      [t('summary.totalPaid'), base.totalPaidCents, current.totalPaidCents],
      [t('summary.initialPayment'), base.initialPaymentCents, current.initialPaymentCents],
      [t('summary.finalPayment'), base.finalPaymentCents, current.finalPaymentCents],
    ];
    const rows = moneyRows.map(([label, baseValue, currentValue]) => [
      label,
      formatCurrency(baseValue),
      formatCurrency(currentValue),
      formatSignedCurrency(currentValue - baseValue),
    ]);
    rows.splice(2, 0, [
      t('comparison.term'),
      formatMonths(base.effectiveTerm),
      formatMonths(current.effectiveTerm),
      formatMonths(current.effectiveTerm - base.effectiveTerm),
    ]);
    return rows;
  }

  function renderComparisonRows(rows) {
    return rows.map(([label, baseValue, currentValue, difference]) => `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(baseValue)}</td><td>${escapeHtml(currentValue)}</td><td>${escapeHtml(difference)}</td></tr>`).join('');
  }

  function renderComparison(base, current) {
    comparisonBody.innerHTML = renderComparisonRows(comparisonRows(base, current));
  }

  function destroyCharts() {
    Object.values(charts).forEach((chart) => chart.destroy());
    charts = {};
  }

  function centsToReais(cents) {
    return Math.round(cents) / 100;
  }

  function chartLabel(month) {
    return month === 0 ? t('charts.initial') : String(month);
  }

  function centsSeriesToReais(series) {
    return series.map((value) => value === null ? null : centsToReais(value));
  }

  function chartMoneyLabel(context, label = context.dataset.label) {
    const value = context.parsed.y ?? context.parsed;
    return `${label}: ${i18n.formatCurrency(Math.round(value * 100))}`;
  }

  function chartCompositionTotalLabel(items) {
    // The shared axis starts at month zero. Keep the actual payment total even
    // when a legend item is hidden, rather than summing only visible datasets.
    const month = items[0]?.dataIndex;
    const row = currentComparison?.current.installments[month - 1];
    return row ? `${t('charts.monthlyTotal')}: ${formatCurrency(row.totalPaymentCents)}` : undefined;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function printParameterItems(config) {
    const ratePeriodLabel = config.ratePeriod === 'monthly' ? t('option.rateMonthly') : t('option.rateAnnual');
    const annualRateTypeLabel = config.annualRateType === 'nominal' ? t('option.annualNominal') : t('option.annualEffective');
    const systemLabel = config.system === 'price' ? t('option.systemPrice') : t('option.systemSac');
    const correctionLabel = (() => {
      if (config.correctionMode === 'none') return t('option.correctionNone');
      if (config.correctionMode === 'fixed') {
        const monthlyPercent = config.monthlyCorrectionRate * 100;
        const annualPercent = (Math.pow(1 + config.monthlyCorrectionRate, 12) - 1) * 100;
        return t('print.correctionFixed', {
          monthly: formatRateInput(monthlyPercent),
          annual: formatRateInput(annualPercent),
        });
      }
      return t('print.correctionCustom', { count: config.monthlyCorrectionRates.length });
    })();
    const extraPaymentsLabel = config.extraPayments.length === 1 ? t('print.extraRule') : t('print.extraRules', { count: config.extraPayments.length });
    return [
      [t('form.financedValue'), formatCurrency(config.financedCents)],
      [t('form.term'), formatMonths(config.term)],
      [t('form.interestRate'), `${formatInterestRateInput(config.ratePercent)}%`],
      [t('form.ratePeriod'), ratePeriodLabel],
      ...(config.ratePeriod === 'annual' ? [[t('form.annualRateType'), annualRateTypeLabel]] : []),
      [t('form.firstDueDate'), formatDate(config.firstDueDate)],
      [t('form.system'), systemLabel],
      [t('form.monthlyExtraCost'), formatCurrency(config.monthlyExtraCostCents)],
      [t('form.correctionMode'), correctionLabel],
      [t('extras.title'), extraPaymentsLabel],
    ];
  }

  function renderPrintParameters(config) {
    const items = printParameterItems(config);
    renderPrintKeyValueRows(items, printParametersBody, 3);
  }

  function clearPrintParameters() {
    printParametersBody.innerHTML = '';
  }

  function reformatFormValuesForCurrentLanguage() {
    [financedValueInput, monthlyExtraCostInput, ...extrasList.querySelectorAll('[data-field="value"]')].forEach((input) => {
      if (!input.value) return;
      formatMoneyInput(input);
      syncMoneyDigits(input);
    });

    const interestRate = parseDecimal(interestRateInput.value);
    if (Number.isFinite(interestRate)) interestRateInput.value = formatInterestRateInput(interestRate);

    const monthlyCorrectionRate = parseDecimal(monthlyCorrectionRateInput.value);
    if (Number.isFinite(monthlyCorrectionRate)) {
      monthlyCorrectionRateInput.value = i18n.formatRateInputValue(monthlyCorrectionRate, { minimumFractionDigits: 4 });
    }

    const correctionRates = parseCorrectionSeries(monthlyCorrectionSeriesInput.value);
    if (correctionRates) {
      monthlyCorrectionSeriesInput.value = correctionRates
        .map((rate) => i18n.formatRateInputValue(rate * 100, { minimumFractionDigits: 4 })).join('\n');
    }
  }

  function handleLanguageChange() {
    const nextLanguage = languageSelect.value;
    const nextUrl = new URL(i18n.localizedUrlForLanguage(nextLanguage, 'simulator'));
    const simulationParameter = new URLSearchParams(window.location.search).get('sim');
    if (simulationParameter) nextUrl.searchParams.set('sim', simulationParameter);
    i18n.setLanguage(nextLanguage);
    if (nextUrl.href !== window.location.href) {
      window.location.assign(nextUrl.href);
      return;
    }
    applyStaticTranslations();
    reformatFormValuesForCurrentLanguage();
    updateCorrectionRateHelp();
    persistFormState();
    if (hasCalculated) performCalculation({ automatic: true });
  }

  function renderKeyValueRowCells(items, start, pairsPerRow) {
    const cells = [];
    for (let offset = 0; offset < pairsPerRow; offset += 1) {
      const item = items[start + offset] || ['', ''];
      cells.push(`<th scope="row">${escapeHtml(item[0])}</th><td>${escapeHtml(item[1])}</td>`);
    }
    return cells.join('');
  }

  function renderPrintKeyValueRows(items, target, pairsPerRow = 2) {
    const rows = [];
    for (let index = 0; index < items.length; index += pairsPerRow) {
      rows.push(`<tr>${renderKeyValueRowCells(items, index, pairsPerRow)}</tr>`);
    }
    target.innerHTML = rows.join('');
  }

  function renderKeyValueRowsHtml(items, pairsPerRow = 2) {
    const rows = [];
    for (let index = 0; index < items.length; index += pairsPerRow) {
      rows.push(`<tr>${renderKeyValueRowCells(items, index, pairsPerRow)}</tr>`);
    }
    return rows.join('');
  }

  function commonChartOptions({ stacked = false, yTitle = t('charts.valueAxis'), staticImage = false, tooltipBeforeBody } = {}) {
    return {
      responsive: !staticImage,
      maintainAspectRatio: false,
      animation: staticImage ? false : undefined,
      devicePixelRatio: staticImage ? 1 : undefined,
      events: staticImage ? [] : undefined,
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: {
          display: true,
          labels: { boxWidth: 12, boxHeight: 12 },
        },
        tooltip: staticImage
          ? { enabled: false }
          : {
            callbacks: {
              title: (items) => {
                const label = items[0]?.label;
                return label === t('charts.initial') ? t('charts.initialBalance') : t('charts.installmentTooltip', { number: label });
              },
              beforeBody: tooltipBeforeBody,
              label: chartMoneyLabel,
            },
          },
      },
      scales: {
        x: {
          stacked,
          offset: true,
          title: { display: true, text: t('charts.installmentAxis') },
          ticks: { maxTicksLimit: 12 },
          grid: { display: false },
        },
        y: {
          stacked,
          beginAtZero: true,
          title: { display: true, text: yTitle },
          ticks: { callback: (value) => i18n.formatCurrency(Math.round(value * 100)) },
        },
      },
    };
  }

  function chartOptionsForKey(key, { staticImage = false } = {}) {
    const options = {
      debt: () => commonChartOptions({ yTitle: t('charts.debtAxis'), staticImage }),
      payment: () => commonChartOptions({ yTitle: t('charts.paymentAxis'), staticImage }),
      composition: () => commonChartOptions({
        stacked: true,
        yTitle: t('charts.compositionAxis'),
        staticImage,
        tooltipBeforeBody: chartCompositionTotalLabel,
      }),
      costs: () => commonChartOptions({ yTitle: t('charts.costsAxis'), staticImage }),
    };
    return options[key]?.() || commonChartOptions({ staticImage });
  }

  function cloneChartData(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function clearChartInteraction(chart) {
    if (!chart) return;
    chart.setActiveElements?.([]);
    chart.tooltip?.setActiveElements?.([], { x: 0, y: 0 });
    chart.update('none');
  }

  function createPrintChartImages() {
    if (!window.Chart) return [];

    return PRINT_CHART_ORDER.map((key) => {
      const chart = charts[key];
      const sourceCanvas = chartCanvases[key];
      if (!chart || !sourceCanvas) return null;

      clearChartInteraction(chart);

      const printCanvas = document.createElement('canvas');
      printCanvas.width = PRINT_CHART_WIDTH;
      printCanvas.height = PRINT_CHART_HEIGHT;
      const printChart = new window.Chart(printCanvas, {
        type: chart.config.type,
        data: cloneChartData(chart.data),
        options: chartOptionsForKey(key, { staticImage: true }),
      });

      printChart.update('none');
      const image = {
        key,
        title: t(`charts.${key}Title`),
        alt: sourceCanvas.getAttribute('aria-label') || '',
        src: printCanvas.toDataURL('image/png'),
      };

      printChart.destroy();
      return image;
    }).filter(Boolean);
  }

  function renderCharts(comparison) {
    if (!window.Chart) return;
    destroyCharts();

    const prepared = chartData.build(comparison);
    const sharedLabels = prepared.months.map(chartLabel);
    const color = {
      green: '#176b3a',
      greenSoft: 'rgba(23, 107, 58, 0.12)',
      blue: '#2563eb',
      blueSoft: 'rgba(37, 99, 235, 0.12)',
      amber: '#b45309',
      red: '#b42318',
      purple: '#7c3aed',
      slate: '#475467',
      teal: '#0f766e',
    };

    charts.debt = new window.Chart(chartCanvases.debt, {
      type: 'line',
      data: {
        labels: sharedLabels,
        datasets: [
          { label: t('charts.debtWithoutExtras'), data: centsSeriesToReais(prepared.debt.base), borderColor: color.slate, backgroundColor: 'rgba(71, 84, 103, 0.08)', borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
          { label: t('charts.debtWithExtras'), data: centsSeriesToReais(prepared.debt.current), borderColor: color.green, backgroundColor: color.greenSoft, borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
        ],
      },
      options: chartOptionsForKey('debt'),
    });

    charts.payment = new window.Chart(chartCanvases.payment, {
      type: 'line',
      data: {
        labels: sharedLabels,
        datasets: [
          { label: t('charts.paymentWithoutExtras'), data: centsSeriesToReais(prepared.payment.base), borderColor: color.slate, borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
          { label: t('charts.paymentWithExtras'), data: centsSeriesToReais(prepared.payment.current), borderColor: color.green, borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
          { label: t('charts.extraPayments'), data: centsSeriesToReais(prepared.payment.extras), borderColor: color.amber, backgroundColor: 'rgba(180, 83, 9, 0.12)', borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
        ],
      },
      options: chartOptionsForKey('payment'),
    });

    charts.composition = new window.Chart(chartCanvases.composition, {
      type: 'bar',
      data: {
        labels: sharedLabels,
        datasets: [
          { label: t('charts.interest'), data: centsSeriesToReais(prepared.composition.interest), backgroundColor: color.red, stack: 'payment' },
          { label: t('charts.regularAmortization'), data: centsSeriesToReais(prepared.composition.regularAmortization), backgroundColor: color.green, stack: 'payment' },
          { label: t('charts.extraAmortization'), data: centsSeriesToReais(prepared.composition.extraAmortization), backgroundColor: color.amber, stack: 'payment' },
          { label: t('charts.monthlyExtraCosts'), data: centsSeriesToReais(prepared.composition.monthlyExtraCosts), backgroundColor: color.blue, stack: 'payment' },
        ],
      },
      options: chartOptionsForKey('composition'),
    });

    charts.costs = new window.Chart(chartCanvases.costs, {
      type: 'line',
      data: {
        labels: sharedLabels,
        datasets: [
          { label: t('charts.accumulatedInterest'), data: centsSeriesToReais(prepared.costs.interest), borderColor: color.red, borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
          { label: t('charts.accumulatedCorrection'), data: centsSeriesToReais(prepared.costs.correction), borderColor: color.purple, borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
          { label: t('charts.accumulatedExtraCosts'), data: centsSeriesToReais(prepared.costs.monthlyExtraCosts), borderColor: color.blue, borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18 },
          { label: t('charts.accumulatedTotalPaid'), data: centsSeriesToReais(prepared.costs.totalPaid), borderColor: color.teal, backgroundColor: 'rgba(15, 118, 110, 0.1)', borderWidth: 2, pointRadius: 0, pointHitRadius: 8, tension: 0.18, fill: true },
        ],
      },
      options: chartOptionsForKey('costs'),
    });
  }

  async function renderPendingChartsWhenReady() {
    if (!pendingChartComparison) return;

    const renderVersion = chartRenderVersion;
    const comparison = pendingChartComparison;
    setChartStatus('loading');

    try {
      await loadChartJs();
    } catch (error) {
      if (renderVersion === chartRenderVersion) setChartStatus('error');
      return;
    }

    if (renderVersion !== chartRenderVersion || comparison !== pendingChartComparison) return;
    if (latestRenderedChartVersion === renderVersion) {
      setChartStatus('idle');
      return;
    }

    try {
      renderCharts(comparison);
      latestRenderedChartVersion = renderVersion;
      setChartStatus('idle');
    } catch (error) {
      destroyCharts();
      if (renderVersion === chartRenderVersion) setChartStatus('error');
    }
  }

  function observeChartsWhenNeeded() {
    if (chartsRequested || chartObserver || !chartSection) return;

    if (!('IntersectionObserver' in window)) {
      chartsRequested = true;
      renderPendingChartsWhenReady();
      return;
    }

    chartObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) return;
      chartsRequested = true;
      disconnectChartObserver();
      renderPendingChartsWhenReady();
    }, {
      root: null,
      rootMargin: CHART_PRELOAD_ROOT_MARGIN,
      threshold: 0,
    });

    chartObserver.observe(chartSection);
  }

  function requestChartRender(comparison) {
    pendingChartComparison = comparison;
    chartRenderVersion += 1;

    if (window.Chart || chartsRequested) {
      chartsRequested = true;
      renderPendingChartsWhenReady();
      return;
    }

    observeChartsWhenNeeded();
  }

  function retryChartRender() {
    if (!pendingChartComparison && currentComparison) {
      pendingChartComparison = currentComparison;
      chartRenderVersion += 1;
    }
    if (!pendingChartComparison) return;
    chartsRequested = true;
    disconnectChartObserver();
    renderPendingChartsWhenReady();
  }

  async function ensureChartsForCurrentComparison() {
    if (!currentComparison) return false;

    pendingChartComparison = currentComparison;
    chartRenderVersion += 1;
    chartsRequested = true;
    disconnectChartObserver();
    setChartStatus('loading');

    try {
      await loadChartJs();
    } catch (error) {
      setChartStatus('error');
      return false;
    }

    if (!currentComparison || !pendingChartComparison) return false;

    try {
      renderCharts(currentComparison);
      latestRenderedChartVersion = chartRenderVersion;
      setChartStatus('idle');
      return true;
    } catch (error) {
      destroyCharts();
      setChartStatus('error');
      return false;
    }
  }

  function waitForPrintLayout() {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(resolve);
      });
    });
  }

  function filteredRows() {
    return installmentFilter.value === 'extras' ? simulatedRows.filter((row) => row.extraPaymentCents > 0) : simulatedRows;
  }

  function extraGoalLabel(goal) {
    if (goal === 'term') return t('installments.goalTermShort');
    if (goal === 'payment') return t('installments.goalPaymentShort');
    if (goal === 'mixed') return t('installments.goalMixedShort');
    return '';
  }

  function installmentApplicationItems(row) {
    const applications = Array.isArray(row.extraApplications) ? row.extraApplications : [];
    const source = applications.length > 0
      ? applications
      : row.extraGoal && row.extraPaymentCents > 0
        ? [{
          goal: row.extraGoal,
          requestedCents: row.extraPaymentCents,
          appliedCents: row.extraPaymentCents,
        }]
        : [];
    return source.map((application, index) => {
      const appliedCents = Number.isFinite(application.appliedCents) ? Math.max(0, Math.round(application.appliedCents)) : 0;
      const requestedCents = Number.isFinite(application.requestedCents)
        ? Math.max(0, Math.round(application.requestedCents))
        : appliedCents;
      const goal = ['term', 'payment', 'mixed'].includes(application.goal) ? application.goal : 'mixed';
      return {
        order: index + 1,
        goal,
        goalLabel: extraGoalLabel(goal),
        requestedCents,
        appliedCents,
      };
    });
  }

  function installmentApplicationText(item) {
    const params = {
      goal: item.goalLabel,
      applied: formatCurrency(item.appliedCents),
      requested: formatCurrency(item.requestedCents),
    };
    return t(
      item.requestedCents === item.appliedCents
        ? 'installments.applicationValue'
        : 'installments.applicationRequestedValue',
      params,
    );
  }

  function installmentApplicationsText(row) {
    return installmentApplicationItems(row)
      .map((item) => `${item.order}. ${installmentApplicationText(item)}`)
      .join(' | ');
  }

  function installmentApplicationsRaw(row) {
    return installmentApplicationItems(row)
      .map((item) => `${item.goal}:${rawCurrencyValue(item.appliedCents)}`)
      .join('|');
  }

  function installmentApplicationsHtml(row) {
    const items = installmentApplicationItems(row);
    if (items.length === 0) return '';
    return `<ol class="extra-applications-list">${items.map((item) => `<li>${escapeHtml(installmentApplicationText(item))}</li>`).join('')}</ol>`;
  }

  function renderInstallments() {
    const rows = filteredRows();
    const pageSize = pageSizeSelect.value === 'all' ? Math.max(1, rows.length) : Number(pageSizeSelect.value);
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    currentPage = Math.min(Math.max(1, currentPage), totalPages);
    const start = (currentPage - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);

    if (pageRows.length === 0) {
      installmentsBody.innerHTML = `<tr><td colspan="14" class="text-center text-secondary py-4">${t('installments.noRows')}</td></tr>`;
    } else {
      installmentsBody.innerHTML = pageRows.map((row) => {
        return `<tr class="${row.extraPaymentCents > 0 ? 'has-extra' : ''}" data-installment="${row.number}"><th scope="row">${row.number}</th><td>${formatDate(row.dueDate)}</td><td>${formatCurrency(row.openingBalanceCents)}</td><td>${formatPercent(row.correctionRate)}</td><td>${formatCurrency(row.correctionCents)}</td><td>${formatCurrency(row.correctedBalanceCents)}</td><td>${formatCurrency(row.interestCents)}</td><td>${formatCurrency(row.regularAmortizationCents)}</td><td>${formatCurrency(row.regularPaymentCents)}</td><td>${formatCurrency(row.extraPaymentCents)}</td><td>${formatCurrency(row.monthlyExtraCostCents)}</td><td><strong>${formatCurrency(row.totalPaymentCents)}</strong></td><td>${formatCurrency(row.closingBalanceCents)}</td><td>${installmentApplicationsHtml(row)}</td></tr>`;
      }).join('');
    }

    const shownStart = rows.length ? start + 1 : 0;
    const shownEnd = Math.min(start + pageRows.length, rows.length);
    pageStatus.textContent = t('installments.pageStatus', { start: shownStart, end: shownEnd, total: rows.length });
    previousPage.disabled = currentPage === 1;
    nextPage.disabled = currentPage === totalPages;
  }

  function installmentFormattedCsvRow(row) {
    return [
      row.number,
      formatDate(row.dueDate),
      formatCurrency(row.openingBalanceCents),
      formatPercent(row.correctionRate),
      formatCurrency(row.correctionCents),
      formatCurrency(row.correctedBalanceCents),
      formatCurrency(row.interestCents),
      formatCurrency(row.regularAmortizationCents),
      formatCurrency(row.regularPaymentCents),
      formatCurrency(row.extraPaymentCents),
      formatCurrency(row.monthlyExtraCostCents),
      formatCurrency(row.totalPaymentCents),
      formatCurrency(row.closingBalanceCents),
      installmentApplicationsText(row),
    ];
  }

  function rawCurrencyValue(cents) {
    return (Math.round(cents || 0) / 100).toFixed(2);
  }

  function rawRateValue(rate) {
    const value = Number(rate || 0).toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
    return value || '0';
  }

  function installmentRawCsvRow(row) {
    return [
      row.number,
      row.dueDate || '',
      rawCurrencyValue(row.openingBalanceCents),
      rawRateValue(row.correctionRate),
      rawCurrencyValue(row.correctionCents),
      rawCurrencyValue(row.correctedBalanceCents),
      rawCurrencyValue(row.interestCents),
      rawCurrencyValue(row.regularAmortizationCents),
      rawCurrencyValue(row.regularPaymentCents),
      rawCurrencyValue(row.extraPaymentCents),
      rawCurrencyValue(row.monthlyExtraCostCents),
      rawCurrencyValue(row.totalPaymentCents),
      rawCurrencyValue(row.closingBalanceCents),
      installmentApplicationsRaw(row),
    ];
  }

  function escapeCsvCell(value) {
    const text = String(value ?? '');
    const escaped = text.replace(/"/g, '""');
    return /[;"\r\n]/.test(escaped) ? `"${escaped}"` : escaped;
  }

  function csvLine(values) {
    return values.map(escapeCsvCell).join(';');
  }

  function buildInstallmentsCsv(rows, mode = 'formatted') {
    const header = installmentColumnKeys().map((key) => t(key));
    const rowBuilder = mode === 'raw' ? installmentRawCsvRow : installmentFormattedCsvRow;
    const lines = [
      csvLine(header),
      ...rows.map((row) => csvLine(rowBuilder(row))),
    ];
    return `\uFEFF${lines.join('\r\n')}\r\n`;
  }

  function currentDateStamp() {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  function downloadCsv(fileName, content) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    try {
      document.body.appendChild(link);
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 0);
    }
  }

  function csvFileName(mode) {
    const suffix = mode === 'raw' ? 'valores' : 'formatado';
    return `mapa-das-parcelas-parcelas-${suffix}-${currentDateStamp()}.csv`;
  }

  function exportInstallmentsToCsv(mode = 'formatted') {
    if (!hasCalculated || !currentComparison?.current?.installments?.length || !exportCsvButton) return;
    exportCsvButton.disabled = true;
    exportCsvButton.setAttribute('aria-busy', 'true');
    try {
      const exportMode = mode === 'raw' ? 'raw' : 'formatted';
      const csv = buildInstallmentsCsv(currentComparison.current.installments, exportMode);
      downloadCsv(csvFileName(exportMode), csv);
    } catch (error) {
      showGeneralError(t('results.exportCsvError'));
    } finally {
      exportCsvButton.disabled = !hasCalculated;
      exportCsvButton.removeAttribute('aria-busy');
    }
  }

  function installmentRowHtml(row) {
    const cells = [
      row.number,
      formatDate(row.dueDate),
      formatCurrency(row.openingBalanceCents),
      formatPercent(row.correctionRate),
      formatCurrency(row.correctionCents),
      formatCurrency(row.correctedBalanceCents),
      formatCurrency(row.interestCents),
      formatCurrency(row.regularAmortizationCents),
      formatCurrency(row.regularPaymentCents),
      formatCurrency(row.extraPaymentCents),
      formatCurrency(row.monthlyExtraCostCents),
      formatCurrency(row.totalPaymentCents),
      formatCurrency(row.closingBalanceCents),
    ];
    return `<tr class="${row.extraPaymentCents > 0 ? 'has-extra' : ''}"><th scope="row">${escapeHtml(cells[0])}</th>${cells.slice(1).map((cell, index) => (index === 10 ? `<td><strong>${escapeHtml(cell)}</strong></td>` : `<td>${escapeHtml(cell)}</td>`)).join('')}<td>${installmentApplicationsHtml(row)}</td></tr>`;
  }

  function installmentHeaderHtml() {
    return installmentColumnKeys().map((key) => {
      const title = key === 'installments.col.regularAmortization' ? ` title="${escapeHtml(t('installments.regularAmortizationTitle'))}"` : '';
      return `<th scope="col"${title}>${escapeHtml(t(key))}</th>`;
    }).join('');
  }

  function printSectionHtml({ kicker, title, body, className = 'surface-card mb-4' }) {
    return `
      <section class="${className}">
        <div class="section-heading">
          <div>
            ${kicker ? `<span class="section-kicker">${escapeHtml(kicker)}</span>` : ''}
            <h2>${escapeHtml(title)}</h2>
          </div>
        </div>
        ${body}
      </section>
    `;
  }

  function printChartsHtml(images) {
    if (images.length === 0) return '';
    const panels = images.map((image) => `
      <div class="chart-panel">
        <h3>${escapeHtml(image.title)}</h3>
        <img class="print-chart-image" src="${image.src}" alt="${escapeHtml(image.alt)}" width="${PRINT_CHART_WIDTH}" height="${PRINT_CHART_HEIGHT}">
      </div>
    `).join('');
    return printSectionHtml({
      kicker: '',
      title: t('charts.title'),
      className: 'surface-card chart-section mb-4',
      body: `<div class="print-charts-grid">${panels}</div>`,
    });
  }

  function comparisonTableHtml(comparison) {
    const headers = ['comparison.indicator', 'comparison.withoutExtras', 'comparison.withExtras', 'comparison.difference']
      .map((key) => `<th scope="col">${escapeHtml(t(key))}</th>`)
      .join('');
    return `
      <div class="table-responsive">
        <table class="table comparison-table align-middle mb-0">
          <thead><tr>${headers}</tr></thead>
          <tbody>${renderComparisonRows(comparisonRows(comparison.base.stats, comparison.current.stats))}</tbody>
        </table>
      </div>
    `;
  }

  function installmentsTableHtml(rows) {
    return `
      <div class="installments-table-wrap">
        <table class="table installments-table align-middle mb-0">
          <thead>
            <tr class="print-table-brand-row">
              <th colspan="14" scope="colgroup">
                <span class="print-table-brand">
                  <img src="${escapeHtml(LOGO_URL)}" alt="" class="print-table-brand-logo">
                  <span>${escapeHtml(t('print.brandTitle'))}</span>
                </span>
              </th>
            </tr>
            <tr class="print-table-title-row">
              <th colspan="14" scope="colgroup">
                <span class="print-table-title">${escapeHtml(t('installments.title'))}</span>
              </th>
            </tr>
            <tr>${installmentHeaderHtml()}</tr>
          </thead>
          <tbody>${rows.map(installmentRowHtml).join('')}</tbody>
        </table>
      </div>
    `;
  }

  function buildPrintReportHtml(comparison, config, chartImages) {
    const stats = comparison.current.stats;
    const projectionNoteHtml = stats.totalCorrectionCents > 0 || stats.totalMonthlyExtraCostsCents > 0
      ? `<p class="text-secondary small mt-3 mb-0">${escapeHtml(t('results.projectionNote'))}</p>`
      : '';
    return `
      <section class="print-report-header" aria-label="${escapeHtml(t('print.reportHeaderLabel'))}">
        <img src="${escapeHtml(LOGO_URL)}" alt="Logo" class="print-report-logo">
        <div><h2>${escapeHtml(t('print.brandTitle'))}</h2></div>
      </section>

      <aside class="estimate-notice print-legal-notice" aria-label="${escapeHtml(t('print.legalNoticeAria'))}">
        ${escapeHtml(t('print.legalNoticeText'))}
      </aside>

      ${printSectionHtml({
        kicker: '',
        title: t('print.parametersTitle'),
        body: `<table class="table print-parameters-table mb-0"><tbody>${renderKeyValueRowsHtml(printParameterItems(config), 3)}</tbody></table>`,
      })}

      ${printSectionHtml({
        kicker: '',
        title: t('results.title'),
        body: `<table class="table print-summary-table mb-0"><tbody>${renderKeyValueRowsHtml(printSummaryItems(stats), 3)}</tbody></table>${projectionNoteHtml}`,
      })}

      ${printChartsHtml(chartImages)}

      ${printSectionHtml({
        kicker: '',
        title: t('comparison.title'),
        body: comparisonTableHtml(comparison),
      })}

      ${printSectionHtml({
        kicker: '',
        title: t('installments.title'),
        className: 'surface-card installments-section mb-4',
        body: installmentsTableHtml(comparison.current.installments),
      })}

      <aside class="estimate-notice" aria-label="${escapeHtml(t('notice.aria'))}">
        <strong>${escapeHtml(t('notice.strong'))}</strong> ${escapeHtml(t('notice.text'))}
      </aside>
    `;
  }

  function clearPrintReport() {
    window.clearTimeout(printCleanupTimer);
    printCleanupTimer = null;
    if (printReportRoot) {
      printReportRoot.innerHTML = '';
      printReportRoot.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('is-printing-report');
    isPreparingPrint = false;
    exportPdfButton.disabled = !hasCalculated;
    exportPdfButton.removeAttribute('aria-busy');
  }

  function schedulePrintReportCleanup() {
    window.clearTimeout(printCleanupTimer);
    printCleanupTimer = window.setTimeout(clearPrintReport, PRINT_REPORT_CLEANUP_DELAY_MS);
  }

  async function preparePrintReport() {
    if (!hasCalculated || !currentComparison || !currentConfig || currentComparison.current.installments.length === 0 || !printReportRoot) return false;
    window.clearTimeout(printCleanupTimer);
    printCleanupTimer = null;
    if (!await ensureChartsForCurrentComparison()) return false;
    const comparison = currentComparison;
    const config = currentConfig;
    const chartImages = createPrintChartImages();
    printReportRoot.innerHTML = buildPrintReportHtml(comparison, config, chartImages);
    printReportRoot.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-printing-report');
    await waitForPrintLayout();
    return true;
  }

  function restorePrintReport() {
    isPreparingPrint = false;
    exportPdfButton.disabled = !hasCalculated;
    exportPdfButton.removeAttribute('aria-busy');
    schedulePrintReportCleanup();
  }

  async function exportResultsToPdf() {
    if (isPreparingPrint) return;
    isPreparingPrint = true;
    exportPdfButton.disabled = true;
    exportPdfButton.setAttribute('aria-busy', 'true');
    try {
      if (!await preparePrintReport()) {
        clearPrintReport();
        return;
      }
      window.print();
      restorePrintReport();
    } catch (error) {
      clearPrintReport();
      setChartStatus('error');
    }
  }

  function hideSimulation() {
    clearPrintReport();
    results.classList.add('d-none');
    tableContent.classList.add('d-none');
    tableEmpty.classList.remove('d-none');
    exportPdfButton.disabled = true;
    if (exportCsvButton) exportCsvButton.disabled = true;
    tableEmpty.textContent = hasCalculated
      ? t('installments.emptyStale')
      : t('installments.emptyPrompt');
    simulatedRows = [];
    currentComparison = null;
    currentConfig = null;
    pendingChartComparison = null;
    chartRenderVersion += 1;
    latestRenderedChartVersion = 0;
    setChartStatus('idle');
    clearPrintParameters();
    printSummaryBody.innerHTML = '';
    destroyCharts();
  }

  function showSimulation(comparison, { scrollToResults = false } = {}, config = null) {
    clearPrintReport();
    currentComparison = comparison;
    currentConfig = config;
    if (config) renderPrintParameters(config);
    renderSummary(comparison.current.stats);
    renderComparison(comparison.base.stats, comparison.current.stats);
    simulatedRows = comparison.current.installments;
    if (!hasCalculated) {
      currentPage = 1;
      installmentFilter.value = 'all';
    }
    renderInstallments();
    results.classList.remove('d-none');
    tableEmpty.classList.add('d-none');
    tableContent.classList.remove('d-none');
    hasCalculated = true;
    exportPdfButton.disabled = false;
    if (exportCsvButton) exportCsvButton.disabled = false;
    requestChartRender(comparison);
    if (scrollToResults) results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function performCalculation({ automatic = false } = {}) {
    window.clearTimeout(autoCalculationTimer);
    autoCalculationTimer = null;
    const config = readConfiguration({ showErrors: true, focusOnError: !automatic });
    if (!config) {
      if (automatic) hideSimulation();
      return;
    }
    try {
      showSimulation(finance.simulateComparison(config), { scrollToResults: !automatic }, config);
    } catch (error) {
      if (automatic) {
        hideSimulation();
        return;
      }
      showGeneralError(t('validation.calculationFailed'));
      formAlert.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function scheduleAutomaticCalculation() {
    persistFormState();
    window.clearTimeout(autoCalculationTimer);
    autoCalculationTimer = window.setTimeout(() => performCalculation({ automatic: true }), 300);
  }

  function bcbCreditType(data = currentBcbCreditRates) {
    return data?.creditTypes?.[selectedBcbCreditType] || null;
  }

  function bcbModalities(data = currentBcbCreditRates) {
    return bcbCreditType(data)?.modalities || [];
  }

  function bcbCurrentReferencePeriod(data = currentBcbCreditRates) {
    return bcbCreditType(data)?.referencePeriod || data?.referencePeriod || '';
  }

  function updateBcbCreditTypeButtons() {
    [
      ['realEstate', bcbCreditRealEstateButton],
      ['vehicle', bcbCreditVehicleButton],
    ].forEach(([creditType, button]) => {
      if (!button) return;
      const active = selectedBcbCreditType === creditType;
      button.classList.toggle('active', active);
      button.classList.toggle('btn-outline-primary', active);
      button.classList.toggle('btn-outline-secondary', !active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function setBcbCreditType(creditType, { render = true } = {}) {
    selectedBcbCreditType = creditType === 'vehicle' ? 'vehicle' : 'realEstate';
    updateBcbCreditTypeButtons();
    if (render) renderBcbRatesModal();
  }

  function allBcbRateRows() {
    const creditType = bcbCreditType();
    const referencePeriod = bcbCurrentReferencePeriod();
    return bcbModalities()
      .flatMap((modality) => modality.institutions.map((institution) => ({
        ...institution,
        creditTypeKey: creditType?.key || selectedBcbCreditType,
        modalityKey: modality.key,
        referencePeriod,
      })))
      .sort((left, right) => (
        left.monthlyRatePercent - right.monthlyRatePercent
        || left.annualRatePercent - right.annualRatePercent
        || left.institution.localeCompare(right.institution, i18n.getLocale())
        || bcbModalityLabel(left.modalityKey).localeCompare(bcbModalityLabel(right.modalityKey), i18n.getLocale())
      ));
  }

  function bcbModalStatus(message, variant = 'muted') {
    if (!bcbRatesStatus) return;
    bcbRatesStatus.textContent = message;
    bcbRatesStatus.classList.toggle('text-danger', variant === 'error');
    bcbRatesStatus.classList.toggle('text-secondary', variant !== 'error');
  }

  function renderBcbRatesModal() {
    if (!bcbRatesBody || !bcbRatesStatus) return;
    if (!currentBcbCreditRates) {
      currentBcbModalRows = [];
      bcbRatesBody.innerHTML = '';
      bcbModalStatus(t('bcb.loading'));
      return;
    }

    const query = normalizeSearchText(bcbInstitutionFilter?.value);
    currentBcbModalRows = allBcbRateRows().filter((institution) => (
      !query || normalizeSearchText(institution.institution).includes(query)
    ));

    if (currentBcbModalRows.length === 0) {
      bcbRatesBody.innerHTML = '';
      bcbModalStatus(t('bcb.empty'));
      return;
    }

    bcbModalStatus(t('bcb.loaded', {
      count: currentBcbModalRows.length,
      period: formatReferencePeriod(bcbCurrentReferencePeriod()),
    }));
    bcbRatesBody.innerHTML = currentBcbModalRows.map((institution, index) => `
      <tr>
        <th scope="row">${escapeHtml(institution.institution)}</th>
        <td>${escapeHtml(bcbModalityLabel(institution.modalityKey))}</td>
        <td>${escapeHtml(`${formatRateInput(institution.annualRatePercent)}%`)}</td>
        <td>${escapeHtml(formatReferencePeriod(institution.referencePeriod))}</td>
        <td><button class="btn btn-sm btn-outline-primary" type="button" data-bcb-rate-index="${index}">${escapeHtml(t('bcb.useRate'))}</button></td>
      </tr>
    `).join('');
  }

  async function openBcbRatesModal() {
    setBcbCreditType('realEstate', { render: false });
    bcbModalStatus(t('bcb.loading'));
    if (bcbRatesBody) bcbRatesBody.innerHTML = '';
    try {
      await loadBcbCreditRatesData();
      renderBcbRatesModal();
    } catch (error) {
      currentBcbCreditRates = null;
      currentBcbCreditRatesExpiresAt = '';
      currentBcbModalRows = [];
      if (bcbRatesBody) bcbRatesBody.innerHTML = '';
      bcbModalStatus(t('bcb.failure'), 'error');
    }
  }

  function selectBcbRate(index) {
    const institution = currentBcbModalRows[index];
    if (!institution || !currentBcbCreditRates) return;
    applyBcbRateToInterestField({
      type: 'selected',
      institution: institution.institution,
      creditTypeKey: institution.creditTypeKey,
      modalityKey: institution.modalityKey,
      monthlyRatePercent: institution.monthlyRatePercent,
      annualRatePercent: institution.annualRatePercent,
      referencePeriod: institution.referencePeriod,
    });
    window.bootstrap?.Modal?.getInstance(bcbRatesModal)?.hide();
    scheduleAutomaticCalculation();
  }

  async function applyDefaultBcbInterestRate({ schedule = true, persist = true } = {}) {
    try {
      const data = await loadBcbCreditRatesData();
      const defaultRate = data.defaultInterestRate;
      applyBcbRateToInterestField({
        type: 'default',
        monthlyRatePercent: defaultRate.monthlyRatePercent,
        annualRatePercent: defaultRate.annualEquivalentRatePercent,
        institutionCount: defaultRate.institutionCount,
        referencePeriod: defaultRate.referencePeriod || data.referencePeriod,
      });
      if (schedule) scheduleAutomaticCalculation();
      else if (persist) persistFormState();
      return true;
    } catch (error) {
      interestRateInput.value = '';
      currentBcbRateReference = null;
      if (interestRateReferenceHelp) interestRateReferenceHelp.textContent = t('bcb.failure');
      return false;
    }
  }

  async function applyLatestTrRate({ schedule = true, updateButton = true, persist = true } = {}) {
    const originalText = useLatestTrButton.textContent;
    if (updateButton) {
      useLatestTrButton.disabled = true;
      useLatestTrButton.textContent = t('tr.loading');
    }

    const cachedTr = readTrCache();
    if (cachedTr) {
      applyTrReferenceToCorrectionField(cachedTr.reference, cachedTr.generatedAt);
      if (schedule) scheduleAutomaticCalculation();
      else if (persist) persistFormState();
      if (updateButton) {
        useLatestTrButton.disabled = false;
        useLatestTrButton.textContent = originalText || t('form.useTr12m');
      }
      return true;
    }

    try {
      const response = await fetch(TR_DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!validateTrData(data)) throw new Error(t('tr.invalidJson'));
      const reference = highestRecentTrRate(data.rates, 12);

      writeTrCache({ reference, generatedAt: data.generatedAt, sourceUrl: data.sourceUrl });
      applyTrReferenceToCorrectionField(reference, data.generatedAt);
      if (schedule) scheduleAutomaticCalculation();
      else if (persist) persistFormState();
      return true;
    } catch (error) {
      monthlyCorrectionRateHelp.textContent = t('tr.failure');
      return false;
    } finally {
      if (updateButton) {
        useLatestTrButton.disabled = false;
        useLatestTrButton.textContent = originalText || t('form.useTr12m');
      }
    }
  }

  async function resetFormState() {
    leaveUrlSimulationMode();
    window.clearTimeout(autoCalculationTimer);
    autoCalculationTimer = null;
    clearPersistedFormState();
    clearErrors();

    setDefaultSimulationValues();
    termInput.value = '360';
    interestRateInput.value = '';
    clearInterestRateReferenceHelp();
    ratePeriodInput.value = 'annual';
    annualRateTypeInput.value = 'effective';
    setFirstDueDateToToday();
    correctionModeInput.value = 'fixed';
    monthlyCorrectionRateInput.value = '';
    monthlyCorrectionSeriesInput.value = '';
    form.elements.system.value = 'sac';

    extrasList.innerHTML = '';
    extraSequence = 0;
    simulatedRows = [];
    currentPage = 1;
    hasCalculated = false;
    exportPdfButton.disabled = true;
    if (exportCsvButton) exportCsvButton.disabled = true;
    installmentFilter.value = 'all';
    goToInstallment.value = '';
    pageSizeSelect.value = '12';

    updateRatePeriod();
    updateCorrectionFields();
    updateExtraOrderUi();
    hideSimulation();

    const [trLoaded, bcbLoaded] = await Promise.all([
      applyLatestTrRate({ schedule: false, updateButton: false, persist: false }),
      applyDefaultBcbInterestRate({ schedule: false, persist: false }),
    ]);
    if (trLoaded && bcbLoaded) performCalculation({ automatic: true });
    clearPersistedFormState();
  }

  document.querySelector('#add-extra').addEventListener('click', () => {
    leaveUrlSimulationMode();
    addExtraPayment();
  });
  privacyNoticeDismissButton?.addEventListener('click', dismissPrivacyNotice);
  dismissSimulationLinkNoticeButton?.addEventListener('click', hideSimulationLinkNotice);
  restoreSavedSimulationButton?.addEventListener('click', () => {
    if (!savedStateBeforeUrl) return;
    suppressFormPersistence = true;
    applyStoredFormState(savedStateBeforeUrl);
    removeSimulationSearchParameter();
    urlSimulationActive = false;
    suppressFormPersistence = false;
    hideSimulationLinkNotice();
    reformatFormValuesForCurrentLanguage();
    updateRatePeriod();
    updateCorrectionFields();
    updateExtraOrderUi();
    const restoredCards = extrasList.querySelectorAll('[data-extra-card]');
    const restoredFocusTarget = restoredCards[0]?.querySelector('[data-field="value"]') || financedValueInput;
    restoredFocusTarget?.focus();
    announceExtraOrder('extras.restoredAnnouncement', { count: restoredCards.length });
    scheduleAutomaticCalculation();
  });
  languageSelect.addEventListener('change', handleLanguageChange);
  resetFormButton.addEventListener('click', resetFormState);
  exportPdfButton.addEventListener('click', exportResultsToPdf);
  document.querySelectorAll('[data-csv-mode]').forEach((button) => {
    button.addEventListener('click', () => exportInstallmentsToCsv(button.dataset.csvMode));
  });
  chartStatus?.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="retry-charts"]')) retryChartRender();
  });
  window.addEventListener('afterprint', restorePrintReport);
  useLatestTrButton.addEventListener('click', () => applyLatestTrRate());
  bcbRatesModal?.addEventListener('show.bs.modal', openBcbRatesModal);
  bcbCreditRealEstateButton?.addEventListener('click', () => setBcbCreditType('realEstate'));
  bcbCreditVehicleButton?.addEventListener('click', () => setBcbCreditType('vehicle'));
  bcbInstitutionFilter?.addEventListener('input', renderBcbRatesModal);
  bcbRatesBody?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-bcb-rate-index]');
    if (!button) return;
    selectBcbRate(Number(button.dataset.bcbRateIndex));
  });
  ratePeriodInput.addEventListener('change', updateRatePeriod);
  annualRateTypeInput.addEventListener('change', updateAnnualRateTypeHelp);
  correctionModeInput.addEventListener('change', updateCorrectionFields);
  financedValueInput.addEventListener('blur', () => formatMoneyInput(financedValueInput));
  monthlyExtraCostInput.addEventListener('blur', () => formatMoneyInput(monthlyExtraCostInput));

  form.addEventListener('beforeinput', (event) => {
    if (!event.target.matches('#financed-value, #monthly-extra-cost, [data-field="value"]')) return;
    event.target.dataset.replaceMoneyDigits = String(
      event.target.selectionStart === 0 && event.target.selectionEnd === event.target.value.length,
    );
  });

  form.addEventListener('input', (event) => {
    leaveUrlSimulationMode();
    if (event.target.matches('#financed-value, #monthly-extra-cost, [data-field="value"]')) formatMoneyWhileTyping(event.target, event);
    if (event.target === interestRateInput) clearInterestRateReferenceHelp();
    if (event.target === monthlyCorrectionRateInput) updateCorrectionRateHelp();
    scheduleAutomaticCalculation();
  });

  form.addEventListener('change', (event) => {
    leaveUrlSimulationMode();
    if ([interestRateInput, ratePeriodInput, annualRateTypeInput].includes(event.target)) clearInterestRateReferenceHelp();
    scheduleAutomaticCalculation();
  });

  document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((element) => {
    window.bootstrap?.Tooltip?.getOrCreateInstance(element);
  });

  extrasList.addEventListener('click', (event) => {
    const actionButton = event.target.closest('[data-action]');
    const card = actionButton?.closest('[data-extra-card]');
    if (!actionButton || !card) return;
    const action = actionButton.dataset.action;
    if (!['move-extra-up', 'move-extra-down', 'remove-extra'].includes(action)) return;
    leaveUrlSimulationMode();

    const cards = [...extrasList.querySelectorAll('[data-extra-card]')];
    const previousPosition = cards.indexOf(card) + 1;
    if (action === 'remove-extra') {
      const focusCard = card.nextElementSibling || card.previousElementSibling;
      card.remove();
      updateExtraOrderUi();
      announceExtraOrder('extras.removedAnnouncement', { number: previousPosition });
      const focusTarget = focusCard?.querySelector('[data-field="value"]') || document.querySelector('#add-extra');
      focusTarget?.focus();
      scheduleAutomaticCalculation();
      return;
    }

    if (action === 'move-extra-up' && card.previousElementSibling) {
      card.previousElementSibling.before(card);
    } else if (action === 'move-extra-down' && card.nextElementSibling) {
      card.nextElementSibling.after(card);
    } else {
      return;
    }
    updateExtraOrderUi();
    const nextPosition = [...extrasList.querySelectorAll('[data-extra-card]')].indexOf(card) + 1;
    announceExtraOrder('extras.movedAnnouncement', { number: nextPosition });
    const sameControl = card.querySelector(`[data-action="${action}"]`);
    const oppositeAction = action === 'move-extra-up' ? 'move-extra-down' : 'move-extra-up';
    const oppositeControl = card.querySelector(`[data-action="${oppositeAction}"]`);
    const focusTarget = sameControl && !sameControl.disabled
      ? sameControl
      : oppositeControl && !oppositeControl.disabled
        ? oppositeControl
        : card.querySelector('[data-action="remove-extra"]');
    focusTarget?.focus();
    scheduleAutomaticCalculation();
  });

  extrasList.addEventListener('change', (event) => {
    const card = event.target.closest('[data-extra-card]');
    if (card && ['type', 'frequency'].includes(event.target.dataset.field)) updateExtraVisibility(card);
  });

  extrasList.addEventListener('focusout', (event) => {
    if (event.target.dataset.field === 'value') formatMoneyInput(event.target);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    performCalculation({ automatic: false });
  });

  installmentFilter.addEventListener('change', () => { currentPage = 1; renderInstallments(); });
  pageSizeSelect.addEventListener('change', () => { currentPage = 1; renderInstallments(); });
  previousPage.addEventListener('click', () => { currentPage -= 1; renderInstallments(); });
  nextPage.addEventListener('click', () => { currentPage += 1; renderInstallments(); });
  document.querySelector('#go-button').addEventListener('click', () => {
    const installment = Number(goToInstallment.value);
    if (!Number.isInteger(installment) || installment < 1 || installment > simulatedRows.length) {
      goToInstallment.classList.add('is-invalid');
      goToInstallment.focus();
      return;
    }
    goToInstallment.classList.remove('is-invalid');
    installmentFilter.value = 'all';
    const pageSize = pageSizeSelect.value === 'all' ? simulatedRows.length : Number(pageSizeSelect.value);
    currentPage = Math.ceil(installment / pageSize);
    renderInstallments();
    const row = installmentsBody.querySelector(`[data-installment="${installment}"]`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  i18n.setLanguage(i18n.getLanguage());
  applyStaticTranslations();
  if (isPrivacyNoticeDismissed()) privacyNotice?.classList.add('d-none');

  const urlState = activateUrlSimulationFromLocation();
  const loadedFromUrl = urlState.status === 'valid';
  const restoredState = loadedFromUrl ? false : restoreFormState();
  if (!loadedFromUrl && !restoredState) {
    setDefaultSimulationValues();
    setFirstDueDateToToday();
  }
  reformatFormValuesForCurrentLanguage();
  updateRatePeriod();
  updateCorrectionFields();
  updateExtraOrderUi();
  if (loadedFromUrl) {
    scheduleAutomaticCalculation();
  } else if (restoredState) {
    persistFormState();
    scheduleAutomaticCalculation();
  } else {
    Promise.all([
      applyLatestTrRate({ schedule: false, updateButton: false, persist: false }),
      applyDefaultBcbInterestRate({ schedule: false, persist: false }),
    ]).then(([trLoaded, bcbLoaded]) => {
      if (trLoaded && bcbLoaded) scheduleAutomaticCalculation();
    });
  }
}());
