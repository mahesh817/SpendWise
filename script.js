// ============================================================================
// 1. DATA (Global State & Default Data)
// ============================================================================

var STORAGE_KEYS = {
  transactions: "spendwiseTransactions",
  budgets: "spendwiseBudgets",
  goals: "spendwiseGoals",
  recurring: "spendwiseRecurring",
  categories: "spendwiseCategories",
  settings: "spendwiseSettings"
};

var DEFAULT_CATEGORIES = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Health",
  "Entertainment",
  "Education",
  "Other"
];

var INCOME_CATEGORIES = [
  "Salary",
  "Pocket Money",
  "Freelance",
  "Gift",
  "Other Income"
];

var DEFAULT_SETTINGS = {
  theme: "light",
  currency: "₹"
};

var transactionsList = [];
var budgetsList = [];
var goalsList = [];
var recurringList = [];
var categoriesList = [];
var appSettings = { theme: "light", currency: "₹" };

var activePageName = "dashboard";
var dashBarChartObj = null;
var dashPieChartObj = null;
var analyticsPieChartObj = null;
var analyticsBarChartObj = null;
var analyticsLineChartObj = null;
var countUpTimers = {};

var dashPeriodMode = "thisMonth";
var dashCashflowMonths = 6;
var dashCashflowChartType = "bar";
var dashBreakdownMode = "category";
var dashRecentFilter = "all";
var hideBalancesMode = false;

var CATEGORY_ICONS = {
  Food: "🍔",
  Transport: "🚕",
  Shopping: "🛍️",
  Bills: "💡",
  Health: "🩺",
  Entertainment: "🎬",
  Education: "📚",
  Salary: "💼",
  "Pocket Money": "🪙",
  Freelance: "💻",
  Gift: "🎁",
  Other: "📦",
  "Other Income": "💵"
};


// ============================================================================
// 2. HELPERS (Storage, Formatting, Dates, Validation & UI Utilities)
// ============================================================================

// this function loads one value from LocalStorage and converts it from JSON
function loadData(storageKey, fallbackValue) {
  var savedText = localStorage.getItem(storageKey);
  if (!savedText) {
    return fallbackValue;
  }
  try {
    var parsedData = JSON.parse(savedText);
    return parsedData;
  } catch (error) {
    return fallbackValue;
  }
}

// this function saves one value to LocalStorage as JSON text
function saveData(storageKey, dataValue) {
  var jsonText = JSON.stringify(dataValue);
  localStorage.setItem(storageKey, jsonText);
}

// this function converts either an object map or an array into a clean budgets array
function normalizeBudgetsData(rawBudgets) {
  if (Array.isArray(rawBudgets)) {
    return rawBudgets.filter(function(item) {
      return item && item.category && Number(item.limit) > 0;
    });
  }
  if (rawBudgets && typeof rawBudgets === "object") {
    var keys = Object.keys(rawBudgets);
    var normalized = [];
    for (var i = 0; i < keys.length; i++) {
      var limitNum = Number(rawBudgets[keys[i]]);
      if (limitNum > 0) {
        normalized.push({ category: keys[i], limit: limitNum });
      }
    }
    return normalized;
  }
  return [];
}

// this function loads all six SpendWise lists and settings into memory
function loadAllData() {
  transactionsList = loadData(STORAGE_KEYS.transactions, []);
  budgetsList = normalizeBudgetsData(loadData(STORAGE_KEYS.budgets, []));
  goalsList = loadData(STORAGE_KEYS.goals, []);
  recurringList = loadData(STORAGE_KEYS.recurring, []);
  categoriesList = loadData(STORAGE_KEYS.categories, DEFAULT_CATEGORIES.slice());
  appSettings = loadData(STORAGE_KEYS.settings, { theme: "light", currency: "₹" });

  if (!Array.isArray(transactionsList)) {
    transactionsList = [];
  }
  if (!Array.isArray(goalsList)) {
    goalsList = [];
  }
  if (!Array.isArray(recurringList)) {
    recurringList = [];
  }
  if (!Array.isArray(categoriesList) || categoriesList.length === 0) {
    categoriesList = DEFAULT_CATEGORIES.slice();
    saveData(STORAGE_KEYS.categories, categoriesList);
  }
  if (!appSettings || !appSettings.currency) {
    appSettings = { theme: "light", currency: "₹" };
  }
}

// this function formats a number with the selected currency symbol
function formatMoney(amountValue) {
  var cleanNumber = Number(amountValue);
  if (isNaN(cleanNumber)) {
    cleanNumber = 0;
  }
  var roundedNumber = Math.round(cleanNumber * 100) / 100;
  var signPrefix = "";
  if (roundedNumber < 0) {
    signPrefix = "-";
    roundedNumber = Math.abs(roundedNumber);
  }
  var formattedText = roundedNumber.toLocaleString("en-IN", {
    maximumFractionDigits: 2
  });
  return signPrefix + appSettings.currency + formattedText;
}

// this function prevents special HTML characters from breaking innerHTML
function escapeHtml(rawText) {
  var textValue = String(rawText);
  textValue = textValue.split("&").join("&amp;");
  textValue = textValue.split("<").join("&lt;");
  textValue = textValue.split(">").join("&gt;");
  textValue = textValue.split('"').join("&quot;");
  return textValue;
}

// this function pads a number below 10 with a leading zero
function padTwoDigits(numberValue) {
  if (numberValue < 10) {
    return "0" + String(numberValue);
  }
  return String(numberValue);
}

// this function returns today's date in YYYY-MM-DD format
function getTodayDateString() {
  var todayDate = new Date();
  var yearText = String(todayDate.getFullYear());
  var monthText = padTwoDigits(todayDate.getMonth() + 1);
  var dayText = padTwoDigits(todayDate.getDate());
  return yearText + "-" + monthText + "-" + dayText;
}

// this function returns a month key like YYYY-MM with an optional month offset
function getMonthKey(monthOffset) {
  var targetDate = new Date();
  targetDate.setDate(1);
  targetDate.setMonth(targetDate.getMonth() + monthOffset);
  var yearText = String(targetDate.getFullYear());
  var monthText = padTwoDigits(targetDate.getMonth() + 1);
  return yearText + "-" + monthText;
}

// this function converts YYYY-MM into a readable label like Dec 2026
function formatMonthLabel(monthKey) {
  var parts = monthKey.split("-");
  var monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var monthIndex = parseInt(parts[1], 10) - 1;
  if (monthIndex < 0 || monthIndex > 11) {
    return monthKey;
  }
  return monthNames[monthIndex] + " " + parts[0];
}

// this function builds a unique id using the current time and a random digit
function createUniqueId(prefixText) {
  var timePart = String(new Date().getTime());
  var randomPart = String(Math.floor(Math.random() * 10000));
  return prefixText + "-" + timePart + "-" + randomPart;
}

// this function shows a small pop-up toast message at the top right
function showToast(messageText, toastType) {
  var toastBox = document.getElementById("toastBox");
  var toastElement = document.createElement("div");
  toastElement.className = "toast " + (toastType || "success");
  toastElement.innerHTML = escapeHtml(messageText);
  toastBox.appendChild(toastElement);

  setTimeout(function() {
    if (toastElement.parentNode) {
      toastElement.parentNode.removeChild(toastElement);
    }
  }, 3000);
}

// this function calculates total income or expense for a given month key (or all months if empty)
function getMonthTotalByType(monthKey, txType) {
  var filteredList = transactionsList.filter(function(item) {
    var typeMatches = item.type === txType;
    if (!monthKey) {
      return typeMatches;
    }
    var monthMatches = item.date.slice(0, 7) === monthKey;
    return typeMatches && monthMatches;
  });

  var totalAmount = filteredList.reduce(function(sum, item) {
    return sum + Number(item.amount);
  }, 0);
  return Math.round(totalAmount * 100) / 100;
}

// this function calculates how much was spent in one category during a given month
function getCategorySpentForMonth(categoryName, monthKey) {
  var matchingExpenses = transactionsList.filter(function(item) {
    return item.type === "expense" && item.category === categoryName && item.date.slice(0, 7) === monthKey;
  });

  var totalSpent = matchingExpenses.reduce(function(sum, item) {
    return sum + Number(item.amount);
  }, 0);
  return Math.round(totalSpent * 100) / 100;
}

// this function returns category totals for a specific month as an array of objects
function getCategoryBreakdownList(monthKey) {
  var totalsMap = {};
  var i = 0;

  for (i = 0; i < transactionsList.length; i++) {
    var txItem = transactionsList[i];
    if (txItem.type === "expense" && (!monthKey || txItem.date.slice(0, 7) === monthKey)) {
      if (!totalsMap[txItem.category]) {
        totalsMap[txItem.category] = { category: txItem.category, total: 0, count: 0 };
      }
      totalsMap[txItem.category].total += Number(txItem.amount);
      totalsMap[txItem.category].count += 1;
    }
  }

  var categoryNames = Object.keys(totalsMap);
  var resultList = categoryNames.map(function(catName) {
    return totalsMap[catName];
  });
  resultList.sort(function(a, b) {
    return b.total - a.total;
  });
  return resultList;
}

// this function returns chart colors that work nicely in both light and dark modes
function getChartTextColor() {
  if (appSettings.theme === "dark") {
    return "#cbd5e1";
  }
  return "#475569";
}

// this function adds a friendly emoji icon next to a category name
function getCategoryLabelWithIcon(categoryName) {
  var iconText = CATEGORY_ICONS[categoryName] || "🏷️";
  return iconText + " " + categoryName;
}

// this function returns either formatted money or masked dots when privacy mode is on
function formatMaskedMoney(amountValue) {
  if (hideBalancesMode) {
    return appSettings.currency + "•••••";
  }
  return formatMoney(amountValue);
}

// this function returns the month key selected on the dashboard toolbar
function getDashboardTargetMonthKey() {
  if (dashPeriodMode === "lastMonth") {
    return getMonthKey(-1);
  }
  if (dashPeriodMode === "allTime") {
    return "";
  }
  return getMonthKey(0);
}

// this function groups expenses by payment method (UPI, Cash, Card) for a month
function getPaymentBreakdownList(monthKey) {
  var totalsMap = {};
  for (var i = 0; i < transactionsList.length; i++) {
    var txItem = transactionsList[i];
    if (txItem.type === "expense" && (!monthKey || txItem.date.slice(0, 7) === monthKey)) {
      var methodName = txItem.paymentMethod || "UPI";
      if (!totalsMap[methodName]) {
        totalsMap[methodName] = { category: methodName, total: 0, count: 0 };
      }
      totalsMap[methodName].total += Number(txItem.amount);
      totalsMap[methodName].count += 1;
    }
  }
  var keys = Object.keys(totalsMap);
  var resultList = keys.map(function(name) {
    return totalsMap[name];
  });
  resultList.sort(function(a, b) {
    return b.total - a.total;
  });
  return resultList;
}

// this function jumps to Transactions with pre-selected type or category filters
function openTransactionsWithFilter(txType, categoryName) {
  document.getElementById("txSearchInput").value = "";
  document.getElementById("txFilterDate").value = "";
  document.getElementById("txFilterType").value = txType || "all";
  document.getElementById("txFilterCategory").value = categoryName || "all";
  switchPage("transactions");
  renderTransactionsTable();
}

// this function switches between the 7 pages when a sidebar button is clicked
function switchPage(pageName) {
  var allPages = ["dashboard", "transactions", "budgets", "analytics", "goals", "reports", "settings"];
  var pageTitles = {
    dashboard: "Dashboard",
    transactions: "Transactions",
    budgets: "Budgets",
    analytics: "Financial Analytics",
    goals: "Savings Goals",
    reports: "Monthly Reports",
    settings: "Settings"
  };

  activePageName = pageName;
  document.getElementById("pageTitle").innerHTML = pageTitles[pageName] || "Dashboard";

  for (var i = 0; i < allPages.length; i++) {
    var name = allPages[i];
    var sectionEl = document.getElementById(name + "-section");
    var navEl = document.getElementById("nav-" + name);

    if (name === pageName) {
      sectionEl.classList.add("active");
      navEl.classList.add("active");
    } else {
      sectionEl.classList.remove("active");
      navEl.classList.remove("active");
    }
  }

  if (pageName === "dashboard") {
    renderDashboardCharts();
  } else if (pageName === "analytics") {
    renderAnalytics();
  }
}

// this function refreshes every screen so all data stays in sync
function refreshAllViews() {
  populateCategoryDropdowns();
  renderDashboard();
  renderTransactionsTable();
  renderRecurringList();
  renderBudgets();
  renderAnalytics();
  renderGoals();
  renderReports();
  renderCategoriesSettings();
}


// ============================================================================
// 3. DASHBOARD (Summary Cards, Count-up, Recent Transactions & Charts)
// ============================================================================

// this function animates a summary card number counting up smoothly
function animateCardValue(elementId, targetAmount) {
  var element = document.getElementById(elementId);
  if (countUpTimers[elementId]) {
    clearInterval(countUpTimers[elementId]);
  }
  if (hideBalancesMode) {
    element.innerHTML = formatMaskedMoney(targetAmount);
    return;
  }

  var totalSteps = 14;
  var currentStep = 0;
  var stepAmount = targetAmount / totalSteps;

  countUpTimers[elementId] = setInterval(function() {
    currentStep += 1;
    if (currentStep >= totalSteps) {
      clearInterval(countUpTimers[elementId]);
      element.innerHTML = formatMoney(targetAmount);
    } else {
      var intermediateValue = stepAmount * currentStep;
      element.innerHTML = formatMoney(intermediateValue);
    }
  }, 20);
}

// this function shows or hides the onboarding welcome banner when transactions are empty
function renderWelcomeBanner() {
  var banner = document.getElementById("dashWelcomeBanner");
  if (transactionsList.length === 0) {
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

// this function renders the dashboard summary cards, widgets, charts and latest entries
function renderDashboard() {
  renderWelcomeBanner();

  var targetMonth = getDashboardTargetMonthKey();
  var allIncome = getMonthTotalByType("", "income");
  var allExpenses = getMonthTotalByType("", "expense");
  var availableBalance = allIncome - allExpenses;

  var periodIncome = getMonthTotalByType(targetMonth, "income");
  var periodExpenses = getMonthTotalByType(targetMonth, "expense");
  var totalSavings = goalsList.reduce(function(sum, goalItem) {
    return sum + Number(goalItem.savedAmount);
  }, 0);

  updateDashboardPeriodTitles();
  animateCardValue("dashBalance", availableBalance);
  animateCardValue("dashIncome", periodIncome);
  animateCardValue("dashExpense", periodExpenses);
  animateCardValue("dashSavings", totalSavings);

  renderMonthlyComparisonBadges();
  renderDashboardBudgetWatchlist();
  renderDashboardGoalSpotlight();
  renderSmartAlerts();
  renderFinancialHealthScore();
  renderRecentTransactions();

  if (activePageName === "dashboard") {
    renderDashboardCharts();
  }
}

// this function updates card headings to match the selected dashboard period
function updateDashboardPeriodTitles() {
  var labelMap = {
    thisMonth: "This Month",
    lastMonth: "Last Month",
    allTime: "All Time"
  };
  var periodLabel = labelMap[dashPeriodMode] || "This Month";
  document.getElementById("dashIncomeTitle").innerHTML = periodLabel + " Income";
  document.getElementById("dashExpenseTitle").innerHTML = periodLabel + " Expenses";
  document.getElementById("dashBreakdownSub").innerHTML = periodLabel;
}

// this function shows up to 3 budgets on the dashboard sorted by highest usage
function renderDashboardBudgetWatchlist() {
  var container = document.getElementById("dashBudgetWatchlist");
  if (budgetsList.length === 0) {
    container.innerHTML = '<p class="empty-text">No budgets set yet. Click "🎯 Set Budget" to start tracking limits.</p>';
    return;
  }

  var currentMonth = getMonthKey(0);
  var sortedBudgets = budgetsList.slice().sort(function(a, b) {
    var pctA = getCategorySpentForMonth(a.category, currentMonth) / a.limit;
    var pctB = getCategorySpentForMonth(b.category, currentMonth) / b.limit;
    return pctB - pctA;
  });

  var topThree = sortedBudgets.slice(0, 3);
  var htmlText = "";
  for (var i = 0; i < topThree.length; i++) {
    var item = topThree[i];
    var spent = getCategorySpentForMonth(item.category, currentMonth);
    var pct = item.limit > 0 ? Math.round((spent / item.limit) * 100) : 0;
    var width = pct > 100 ? 100 : pct;
    var barColor = pct > 100 ? "red" : (pct >= 80 ? "orange" : "green");

    htmlText += '<div class="watchlist-item">';
    htmlText += '<div class="watchlist-top"><span>' + escapeHtml(getCategoryLabelWithIcon(item.category)) + "</span><span>" + pct + "%</span></div>";
    htmlText += '<div class="progress-track"><div class="progress-fill ' + barColor + '" style="width: ' + width + '%;"></div></div>';
    htmlText += '<div class="watchlist-sub"><span>Spent: ' + formatMaskedMoney(spent) + "</span><span>Limit: " + formatMaskedMoney(item.limit) + "</span></div>";
    htmlText += "</div>";
  }
  container.innerHTML = htmlText;
}

// this function renders the main savings goal spotlight with one-click quick-save buttons
function renderDashboardGoalSpotlight() {
  var container = document.getElementById("dashGoalSpotlight");
  if (goalsList.length === 0) {
    container.innerHTML = '<p class="empty-text">No savings goals yet. Click "🏦 New Goal" to set a target.</p>';
    return;
  }

  var topGoal = goalsList[0];
  for (var i = 0; i < goalsList.length; i++) {
    if (Number(goalsList[i].savedAmount) < Number(goalsList[i].targetAmount)) {
      topGoal = goalsList[i];
      break;
    }
  }

  var pct = topGoal.targetAmount > 0
    ? Math.round((Number(topGoal.savedAmount) / Number(topGoal.targetAmount)) * 100)
    : 0;
  var width = pct > 100 ? 100 : pct;
  var barColor = pct >= 100 ? "green" : "";

  var htmlText = '<div class="spotlight-box">';
  htmlText += '<div class="watchlist-top"><span>🎯 ' + escapeHtml(topGoal.name) + '</span><span class="badge badge-neutral">' + escapeHtml(getDaysLeftText(topGoal.targetDate)) + "</span></div>";
  htmlText += '<div class="progress-track large"><div class="progress-fill ' + barColor + '" style="width: ' + width + '%;"></div></div>';
  htmlText += '<div class="watchlist-sub"><span>Saved: <strong>' + formatMaskedMoney(topGoal.savedAmount) + "</strong> (" + pct + '%)</span><span>Target: ' + formatMaskedMoney(topGoal.targetAmount) + "</span></div>";
  htmlText += '<div class="spotlight-quick-save">';
  htmlText += '<button type="button" class="btn btn-small btn-outline" id="spotSave500">+ ' + escapeHtml(appSettings.currency) + "500 Quick Save</button>";
  htmlText += '<button type="button" class="btn btn-small btn-primary" id="spotSave1000">+ ' + escapeHtml(appSettings.currency) + "1,000 Quick Save</button>";
  htmlText += "</div></div>";

  container.innerHTML = htmlText;
  document.getElementById("spotSave500").addEventListener("click", function() {
    addMoneyToGoal(topGoal.id, 500);
  });
  document.getElementById("spotSave1000").addEventListener("click", function() {
    addMoneyToGoal(topGoal.id, 1000);
  });
}

// this function renders the latest 5 transactions on the dashboard with quick filtering
function renderRecentTransactions() {
  var tableBody = document.getElementById("recentTransactionsBody");
  var matchingList = transactionsList.filter(function(item) {
    if (dashRecentFilter === "all") {
      return true;
    }
    return item.type === dashRecentFilter;
  });

  var sortedList = getSortedTransactions(matchingList);
  var latestFive = sortedList.slice(0, 5);

  if (latestFive.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No transactions yet. Click "+ Add Transaction" to begin.</td></tr>';
    return;
  }

  var htmlRows = "";
  for (var i = 0; i < latestFive.length; i++) {
    var txItem = latestFive[i];
    var amountClass = txItem.type === "income" ? "text-income" : "text-expense";
    var signText = txItem.type === "income" ? "+" : "-";
    var descText = txItem.description ? escapeHtml(txItem.description) : "—";

    htmlRows += '<tr class="clickable-row" id="recent-row-' + i + '" title="Click to edit transaction">';
    htmlRows += "<td>" + escapeHtml(txItem.date) + "</td>";
    htmlRows += "<td>" + descText + "</td>";
    htmlRows += '<td><span class="badge badge-neutral">' + escapeHtml(getCategoryLabelWithIcon(txItem.category)) + "</span></td>";
    htmlRows += "<td>" + escapeHtml(txItem.paymentMethod) + "</td>";
    htmlRows += '<td class="text-right ' + amountClass + '"><strong>' + signText + formatMaskedMoney(txItem.amount) + "</strong></td>";
    htmlRows += "</tr>";
  }
  tableBody.innerHTML = htmlRows;

  for (var j = 0; j < latestFive.length; j++) {
    (function(txId, idx) {
      document.getElementById("recent-row-" + idx).addEventListener("click", function() {
        openTransactionModal(txId);
      });
    })(latestFive[j].id, j);
  }
}

// this function draws the interactive dashboard cashflow and breakdown charts
function renderDashboardCharts() {
  var barBox = document.getElementById("dashBarChartBox");
  var pieBox = document.getElementById("dashPieChartBox");

  if (dashBarChartObj) {
    dashBarChartObj.destroy();
    dashBarChartObj = null;
  }
  if (dashPieChartObj) {
    dashPieChartObj.destroy();
    dashPieChartObj = null;
  }

  if (typeof Chart === "undefined") {
    barBox.innerHTML = '<div class="chart-empty">Chart.js could not load. Check internet connection.</div>';
    pieBox.innerHTML = '<div class="chart-empty">Chart.js could not load. Check internet connection.</div>';
    return;
  }

  drawDashboardCashflowChart(barBox, "dashBarChart");
  drawDashboardBreakdownChart(pieBox, "dashPieChart");
}

// this function draws the dashboard cashflow chart with selectable month range and chart type
function drawDashboardCashflowChart(containerBox, canvasId) {
  var monthKeys = [];
  for (var offset = -(dashCashflowMonths - 1); offset <= 0; offset++) {
    monthKeys.push(getMonthKey(offset));
  }

  document.getElementById("dashCashflowSub").innerHTML = "Last " + dashCashflowMonths + " Months";
  var labelsList = monthKeys.map(function(key) {
    return formatMonthLabel(key);
  });
  var incomeValues = monthKeys.map(function(key) {
    return getMonthTotalByType(key, "income");
  });
  var expenseValues = monthKeys.map(function(key) {
    return getMonthTotalByType(key, "expense");
  });

  containerBox.innerHTML = '<canvas id="' + canvasId + '"></canvas>';
  var ctx = document.getElementById(canvasId).getContext("2d");
  var textColor = getChartTextColor();

  dashBarChartObj = new Chart(ctx, {
    type: dashCashflowChartType,
    data: {
      labels: labelsList,
      datasets: [
        {
          label: "Income",
          data: incomeValues,
          backgroundColor: dashCashflowChartType === "line" ? "rgba(22, 163, 74, 0.16)" : "#16a34a",
          borderColor: "#16a34a",
          fill: dashCashflowChartType === "line",
          tension: 0.3,
          borderRadius: 6
        },
        {
          label: "Expenses",
          data: expenseValues,
          backgroundColor: dashCashflowChartType === "line" ? "rgba(220, 38, 38, 0.14)" : "#dc2626",
          borderColor: "#dc2626",
          fill: dashCashflowChartType === "line",
          tension: 0.3,
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: textColor } } },
      scales: {
        x: { ticks: { color: textColor } },
        y: { beginAtZero: true, ticks: { color: textColor } }
      }
    }
  });
}

// this function draws the dashboard breakdown doughnut chart and interactive clickable category pills
function drawDashboardBreakdownChart(containerBox, canvasId) {
  var pillsBox = document.getElementById("dashCategoryPills");
  var targetMonth = getDashboardTargetMonthKey();
  var breakdown = dashBreakdownMode === "method"
    ? getPaymentBreakdownList(targetMonth)
    : getCategoryBreakdownList(targetMonth);

  if (breakdown.length === 0) {
    containerBox.innerHTML = '<div class="chart-empty">No expenses in this period yet.</div>';
    pillsBox.innerHTML = '<p class="empty-text">Add expenses to view breakdown.</p>';
    return;
  }

  var sliceColors = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#64748b"];
  var labelsList = breakdown.map(function(item) {
    return item.category;
  });
  var amountsList = breakdown.map(function(item) {
    return item.total;
  });
  var totalSpent = amountsList.reduce(function(sum, val) {
    return sum + val;
  }, 0);

  containerBox.innerHTML = '<canvas id="' + canvasId + '"></canvas>';
  var ctx = document.getElementById(canvasId).getContext("2d");
  dashPieChartObj = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: labelsList,
      datasets: [{ data: amountsList, backgroundColor: sliceColors }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "64%",
      plugins: { legend: { display: false } }
    }
  });

  renderBreakdownPills(pillsBox, breakdown.slice(0, 5), totalSpent, sliceColors);
}

// this function renders clickable summary pills next to the dashboard doughnut chart
function renderBreakdownPills(pillsBox, topItems, totalSpent, sliceColors) {
  var pillsHtml = "";
  for (var i = 0; i < topItems.length; i++) {
    var item = topItems[i];
    var pct = totalSpent > 0 ? Math.round((item.total / totalSpent) * 100) : 0;
    var dotColor = sliceColors[i % sliceColors.length];

    pillsHtml += '<button type="button" class="breakdown-pill-item" id="dash-pill-' + i + '">';
    pillsHtml += '<span><span class="breakdown-dot" style="background:' + dotColor + ';"></span>' + escapeHtml(item.category) + " (" + pct + "%)</span>";
    pillsHtml += "<strong>" + formatMaskedMoney(item.total) + "</strong>";
    pillsHtml += "</button>";
  }
  pillsBox.innerHTML = pillsHtml;

  for (var j = 0; j < topItems.length; j++) {
    (function(catName, idx) {
      document.getElementById("dash-pill-" + idx).addEventListener("click", function() {
        if (dashBreakdownMode === "category") {
          openTransactionsWithFilter("expense", catName);
        } else {
          openTransactionsWithFilter("expense", "all");
        }
      });
    })(topItems[j].category, j);
  }
}


// ============================================================================
// 4. TRANSACTIONS (Add, Edit, Delete, Filter, Search & Modal)
// ============================================================================

// this function fills the category dropdowns used in forms and filters
function populateCategoryDropdowns() {
  var filterSelect = document.getElementById("txFilterCategory");
  var previousFilter = filterSelect.value || "all";
  var filterHtml = '<option value="all">All Categories</option>';

  for (var i = 0; i < categoriesList.length; i++) {
    filterHtml += '<option value="' + escapeHtml(categoriesList[i]) + '">' + escapeHtml(categoriesList[i]) + "</option>";
  }
  for (var j = 0; j < INCOME_CATEGORIES.length; j++) {
    filterHtml += '<option value="' + escapeHtml(INCOME_CATEGORIES[j]) + '">' + escapeHtml(INCOME_CATEGORIES[j]) + "</option>";
  }
  filterSelect.innerHTML = filterHtml;
  filterSelect.value = previousFilter;

  var expenseSelectIds = ["budgetCategoryInput", "recCategoryInput"];
  for (var k = 0; k < expenseSelectIds.length; k++) {
    var selectEl = document.getElementById(expenseSelectIds[k]);
    var currentVal = selectEl.value;
    var optionsHtml = "";
    for (var c = 0; c < categoriesList.length; c++) {
      optionsHtml += '<option value="' + escapeHtml(categoriesList[c]) + '">' + escapeHtml(categoriesList[c]) + "</option>";
    }
    selectEl.innerHTML = optionsHtml;
    if (currentVal && categoriesList.indexOf(currentVal) !== -1) {
      selectEl.value = currentVal;
    }
  }
}

// this function updates the modal category dropdown based on income or expense type
function updateModalCategories(txType, selectedCat) {
  var categorySelect = document.getElementById("txCategoryInput");
  var sourceList = txType === "income" ? INCOME_CATEGORIES : categoriesList;
  var optionsHtml = "";

  for (var i = 0; i < sourceList.length; i++) {
    optionsHtml += '<option value="' + escapeHtml(sourceList[i]) + '">' + escapeHtml(sourceList[i]) + "</option>";
  }
  if (selectedCat && sourceList.indexOf(selectedCat) === -1) {
    optionsHtml += '<option value="' + escapeHtml(selectedCat) + '">' + escapeHtml(selectedCat) + "</option>";
  }
  categorySelect.innerHTML = optionsHtml;

  if (selectedCat) {
    categorySelect.value = selectedCat;
  }
}

// this function opens the add or edit transaction modal
function openTransactionModal(editTxId, defaultType) {
  var modal = document.getElementById("transactionModal");
  var errorBox = document.getElementById("txFormError");
  errorBox.classList.add("hidden");
  errorBox.innerHTML = "";

  if (editTxId) {
    var foundTx = findTransactionById(editTxId);
    if (!foundTx) {
      return;
    }
    document.getElementById("txModalTitle").innerHTML = "Edit Transaction";
    document.getElementById("txEditId").value = foundTx.id;
    document.getElementById("txTypeInput").value = foundTx.type;
    updateModalCategories(foundTx.type, foundTx.category);
    document.getElementById("txAmountInput").value = foundTx.amount;
    document.getElementById("txDateInput").value = foundTx.date;
    document.getElementById("txMethodInput").value = foundTx.paymentMethod;
    document.getElementById("txDescInput").value = foundTx.description || "";
  } else {
    var chosenType = defaultType === "income" ? "income" : "expense";
    var defaultCat = chosenType === "income" ? INCOME_CATEGORIES[0] : categoriesList[0];
    document.getElementById("txModalTitle").innerHTML = chosenType === "income" ? "Add Income" : "Add Transaction";
    document.getElementById("txEditId").value = "";
    document.getElementById("txTypeInput").value = chosenType;
    updateModalCategories(chosenType, defaultCat);
    document.getElementById("txAmountInput").value = "";
    document.getElementById("txDateInput").value = getTodayDateString();
    document.getElementById("txMethodInput").value = "UPI";
    document.getElementById("txDescInput").value = "";
  }

  modal.classList.remove("hidden");
}

// this function closes the transaction modal
function closeTransactionModal() {
  document.getElementById("transactionModal").classList.add("hidden");
}

// this function finds one transaction object by its id
function findTransactionById(txId) {
  for (var i = 0; i < transactionsList.length; i++) {
    if (transactionsList[i].id === txId) {
      return transactionsList[i];
    }
  }
  return null;
}

// this function validates and saves a new or edited transaction
function handleTransactionSubmit(event) {
  event.preventDefault();

  var editId = document.getElementById("txEditId").value;
  var txType = document.getElementById("txTypeInput").value;
  var rawAmount = document.getElementById("txAmountInput").value;
  var amountValue = parseFloat(rawAmount);
  var txDate = document.getElementById("txDateInput").value;
  var txCategory = document.getElementById("txCategoryInput").value;
  var txMethod = document.getElementById("txMethodInput").value;
  var txDescription = document.getElementById("txDescInput").value.trim();

  var errorMessage = validateTransactionInputs(amountValue, txDate, txCategory);
  if (errorMessage) {
    showTransactionFormError(errorMessage);
    return;
  }

  if (editId) {
    updateExistingTransaction(editId, txType, amountValue, txCategory, txMethod, txDate, txDescription);
    showToast("Transaction updated", "success");
  } else {
    addNewTransaction(txType, amountValue, txCategory, txMethod, txDate, txDescription);
    showToast("Transaction added", "success");
  }

  closeTransactionModal();
  refreshAllViews();
}

// this function checks that amount is positive and date/category are filled
function validateTransactionInputs(amountValue, txDate, txCategory) {
  if (isNaN(amountValue) || amountValue <= 0) {
    return "Please enter an amount greater than 0.";
  }
  if (!txDate) {
    return "Please select a transaction date.";
  }
  if (!txCategory) {
    return "Please select a category.";
  }
  return "";
}

// this function shows a validation error inside the transaction modal
function showTransactionFormError(messageText) {
  var errorBox = document.getElementById("txFormError");
  errorBox.innerHTML = escapeHtml(messageText);
  errorBox.classList.remove("hidden");
  showToast(messageText, "error");
}

// this function adds a new transaction to the list and saves to LocalStorage
function addNewTransaction(txType, amountValue, txCategory, txMethod, txDate, txDescription) {
  var newTransaction = {
    id: createUniqueId("tx"),
    type: txType,
    amount: Math.round(amountValue * 100) / 100,
    category: txCategory,
    paymentMethod: txMethod,
    date: txDate,
    description: txDescription
  };
  transactionsList.push(newTransaction);
  saveData(STORAGE_KEYS.transactions, transactionsList);
}

// this function updates an existing transaction by id and saves to LocalStorage
function updateExistingTransaction(txId, txType, amountValue, txCategory, txMethod, txDate, txDescription) {
  for (var i = 0; i < transactionsList.length; i++) {
    if (transactionsList[i].id === txId) {
      transactionsList[i].type = txType;
      transactionsList[i].amount = Math.round(amountValue * 100) / 100;
      transactionsList[i].category = txCategory;
      transactionsList[i].paymentMethod = txMethod;
      transactionsList[i].date = txDate;
      transactionsList[i].description = txDescription;
      break;
    }
  }
  saveData(STORAGE_KEYS.transactions, transactionsList);
}

// this function deletes a transaction after asking the user to confirm
function deleteTransaction(txId) {
  var confirmed = confirm("Are you sure you want to delete this transaction?");
  if (!confirmed) {
    return;
  }

  transactionsList = transactionsList.filter(function(item) {
    return item.id !== txId;
  });
  saveData(STORAGE_KEYS.transactions, transactionsList);
  showToast("Transaction deleted", "success");
  refreshAllViews();
}

// this function sorts transactions from newest date to oldest date
function getSortedTransactions(listToSort) {
  var copyList = listToSort.slice();
  copyList.sort(function(a, b) {
    if (b.date > a.date) {
      return 1;
    }
    if (b.date < a.date) {
      return -1;
    }
    return 0;
  });
  return copyList;
}

// this function filters and displays all transactions in the Transactions table
function renderTransactionsTable() {
  var searchText = document.getElementById("txSearchInput").value.trim().toLowerCase();
  var dateFilter = document.getElementById("txFilterDate").value;
  var categoryFilter = document.getElementById("txFilterCategory").value;
  var typeFilter = document.getElementById("txFilterType").value;

  var filteredList = transactionsList.filter(function(item) {
    var descLower = (item.description || "").toLowerCase();
    var catLower = item.category.toLowerCase();
    var matchesSearch = !searchText || descLower.indexOf(searchText) !== -1 || catLower.indexOf(searchText) !== -1;
    var matchesDate = !dateFilter || item.date === dateFilter;
    var matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
    var matchesType = typeFilter === "all" || item.type === typeFilter;
    return matchesSearch && matchesDate && matchesCategory && matchesType;
  });

  var sortedList = getSortedTransactions(filteredList);
  document.getElementById("txCountLabel").innerHTML = sortedList.length + " entries";

  var tableBody = document.getElementById("transactionsTableBody");
  if (sortedList.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="7" class="empty-state">No matching transactions found.</td></tr>';
    return;
  }

  var rowsHtml = "";
  for (var i = 0; i < sortedList.length; i++) {
    var txItem = sortedList[i];
    var badgeClass = txItem.type === "income" ? "badge-income" : "badge-expense";
    var amountClass = txItem.type === "income" ? "text-income" : "text-expense";
    var signText = txItem.type === "income" ? "+" : "-";
    var descText = txItem.description ? escapeHtml(txItem.description) : "—";

    rowsHtml += "<tr>";
    rowsHtml += "<td>" + escapeHtml(txItem.date) + "</td>";
    rowsHtml += "<td>" + descText + "</td>";
    rowsHtml += '<td><span class="badge badge-neutral">' + escapeHtml(txItem.category) + "</span></td>";
    rowsHtml += "<td>" + escapeHtml(txItem.paymentMethod) + "</td>";
    rowsHtml += '<td><span class="badge ' + badgeClass + '">' + escapeHtml(txItem.type) + "</span></td>";
    rowsHtml += '<td class="text-right ' + amountClass + '"><strong>' + signText + formatMoney(txItem.amount) + "</strong></td>";
    rowsHtml += '<td class="text-right">';
    rowsHtml += '<button type="button" class="btn btn-small btn-outline" id="edit-tx-' + i + '">Edit</button> ';
    rowsHtml += '<button type="button" class="btn btn-small btn-danger" id="del-tx-' + i + '">Delete</button>';
    rowsHtml += "</td>";
    rowsHtml += "</tr>";
  }

  tableBody.innerHTML = rowsHtml;
  attachTransactionRowButtons(sortedList);
}

// this function connects click listeners to the Edit and Delete buttons in the table
function attachTransactionRowButtons(displayedList) {
  for (var i = 0; i < displayedList.length; i++) {
    (function(txId, rowIndex) {
      var editBtn = document.getElementById("edit-tx-" + rowIndex);
      var delBtn = document.getElementById("del-tx-" + rowIndex);
      editBtn.addEventListener("click", function() {
        openTransactionModal(txId);
      });
      delBtn.addEventListener("click", function() {
        deleteTransaction(txId);
      });
    })(displayedList[i].id, i);
  }
}


// ============================================================================
// 5. BUDGETS (Set, Track Progress, Warn at 80%, Alert over 100%, Edit/Delete)
// ============================================================================

// this function saves a new budget or updates an existing category budget
function handleBudgetSubmit(event) {
  event.preventDefault();

  var categoryName = document.getElementById("budgetCategoryInput").value;
  var limitValue = parseFloat(document.getElementById("budgetLimitInput").value);
  var editCategory = document.getElementById("budgetEditCategory").value;

  if (!categoryName || isNaN(limitValue) || limitValue <= 0) {
    showToast("Please enter a valid budget limit greater than 0.", "error");
    return;
  }

  var existingIndex = findBudgetIndex(editCategory || categoryName);
  if (existingIndex !== -1) {
    budgetsList[existingIndex].category = categoryName;
    budgetsList[existingIndex].limit = Math.round(limitValue * 100) / 100;
    showToast("Budget updated for " + categoryName, "success");
  } else {
    budgetsList.push({
      category: categoryName,
      limit: Math.round(limitValue * 100) / 100
    });
    showToast("Budget saved for " + categoryName, "success");
  }

  saveData(STORAGE_KEYS.budgets, budgetsList);
  resetBudgetForm();
  refreshAllViews();
}

// this function finds the array index of a budget by category name
function findBudgetIndex(categoryName) {
  for (var i = 0; i < budgetsList.length; i++) {
    if (budgetsList[i].category === categoryName) {
      return i;
    }
  }
  return -1;
}

// this function puts a budget into edit mode inside the budget form
function startEditBudget(categoryName) {
  var index = findBudgetIndex(categoryName);
  if (index === -1) {
    return;
  }
  document.getElementById("budgetFormTitle").innerHTML = "✏️ Edit Budget: " + escapeHtml(categoryName);
  document.getElementById("budgetEditCategory").value = categoryName;
  document.getElementById("budgetCategoryInput").value = categoryName;
  document.getElementById("budgetLimitInput").value = budgetsList[index].limit;
  document.getElementById("budgetSubmitBtn").innerHTML = "Update Budget";
  document.getElementById("budgetCancelBtn").classList.remove("hidden");
}

// this function resets the budget form back to add mode
function resetBudgetForm() {
  document.getElementById("budgetFormTitle").innerHTML = "🎯 Set Monthly Category Budget";
  document.getElementById("budgetEditCategory").value = "";
  document.getElementById("budgetLimitInput").value = "";
  document.getElementById("budgetSubmitBtn").innerHTML = "Save Budget";
  document.getElementById("budgetCancelBtn").classList.add("hidden");
}

// this function deletes a category budget after confirmation
function deleteBudget(categoryName) {
  var confirmed = confirm("Delete monthly budget for " + categoryName + "?");
  if (!confirmed) {
    return;
  }
  budgetsList = budgetsList.filter(function(item) {
    return item.category !== categoryName;
  });
  if (document.getElementById("budgetEditCategory").value === categoryName) {
    resetBudgetForm();
  }
  saveData(STORAGE_KEYS.budgets, budgetsList);
  showToast("Budget deleted", "success");
  refreshAllViews();
}

// this function displays all category budget cards with progress bars and status warnings
function renderBudgets() {
  var container = document.getElementById("budgetsContainer");
  if (budgetsList.length === 0) {
    container.innerHTML = '<article class="card empty-state">No budgets set yet. Add a monthly limit above to track your spending.</article>';
    return;
  }

  var currentMonth = getMonthKey(0);
  var cardsHtml = "";

  for (var i = 0; i < budgetsList.length; i++) {
    var budgetItem = budgetsList[i];
    var spentAmount = getCategorySpentForMonth(budgetItem.category, currentMonth);
    var remainingAmount = budgetItem.limit - spentAmount;
    var percentUsed = budgetItem.limit > 0 ? Math.round((spentAmount / budgetItem.limit) * 100) : 0;
    var barWidth = percentUsed > 100 ? 100 : percentUsed;

    var colorClass = "green";
    var statusBadge = '<span class="badge badge-income">On Track (' + percentUsed + "%)</span>";
    if (percentUsed > 100) {
      colorClass = "red";
      statusBadge = '<span class="badge badge-expense">Exceeded (' + percentUsed + "%)</span>";
    } else if (percentUsed >= 80) {
      colorClass = "orange";
      statusBadge = '<span class="badge badge-warning">Near Limit (' + percentUsed + "%)</span>";
    }

    cardsHtml += '<article class="card">';
    cardsHtml += '<div class="card-header"><h3>' + escapeHtml(budgetItem.category) + " Budget " + formatMoney(budgetItem.limit) + "</h3>" + statusBadge + "</div>";
    cardsHtml += '<div class="budget-meta"><span>Amount Spent: <strong>' + formatMoney(spentAmount) + "</strong></span>";
    cardsHtml += "<span>Remaining: <strong>" + formatMoney(remainingAmount) + "</strong></span></div>";
    cardsHtml += '<div class="progress-track"><div class="progress-fill ' + colorClass + '" style="width: ' + barWidth + '%;"></div></div>';

    if (percentUsed > 100) {
      cardsHtml += '<p class="alert-item danger">Alert: You exceeded your ' + escapeHtml(budgetItem.category) + " budget by " + formatMoney(Math.abs(remainingAmount)) + ".</p>";
    } else if (percentUsed >= 80) {
      cardsHtml += '<p class="alert-item">Warning: You have reached ' + percentUsed + "% of your " + escapeHtml(budgetItem.category) + " budget.</p>";
    }

    cardsHtml += '<div class="card-actions">';
    cardsHtml += '<button type="button" class="btn btn-small btn-outline" id="edit-budget-' + i + '">Edit</button>';
    cardsHtml += '<button type="button" class="btn btn-small btn-danger" id="del-budget-' + i + '">Delete</button>';
    cardsHtml += "</div></article>";
  }

  container.innerHTML = cardsHtml;
  attachBudgetCardButtons();
}

// this function connects click listeners to budget Edit and Delete buttons
function attachBudgetCardButtons() {
  for (var i = 0; i < budgetsList.length; i++) {
    (function(categoryName, idx) {
      document.getElementById("edit-budget-" + idx).addEventListener("click", function() {
        startEditBudget(categoryName);
      });
      document.getElementById("del-budget-" + idx).addEventListener("click", function() {
        deleteBudget(categoryName);
      });
    })(budgetsList[i].category, i);
  }
}


// ============================================================================
// 6. ANALYTICS (Pie, Bar & Line Charts + Key Spending Stats)
// ============================================================================

// this function updates analytics insight cards and redraws all three analytics charts
function renderAnalytics() {
  var currentMonth = getMonthKey(0);
  var lastMonth = getMonthKey(-1);

  var breakdown = getCategoryBreakdownList(currentMonth);
  if (breakdown.length > 0) {
    document.getElementById("analyticsTopCategory").innerHTML = escapeHtml(breakdown[0].category);
    document.getElementById("analyticsTopCategoryAmount").innerHTML = formatMoney(breakdown[0].total) + " spent this month";
  } else {
    document.getElementById("analyticsTopCategory").innerHTML = "No data";
    document.getElementById("analyticsTopCategoryAmount").innerHTML = "No expenses this month";
  }

  var thisMonthExpense = getMonthTotalByType(currentMonth, "expense");
  var daysElapsed = new Date().getDate();
  var avgDaily = daysElapsed > 0 ? thisMonthExpense / daysElapsed : 0;
  document.getElementById("analyticsAvgDaily").innerHTML = formatMoney(avgDaily);

  var lastMonthExpense = getMonthTotalByType(lastMonth, "expense");
  var compareEl = document.getElementById("analyticsMonthCompare");
  var compareSubEl = document.getElementById("analyticsMonthCompareSub");

  if (lastMonthExpense === 0 && thisMonthExpense === 0) {
    compareEl.innerHTML = "0%";
    compareSubEl.innerHTML = "No expenses in either month";
  } else if (lastMonthExpense === 0) {
    compareEl.innerHTML = "↑ New";
    compareSubEl.innerHTML = formatMoney(thisMonthExpense) + " vs " + formatMoney(0) + " last month";
  } else {
    var diffPercent = Math.round(((thisMonthExpense - lastMonthExpense) / lastMonthExpense) * 100);
    var arrow = diffPercent >= 0 ? "↑ " : "↓ ";
    compareEl.innerHTML = arrow + Math.abs(diffPercent) + "%";
    compareSubEl.innerHTML = formatMoney(thisMonthExpense) + " vs " + formatMoney(lastMonthExpense) + " last month";
  }

  if (activePageName === "analytics") {
    renderAnalyticsCharts();
  }
}

// this function destroys old analytics charts and creates fresh ones
function renderAnalyticsCharts() {
  var pieBox = document.getElementById("analyticsPieBox");
  var barBox = document.getElementById("analyticsBarBox");
  var lineBox = document.getElementById("analyticsLineBox");

  if (analyticsPieChartObj) {
    analyticsPieChartObj.destroy();
    analyticsPieChartObj = null;
  }
  if (analyticsBarChartObj) {
    analyticsBarChartObj.destroy();
    analyticsBarChartObj = null;
  }
  if (analyticsLineChartObj) {
    analyticsLineChartObj.destroy();
    analyticsLineChartObj = null;
  }

  if (typeof Chart === "undefined") {
    pieBox.innerHTML = '<div class="chart-empty">Chart.js could not load.</div>';
    barBox.innerHTML = '<div class="chart-empty">Chart.js could not load.</div>';
    lineBox.innerHTML = '<div class="chart-empty">Chart.js could not load.</div>';
    return;
  }

  drawCategoryPieChart(pieBox, "analyticsPieChart", "pie", function(chart) {
    analyticsPieChartObj = chart;
  });
  drawSixMonthBarChart(barBox, "analyticsBarChart", function(chart) {
    analyticsBarChartObj = chart;
  });
  drawDailyTrendLineChart(lineBox, "analyticsLineChart", function(chart) {
    analyticsLineChartObj = chart;
  });
}

// this function draws a 6-month Income vs Expense bar chart inside a given box
function drawSixMonthBarChart(containerBox, canvasId, saveCallback) {
  var monthKeys = [];
  for (var offset = -5; offset <= 0; offset++) {
    monthKeys.push(getMonthKey(offset));
  }

  var labelsList = monthKeys.map(function(key) {
    return formatMonthLabel(key);
  });
  var incomeValues = monthKeys.map(function(key) {
    return getMonthTotalByType(key, "income");
  });
  var expenseValues = monthKeys.map(function(key) {
    return getMonthTotalByType(key, "expense");
  });

  containerBox.innerHTML = '<canvas id="' + canvasId + '"></canvas>';
  var ctx = document.getElementById(canvasId).getContext("2d");
  var textColor = getChartTextColor();

  var newChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: labelsList,
      datasets: [
        {
          label: "Income",
          data: incomeValues,
          backgroundColor: "#16a34a",
          borderRadius: 6
        },
        {
          label: "Expenses",
          data: expenseValues,
          backgroundColor: "#dc2626",
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: textColor } }
      },
      scales: {
        x: { ticks: { color: textColor } },
        y: { beginAtZero: true, ticks: { color: textColor } }
      }
    }
  });
  saveCallback(newChart);
}

// this function draws a pie or doughnut chart for this month's expense categories
function drawCategoryPieChart(containerBox, canvasId, chartType, saveCallback) {
  var currentMonth = getMonthKey(0);
  var breakdown = getCategoryBreakdownList(currentMonth);

  if (breakdown.length === 0) {
    containerBox.innerHTML = '<div class="chart-empty">No expenses recorded for this month yet.</div>';
    return;
  }

  var labelsList = breakdown.map(function(item) {
    return item.category;
  });
  var amountsList = breakdown.map(function(item) {
    return item.total;
  });
  var sliceColors = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#64748b"];

  containerBox.innerHTML = '<canvas id="' + canvasId + '"></canvas>';
  var ctx = document.getElementById(canvasId).getContext("2d");

  var newChart = new Chart(ctx, {
    type: chartType,
    data: {
      labels: labelsList,
      datasets: [{
        data: amountsList,
        backgroundColor: sliceColors
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: getChartTextColor() }
        }
      }
    }
  });
  saveCallback(newChart);
}

// this function draws a daily spending line chart for the current month
function drawDailyTrendLineChart(containerBox, canvasId, saveCallback) {
  var currentMonth = getMonthKey(0);
  var daysToday = new Date().getDate();
  var dayLabels = [];
  var dailyTotals = [];

  for (var dayNum = 1; dayNum <= daysToday; dayNum++) {
    var dateKey = currentMonth + "-" + padTwoDigits(dayNum);
    dayLabels.push(String(dayNum));

    var dayExpenses = transactionsList.filter(function(item) {
      return item.type === "expense" && item.date === dateKey;
    });
    var daySum = dayExpenses.reduce(function(sum, item) {
      return sum + Number(item.amount);
    }, 0);
    dailyTotals.push(daySum);
  }

  containerBox.innerHTML = '<canvas id="' + canvasId + '"></canvas>';
  var ctx = document.getElementById(canvasId).getContext("2d");
  var textColor = getChartTextColor();

  var newChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: dayLabels,
      datasets: [{
        label: "Daily Spending",
        data: dailyTotals,
        borderColor: "#2563eb",
        backgroundColor: "rgba(37, 99, 235, 0.14)",
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: textColor } }
      },
      scales: {
        x: { ticks: { color: textColor } },
        y: { beginAtZero: true, ticks: { color: textColor } }
      }
    }
  });
  saveCallback(newChart);
}


// ============================================================================
// 7. GOALS (Create Savings Goals, Add Money, Days Left & Delete)
// ============================================================================

// this function creates a new savings goal and saves it to LocalStorage
function handleGoalSubmit(event) {
  event.preventDefault();

  var goalName = document.getElementById("goalNameInput").value.trim();
  var targetAmount = parseFloat(document.getElementById("goalTargetInput").value);
  var initialSaved = parseFloat(document.getElementById("goalSavedInput").value || "0");
  var targetDate = document.getElementById("goalDateInput").value;

  if (!goalName || isNaN(targetAmount) || targetAmount <= 0 || !targetDate) {
    showToast("Please fill goal name, target amount (> 0), and target date.", "error");
    return;
  }
  if (isNaN(initialSaved) || initialSaved < 0) {
    initialSaved = 0;
  }

  goalsList.push({
    id: createUniqueId("goal"),
    name: goalName,
    targetAmount: Math.round(targetAmount * 100) / 100,
    savedAmount: Math.round(initialSaved * 100) / 100,
    targetDate: targetDate
  });

  saveData(STORAGE_KEYS.goals, goalsList);
  document.getElementById("goalForm").reset();
  document.getElementById("goalSavedInput").value = "0";
  showToast("Savings goal created", "success");
  refreshAllViews();
}

// this function adds money to an existing savings goal
function addMoneyToGoal(goalId, amountToAdd) {
  var cleanAdd = Number(amountToAdd);
  if (isNaN(cleanAdd) || cleanAdd <= 0) {
    showToast("Enter an amount greater than 0 to add.", "error");
    return;
  }

  for (var i = 0; i < goalsList.length; i++) {
    if (goalsList[i].id === goalId) {
      var currentSaved = Number(goalsList[i].savedAmount) || 0;
      goalsList[i].savedAmount = Math.round((currentSaved + cleanAdd) * 100) / 100;
      break;
    }
  }
  saveData(STORAGE_KEYS.goals, goalsList);
  showToast("Added " + formatMoney(cleanAdd) + " to goal", "success");
  refreshAllViews();
}

// this function deletes a savings goal after confirmation
function deleteGoal(goalId) {
  var confirmed = confirm("Are you sure you want to delete this savings goal?");
  if (!confirmed) {
    return;
  }
  goalsList = goalsList.filter(function(item) {
    return item.id !== goalId;
  });
  saveData(STORAGE_KEYS.goals, goalsList);
  showToast("Savings goal deleted", "success");
  refreshAllViews();
}

// this function calculates how many days remain until the target date
function getDaysLeftText(targetDateStr) {
  if (!targetDateStr) {
    return "No date";
  }
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var target = new Date(targetDateStr + "T00:00:00");
  if (isNaN(target.getTime())) {
    return "No date";
  }
  var diffMs = target.getTime() - today.getTime();
  var diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return Math.abs(diffDays) + " days overdue";
  }
  if (diffDays === 0) {
    return "Due today";
  }
  return diffDays + " days left";
}

// this function renders all savings goal cards with progress bars and add-money inputs
function renderGoals() {
  var container = document.getElementById("goalsContainer");
  if (goalsList.length === 0) {
    container.innerHTML = '<article class="card empty-state">No savings goals yet. Create your first goal above!</article>';
    return;
  }

  var cardsHtml = "";
  for (var i = 0; i < goalsList.length; i++) {
    var goal = goalsList[i];
    var percentDone = goal.targetAmount > 0 ? Math.round((goal.savedAmount / goal.targetAmount) * 100) : 0;
    var barWidth = percentDone > 100 ? 100 : percentDone;
    var barColor = percentDone >= 100 ? "green" : "";
    var daysLabel = getDaysLeftText(goal.targetDate);

    cardsHtml += '<article class="card">';
    cardsHtml += '<div class="card-header"><h3>🎯 ' + escapeHtml(goal.name) + '</h3><span class="badge badge-neutral">' + escapeHtml(daysLabel) + "</span></div>";
    cardsHtml += '<div class="goal-meta"><span>Target: <strong>' + formatMoney(goal.targetAmount) + "</strong></span>";
    cardsHtml += "<span>Saved: <strong>" + formatMoney(goal.savedAmount) + "</strong></span></div>";
    cardsHtml += '<div class="progress-track"><div class="progress-fill ' + barColor + '" style="width: ' + barWidth + '%;"></div></div>';
    cardsHtml += '<div class="goal-meta"><span>Progress: <strong>' + percentDone + "%</strong></span>";
    cardsHtml += "<span>Target Date: " + escapeHtml(goal.targetDate) + "</span></div>";
    cardsHtml += '<div class="goal-add-row">';
    cardsHtml += '<input type="number" min="1" step="0.01" placeholder="Add amount" id="goal-input-' + i + '">';
    cardsHtml += '<button type="button" class="btn btn-small btn-primary" id="goal-add-' + i + '">+ Add Money</button>';
    cardsHtml += '<button type="button" class="btn btn-small btn-danger" id="goal-del-' + i + '">Delete</button>';
    cardsHtml += "</div></article>";
  }

  container.innerHTML = cardsHtml;
  attachGoalCardButtons();
}

// this function connects click listeners to Add Money and Delete buttons on goal cards
function attachGoalCardButtons() {
  for (var i = 0; i < goalsList.length; i++) {
    (function(goalId, idx) {
      document.getElementById("goal-add-" + idx).addEventListener("click", function() {
        var inputEl = document.getElementById("goal-input-" + idx);
        var amountVal = parseFloat(inputEl.value);
        addMoneyToGoal(goalId, amountVal);
      });
      document.getElementById("goal-del-" + idx).addEventListener("click", function() {
        deleteGoal(goalId);
      });
    })(goalsList[i].id, i);
  }
}


// ============================================================================
// 8. REPORTS (Monthly Summary, Category Breakdown, Date-wise Table & CSV)
// ============================================================================

// this function updates all report summary boxes and tables for the selected month
function renderReports() {
  var monthInput = document.getElementById("reportMonthInput");
  if (!monthInput.value) {
    monthInput.value = getMonthKey(0);
  }
  var selectedMonth = monthInput.value;

  var monthlyIncome = getMonthTotalByType(selectedMonth, "income");
  var monthlyExpense = getMonthTotalByType(selectedMonth, "expense");
  var netBalance = monthlyIncome - monthlyExpense;
  var totalGoalsSaved = goalsList.reduce(function(sum, goalItem) {
    return sum + Number(goalItem.savedAmount);
  }, 0);

  document.getElementById("reportIncome").innerHTML = formatMoney(monthlyIncome);
  document.getElementById("reportExpense").innerHTML = formatMoney(monthlyExpense);
  document.getElementById("reportNet").innerHTML = formatMoney(netBalance);
  document.getElementById("reportGoalsSaved").innerHTML = formatMoney(totalGoalsSaved);

  renderReportCategoryTable(selectedMonth, monthlyExpense);
  renderReportGoalsTable();
  renderReportTransactionsTable(selectedMonth);
}

// this function fills the category-wise expense breakdown table in Reports
function renderReportCategoryTable(selectedMonth, totalMonthlyExpense) {
  var tableBody = document.getElementById("reportCategoryBody");
  var breakdown = getCategoryBreakdownList(selectedMonth);

  if (breakdown.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="4" class="empty-state">No expenses in this month.</td></tr>';
    return;
  }

  var rowsHtml = "";
  for (var i = 0; i < breakdown.length; i++) {
    var item = breakdown[i];
    var sharePercent = totalMonthlyExpense > 0 ? Math.round((item.total / totalMonthlyExpense) * 100) : 0;
    rowsHtml += "<tr>";
    rowsHtml += "<td>" + escapeHtml(item.category) + "</td>";
    rowsHtml += '<td class="text-right">' + item.count + "</td>";
    rowsHtml += '<td class="text-right"><strong>' + formatMoney(item.total) + "</strong></td>";
    rowsHtml += '<td class="text-right">' + sharePercent + "%</td>";
    rowsHtml += "</tr>";
  }
  tableBody.innerHTML = rowsHtml;
}

// this function fills the savings summary table in Reports
function renderReportGoalsTable() {
  var tableBody = document.getElementById("reportGoalsBody");
  if (goalsList.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="4" class="empty-state">No savings goals created.</td></tr>';
    return;
  }

  var rowsHtml = "";
  for (var i = 0; i < goalsList.length; i++) {
    var goal = goalsList[i];
    var progress = goal.targetAmount > 0 ? Math.round((goal.savedAmount / goal.targetAmount) * 100) : 0;
    rowsHtml += "<tr>";
    rowsHtml += "<td>" + escapeHtml(goal.name) + "</td>";
    rowsHtml += '<td class="text-right">' + formatMoney(goal.savedAmount) + "</td>";
    rowsHtml += '<td class="text-right">' + formatMoney(goal.targetAmount) + "</td>";
    rowsHtml += '<td class="text-right"><strong>' + progress + "%</strong></td>";
    rowsHtml += "</tr>";
  }
  tableBody.innerHTML = rowsHtml;
}

// this function fills the date-wise transaction report table for the selected month
function renderReportTransactionsTable(selectedMonth) {
  var tableBody = document.getElementById("reportTransactionsBody");
  var monthTx = transactionsList.filter(function(item) {
    return item.date.slice(0, 7) === selectedMonth;
  });
  var sortedTx = getSortedTransactions(monthTx);

  if (sortedTx.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="6" class="empty-state">No transactions for ' + escapeHtml(selectedMonth) + ".</td></tr>";
    return;
  }

  var rowsHtml = "";
  for (var i = 0; i < sortedTx.length; i++) {
    var txItem = sortedTx[i];
    var amountClass = txItem.type === "income" ? "text-income" : "text-expense";
    rowsHtml += "<tr>";
    rowsHtml += "<td>" + escapeHtml(txItem.date) + "</td>";
    rowsHtml += "<td>" + (txItem.description ? escapeHtml(txItem.description) : "—") + "</td>";
    rowsHtml += "<td>" + escapeHtml(txItem.category) + "</td>";
    rowsHtml += "<td>" + escapeHtml(txItem.paymentMethod) + "</td>";
    rowsHtml += "<td>" + escapeHtml(txItem.type) + "</td>";
    rowsHtml += '<td class="text-right ' + amountClass + '"><strong>' + formatMoney(txItem.amount) + "</strong></td>";
    rowsHtml += "</tr>";
  }
  tableBody.innerHTML = rowsHtml;
}

// this function escapes one text value so it is safe inside a CSV cell
function escapeCsvCell(rawValue) {
  var text = String(rawValue);
  var safeText = text.split('"').join('""');
  return '"' + safeText + '"';
}

// this function builds a CSV file for the selected month and downloads it
function exportMonthlyReportCsv() {
  var selectedMonth = document.getElementById("reportMonthInput").value || getMonthKey(0);
  var monthTx = transactionsList.filter(function(item) {
    return item.date.slice(0, 7) === selectedMonth;
  });

  if (monthTx.length === 0) {
    showToast("No transactions in this month to export.", "error");
    return;
  }

  var sortedTx = getSortedTransactions(monthTx);
  var csvLines = [];
  csvLines.push("Date,Type,Category,Payment Method,Description,Amount");

  for (var i = 0; i < sortedTx.length; i++) {
    var tx = sortedTx[i];
    var rowCells = [
      escapeCsvCell(tx.date),
      escapeCsvCell(tx.type),
      escapeCsvCell(tx.category),
      escapeCsvCell(tx.paymentMethod),
      escapeCsvCell(tx.description || ""),
      escapeCsvCell(tx.amount)
    ];
    csvLines.push(rowCells.join(","));
  }

  var csvText = "\uFEFF" + csvLines.join("\n");
  var csvBlob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  triggerFileDownload(csvBlob, "SpendWise-Report-" + selectedMonth + ".csv");
  showToast("CSV report downloaded", "success");
}

// this function creates a temporary download link for any Blob and clicks it
function triggerFileDownload(blobData, fileName) {
  var downloadUrl = URL.createObjectURL(blobData);
  var linkEl = document.createElement("a");
  linkEl.href = downloadUrl;
  linkEl.download = fileName;
  document.body.appendChild(linkEl);
  linkEl.click();
  document.body.removeChild(linkEl);
  URL.revokeObjectURL(downloadUrl);
}


// ============================================================================
// 9. SETTINGS (Theme, Currency, Categories, JSON Export/Import, Clear, Sample)
// ============================================================================

// this function applies the saved light or dark theme to the page
function applyTheme() {
  var sidebarBtn = document.getElementById("sidebarThemeBtn");
  var settingsBtn = document.getElementById("settingsThemeBtn");

  if (appSettings.theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    sidebarBtn.innerHTML = "☀️ Light Mode";
    settingsBtn.innerHTML = "Switch to Light Mode";
  } else {
    document.documentElement.removeAttribute("data-theme");
    sidebarBtn.innerHTML = "🌙 Dark Mode";
    settingsBtn.innerHTML = "Switch to Dark Mode";
  }
}

// this function toggles between light and dark theme and saves the choice
function toggleThemeMode() {
  if (appSettings.theme === "dark") {
    appSettings.theme = "light";
  } else {
    appSettings.theme = "dark";
  }
  saveData(STORAGE_KEYS.settings, appSettings);
  applyTheme();

  if (activePageName === "dashboard") {
    renderDashboardCharts();
  } else if (activePageName === "analytics") {
    renderAnalyticsCharts();
  }
}

// this function changes the selected currency symbol and updates all amounts
function handleCurrencyChange() {
  var newCurrency = document.getElementById("settingsCurrencySelect").value;
  appSettings.currency = newCurrency;
  saveData(STORAGE_KEYS.settings, appSettings);
  showToast("Currency changed to " + newCurrency, "success");
  refreshAllViews();
}

// this function adds a new custom expense category
function handleAddCategory(event) {
  event.preventDefault();
  var inputEl = document.getElementById("newCategoryInput");
  var newName = inputEl.value.trim();

  if (!newName) {
    return;
  }

  var duplicateFound = false;
  for (var i = 0; i < categoriesList.length; i++) {
    if (categoriesList[i].toLowerCase() === newName.toLowerCase()) {
      duplicateFound = true;
      break;
    }
  }

  if (duplicateFound) {
    showToast("Category already exists.", "error");
    return;
  }

  categoriesList.push(newName);
  saveData(STORAGE_KEYS.categories, categoriesList);
  inputEl.value = "";
  showToast("Category added: " + newName, "success");
  refreshAllViews();
}

// this function deletes an expense category (except "Other")
function deleteCategoryByIndex(index) {
  var categoryName = categoriesList[index];
  if (categoryName === "Other") {
    showToast('The "Other" category cannot be deleted.', "error");
    return;
  }
  categoriesList.splice(index, 1);
  saveData(STORAGE_KEYS.categories, categoriesList);
  showToast("Category removed", "success");
  refreshAllViews();
}

// this function renders all expense category chips in the Settings page
function renderCategoriesSettings() {
  var listBox = document.getElementById("categoriesList");
  var chipsHtml = "";

  for (var i = 0; i < categoriesList.length; i++) {
    chipsHtml += '<span class="category-chip">' + escapeHtml(categoriesList[i]);
    if (categoriesList[i] !== "Other") {
      chipsHtml += '<button type="button" class="chip-delete" id="del-cat-' + i + '" title="Delete category">✕</button>';
    }
    chipsHtml += "</span>";
  }

  listBox.innerHTML = chipsHtml;
  for (var j = 0; j < categoriesList.length; j++) {
    if (categoriesList[j] !== "Other") {
      (function(idx) {
        document.getElementById("del-cat-" + idx).addEventListener("click", function() {
          deleteCategoryByIndex(idx);
        });
      })(j);
    }
  }
}

// this function exports all SpendWise data as a single JSON backup file
function exportAllDataJson() {
  var backupObject = {
    spendwiseTransactions: transactionsList,
    spendwiseBudgets: budgetsList,
    spendwiseGoals: goalsList,
    spendwiseRecurring: recurringList,
    spendwiseCategories: categoriesList,
    spendwiseSettings: appSettings
  };

  var jsonText = JSON.stringify(backupObject, null, 2);
  var jsonBlob = new Blob([jsonText], { type: "application/json" });
  triggerFileDownload(jsonBlob, "spendwise-backup-" + getTodayDateString() + ".json");
  showToast("JSON backup exported", "success");
}

// this function reads a chosen JSON file with FileReader and restores all data
function handleImportJson(event) {
  var fileInput = event.target;
  var selectedFile = fileInput.files[0];
  if (!selectedFile) {
    return;
  }

  var reader = new FileReader();
  reader.onload = function(loadEvent) {
    try {
      var imported = JSON.parse(loadEvent.target.result);
      transactionsList = Array.isArray(imported.spendwiseTransactions) ? imported.spendwiseTransactions : [];
      budgetsList = normalizeBudgetsData(imported.spendwiseBudgets);
      goalsList = Array.isArray(imported.spendwiseGoals) ? imported.spendwiseGoals : [];
      recurringList = Array.isArray(imported.spendwiseRecurring) ? imported.spendwiseRecurring : [];
      categoriesList = Array.isArray(imported.spendwiseCategories) && imported.spendwiseCategories.length > 0
        ? imported.spendwiseCategories
        : DEFAULT_CATEGORIES.slice();
      appSettings = imported.spendwiseSettings || { theme: "light", currency: "₹" };

      saveAllDataToStorage();
      applyTheme();
      document.getElementById("settingsCurrencySelect").value = appSettings.currency;
      refreshAllViews();
      showToast("Data imported successfully", "success");
    } catch (error) {
      showToast("Invalid JSON backup file.", "error");
    }
    fileInput.value = "";
  };
  reader.readAsText(selectedFile);
}

// this function saves all six arrays/objects to LocalStorage at once
function saveAllDataToStorage() {
  saveData(STORAGE_KEYS.transactions, transactionsList);
  saveData(STORAGE_KEYS.budgets, budgetsList);
  saveData(STORAGE_KEYS.goals, goalsList);
  saveData(STORAGE_KEYS.recurring, recurringList);
  saveData(STORAGE_KEYS.categories, categoriesList);
  saveData(STORAGE_KEYS.settings, appSettings);
}

// this function clears all user data after a confirmation prompt
function clearAllUserData() {
  var confirmed = confirm("This will erase all transactions, budgets, goals, and recurring items. Continue?");
  if (!confirmed) {
    return;
  }

  transactionsList = [];
  budgetsList = [];
  goalsList = [];
  recurringList = [];
  categoriesList = DEFAULT_CATEGORIES.slice();
  appSettings = { theme: "light", currency: "₹" };

  localStorage.removeItem(STORAGE_KEYS.transactions);
  localStorage.removeItem(STORAGE_KEYS.budgets);
  localStorage.removeItem(STORAGE_KEYS.goals);
  localStorage.removeItem(STORAGE_KEYS.recurring);
  localStorage.removeItem(STORAGE_KEYS.categories);
  localStorage.removeItem(STORAGE_KEYS.settings);

  applyTheme();
  document.getElementById("settingsCurrencySelect").value = appSettings.currency;
  refreshAllViews();
  showToast("All stored data cleared", "success");
}

// this function loads realistic demo data so the user can test every feature quickly
function loadSampleData() {
  var thisMonth = getMonthKey(0);
  var lastMonth = getMonthKey(-1);
  var twoMonthsAgo = getMonthKey(-2);
  var currentDay = new Date().getDate();

  var dayOne = thisMonth + "-01";
  var dayTwo = thisMonth + "-" + padTwoDigits(Math.max(1, Math.min(currentDay, 2)));
  var dayThree = thisMonth + "-" + padTwoDigits(Math.max(1, Math.min(currentDay, 4)));
  var dayFour = thisMonth + "-" + padTwoDigits(Math.max(1, Math.min(currentDay, 6)));
  var dayFive = thisMonth + "-" + padTwoDigits(currentDay);

  categoriesList = DEFAULT_CATEGORIES.slice();
  transactionsList = [
    { id: "sample-1", type: "income", amount: 25000, category: "Salary", paymentMethod: "UPI", date: dayOne, description: "Monthly stipend & internship pay" },
    { id: "sample-2", type: "income", amount: 4500, category: "Freelance", paymentMethod: "UPI", date: dayThree, description: "College website mini project" },
    { id: "sample-3", type: "expense", amount: 3200, category: "Food", paymentMethod: "UPI", date: dayTwo, description: "Mess bill & canteen meals" },
    { id: "sample-4", type: "expense", amount: 1700, category: "Shopping", paymentMethod: "Card", date: dayFour, description: "Hoodie and notebooks" },
    { id: "sample-5", type: "expense", amount: 1250, category: "Entertainment", paymentMethod: "UPI", date: dayFive, description: "Weekend movie & snacks" },
    { id: "sample-6", type: "expense", amount: 850, category: "Transport", paymentMethod: "Cash", date: dayFive, description: "Metro card recharge & auto" },
    { id: "sample-7", type: "expense", amount: 1200, category: "Bills", paymentMethod: "UPI", date: dayOne, description: "Mobile & hostel Wi-Fi" },
    { id: "sample-8", type: "income", amount: 24000, category: "Salary", paymentMethod: "UPI", date: lastMonth + "-01", description: "Last month internship pay" },
    { id: "sample-9", type: "expense", amount: 4100, category: "Food", paymentMethod: "UPI", date: lastMonth + "-12", description: "Meals and groceries" },
    { id: "sample-10", type: "expense", amount: 2100, category: "Education", paymentMethod: "Card", date: lastMonth + "-18", description: "OJT reference books" },
    { id: "sample-11", type: "income", amount: 22000, category: "Salary", paymentMethod: "UPI", date: twoMonthsAgo + "-01", description: "Previous month stipend" },
    { id: "sample-12", type: "expense", amount: 5200, category: "Bills", paymentMethod: "UPI", date: twoMonthsAgo + "-05", description: "Hostel fee & utilities" }
  ];

  budgetsList = [
    { category: "Food", limit: 5000 },
    { category: "Shopping", limit: 2000 },
    { category: "Entertainment", limit: 1000 }
  ];

  var futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 60);
  var goalDateStr = futureDate.getFullYear() + "-" + padTwoDigits(futureDate.getMonth() + 1) + "-" + padTwoDigits(futureDate.getDate());

  goalsList = [
    { id: "sample-goal-1", name: "Buy a Laptop", targetAmount: 70000, savedAmount: 42000, targetDate: goalDateStr },
    { id: "sample-goal-2", name: "Emergency Fund", targetAmount: 15000, savedAmount: 6000, targetDate: goalDateStr }
  ];

  recurringList = [
    { id: "sample-rec-1", title: "Hostel Wi-Fi Plan", amount: 699, category: "Bills", dayOfMonth: 5, lastAddedMonth: thisMonth }
  ];

  saveAllDataToStorage();
  refreshAllViews();
  showToast("Sample data loaded!", "success");
}


// ============================================================================
// 10. SMART FEATURES (Alerts, Health Score, Monthly Comparison & Recurring)
// ============================================================================

// this function checks budgets and month-over-month spending to show alerts on the dashboard
function renderSmartAlerts() {
  var alertBox = document.getElementById("smartAlertsBox");
  var currentMonth = getMonthKey(0);
  var lastMonth = getMonthKey(-1);
  var alertsHtml = "";

  for (var i = 0; i < budgetsList.length; i++) {
    var budget = budgetsList[i];
    if (budget.limit <= 0) {
      continue;
    }
    var spent = getCategorySpentForMonth(budget.category, currentMonth);
    var percent = Math.round((spent / budget.limit) * 100);

    if (percent > 100) {
      alertsHtml += '<div class="alert-item danger">🚨 <strong>' + escapeHtml(budget.category) + "</strong> budget exceeded (" + percent + "% used: " + formatMoney(spent) + " / " + formatMoney(budget.limit) + ").</div>";
    } else if (percent >= 80) {
      alertsHtml += '<div class="alert-item">⚠️ <strong>' + escapeHtml(budget.category) + "</strong> budget is near limit (" + percent + "% used).</div>";
    }
  }

  var thisExpense = getMonthTotalByType(currentMonth, "expense");
  var prevExpense = getMonthTotalByType(lastMonth, "expense");
  if (prevExpense > 0 && thisExpense > prevExpense * 1.1) {
    var jumpPercent = Math.round(((thisExpense - prevExpense) / prevExpense) * 100);
    alertsHtml += '<div class="alert-item danger">📈 This month\'s spending is <strong>' + jumpPercent + "% higher</strong> than last month.</div>";
  }

  if (!alertsHtml) {
    alertsHtml = '<p class="empty-text">✅ No warnings right now. All budgets and spending trends look healthy.</p>';
  }
  alertBox.innerHTML = alertsHtml;
}

// this function calculates and displays the 0-100 Financial Health Score
function renderFinancialHealthScore() {
  var currentMonth = getMonthKey(0);
  var monthlyIncome = getMonthTotalByType(currentMonth, "income");
  var monthlyExpenses = getMonthTotalByType(currentMonth, "expense");

  var savingsPoints = 0;
  if (monthlyIncome > 0) {
    var savingsRate = (monthlyIncome - monthlyExpenses) / monthlyIncome;
    if (savingsRate >= 0.3) {
      savingsPoints = 50;
    } else if (savingsRate > 0) {
      savingsPoints = Math.round((savingsRate / 0.3) * 50);
    }
  }

  var budgetPoints = 0;
  if (budgetsList.length > 0) {
    var withinLimitCount = 0;
    for (var i = 0; i < budgetsList.length; i++) {
      var spent = getCategorySpentForMonth(budgetsList[i].category, currentMonth);
      if (spent <= budgetsList[i].limit) {
        withinLimitCount += 1;
      }
    }
    budgetPoints = Math.round((withinLimitCount / budgetsList.length) * 50);
  }

  var totalScore = savingsPoints + budgetPoints;
  var colorClass = "red";
  var adviceText = "Try cutting down non-essential expenses and setting realistic budgets.";

  if (totalScore >= 75) {
    colorClass = "green";
    adviceText = "Great discipline! Keep saving consistently toward your goals.";
  } else if (totalScore >= 45) {
    colorClass = "orange";
    adviceText = "Decent progress. Watch your top spending categories to reach 75+.";
  }

  var scorePill = document.getElementById("healthScoreValue");
  scorePill.className = "score-pill " + colorClass;
  scorePill.innerHTML = totalScore + " / 100";

  var scoreBar = document.getElementById("healthScoreBar");
  scoreBar.className = "progress-fill " + colorClass;
  scoreBar.style.width = totalScore + "%";

  var ringColor = colorClass === "green" ? "var(--income)" : (colorClass === "orange" ? "var(--warning)" : "var(--expense)");
  var scoreAngle = Math.round(totalScore * 3.6);
  document.getElementById("healthScoreRing").style.background =
    "conic-gradient(" + ringColor + " " + scoreAngle + "deg, var(--bg-muted) 0deg)";
  document.getElementById("healthRingNumber").innerHTML = String(totalScore);

  document.getElementById("healthScoreAdvice").innerHTML = adviceText;
  document.getElementById("healthScoreBreakdown").innerHTML =
    "Savings Rate Score: " + savingsPoints + "/50 • Budget Control Score: " + budgetPoints + "/50";
}

// this function compares this month's income, expenses and net savings with last month
function renderMonthlyComparisonBadges() {
  var thisMonth = getMonthKey(0);
  var lastMonth = getMonthKey(-1);

  if (dashPeriodMode === "allTime") {
    document.getElementById("dashIncomeCompare").innerHTML = '<span class="trend-chip flat">All recorded income</span>';
    document.getElementById("dashExpenseCompare").innerHTML = '<span class="trend-chip flat">All recorded expenses</span>';
    document.getElementById("dashSavingsCompare").innerHTML = "Across " + goalsList.length + " goal(s)";
    return;
  }

  var compareTarget = dashPeriodMode === "lastMonth" ? lastMonth : thisMonth;
  var comparePrev = dashPeriodMode === "lastMonth" ? getMonthKey(-2) : lastMonth;

  var thisInc = getMonthTotalByType(compareTarget, "income");
  var prevInc = getMonthTotalByType(comparePrev, "income");
  document.getElementById("dashIncomeCompare").innerHTML = buildCompareText(thisInc, prevInc, true);

  var thisExp = getMonthTotalByType(compareTarget, "expense");
  var prevExp = getMonthTotalByType(comparePrev, "expense");
  document.getElementById("dashExpenseCompare").innerHTML = buildCompareText(thisExp, prevExp, false);

  var thisNet = thisInc - thisExp;
  var prevNet = prevInc - prevExp;
  document.getElementById("dashSavingsCompare").innerHTML = "Net savings: " + buildCompareText(thisNet, prevNet, true);
}

// this function formats a percentage comparison pill with an up or down arrow
function buildCompareText(currentVal, previousVal, higherIsBetter) {
  if (previousVal === 0 && currentVal === 0) {
    return '<span class="trend-chip flat">0% vs prior month</span>';
  }
  if (previousVal === 0) {
    var newClass = higherIsBetter ? "up" : "down";
    return '<span class="trend-chip ' + newClass + '">↑ New vs prior month</span>';
  }
  var percentDiff = Math.round(((currentVal - previousVal) / Math.abs(previousVal)) * 100);
  var arrow = percentDiff >= 0 ? "↑ " : "↓ ";
  var isGood = higherIsBetter ? percentDiff >= 0 : percentDiff <= 0;
  var chipClass = isGood ? "up" : "down";
  return '<span class="trend-chip ' + chipClass + '">' + arrow + Math.abs(percentDiff) + "% vs prior month</span>";
}

// this function adds a new recurring monthly expense rule
function handleRecurringSubmit(event) {
  event.preventDefault();

  var titleText = document.getElementById("recTitleInput").value.trim();
  var amountVal = parseFloat(document.getElementById("recAmountInput").value);
  var categoryVal = document.getElementById("recCategoryInput").value;
  var dayVal = parseInt(document.getElementById("recDayInput").value, 10);

  if (!titleText || isNaN(amountVal) || amountVal <= 0 || isNaN(dayVal) || dayVal < 1 || dayVal > 28) {
    showToast("Enter valid title, amount (> 0), and day (1-28).", "error");
    return;
  }

  recurringList.push({
    id: createUniqueId("rec"),
    title: titleText,
    amount: Math.round(amountVal * 100) / 100,
    category: categoryVal,
    dayOfMonth: dayVal,
    lastAddedMonth: ""
  });

  saveData(STORAGE_KEYS.recurring, recurringList);
  document.getElementById("recurringForm").reset();
  document.getElementById("recDayInput").value = "1";

  var addedCount = processDueRecurringExpenses();
  if (addedCount > 0) {
    showToast("Recurring expense saved and added for this month!", "success");
  } else {
    showToast("Recurring expense scheduled", "success");
  }
  refreshAllViews();
}

// this function removes a recurring expense rule
function deleteRecurringRule(ruleId) {
  recurringList = recurringList.filter(function(item) {
    return item.id !== ruleId;
  });
  saveData(STORAGE_KEYS.recurring, recurringList);
  showToast("Recurring expense removed", "success");
  renderRecurringList();
}

// this function checks all recurring rules and auto-adds any due expense for this month
function processDueRecurringExpenses() {
  var today = new Date();
  var currentMonth = getMonthKey(0);
  var todayDay = today.getDate();
  var addedCount = 0;

  for (var i = 0; i < recurringList.length; i++) {
    var rule = recurringList[i];
    if (todayDay >= rule.dayOfMonth && rule.lastAddedMonth !== currentMonth) {
      var txDate = currentMonth + "-" + padTwoDigits(rule.dayOfMonth);
      transactionsList.push({
        id: createUniqueId("tx"),
        type: "expense",
        amount: rule.amount,
        category: rule.category,
        paymentMethod: "UPI",
        date: txDate,
        description: rule.title + " (Recurring)"
      });
      rule.lastAddedMonth = currentMonth;
      addedCount += 1;
    }
  }

  if (addedCount > 0) {
    saveData(STORAGE_KEYS.transactions, transactionsList);
    saveData(STORAGE_KEYS.recurring, recurringList);
  }
  return addedCount;
}

// this function renders all recurring monthly expense rules in the Transactions page
function renderRecurringList() {
  var container = document.getElementById("recurringList");
  if (recurringList.length === 0) {
    container.innerHTML = '<p class="empty-text">No recurring monthly expenses set.</p>';
    return;
  }

  var itemsHtml = "";
  for (var i = 0; i < recurringList.length; i++) {
    var item = recurringList[i];
    itemsHtml += '<div class="recurring-item">';
    itemsHtml += "<div><strong>" + escapeHtml(item.title) + "</strong> — " + formatMoney(item.amount);
    itemsHtml += ' <span class="badge badge-neutral">' + escapeHtml(item.category) + "</span>";
    itemsHtml += '<div class="muted-text">Due on day ' + item.dayOfMonth + " every month</div></div>";
    itemsHtml += '<button type="button" class="btn btn-small btn-danger" id="del-rec-' + i + '">Remove</button>';
    itemsHtml += "</div>";
  }

  container.innerHTML = itemsHtml;
  for (var j = 0; j < recurringList.length; j++) {
    (function(ruleId, idx) {
      document.getElementById("del-rec-" + idx).addEventListener("click", function() {
        deleteRecurringRule(ruleId);
      });
    })(recurringList[j].id, j);
  }
}


// ============================================================================
// 11. START-UP CODE (Event Listeners & Initial App Launch)
// ============================================================================

// this function attaches all static button, form, and navigation event listeners
function setupEventListeners() {
  var pageNames = ["dashboard", "transactions", "budgets", "analytics", "goals", "reports", "settings"];
  for (var i = 0; i < pageNames.length; i++) {
    (function(pageName) {
      document.getElementById("nav-" + pageName).addEventListener("click", function() {
        switchPage(pageName);
      });
    })(pageNames[i]);
  }

  document.getElementById("viewAllTxBtn").addEventListener("click", function() {
    switchPage("transactions");
  });

  setupDashboardInteractiveControls();

  document.getElementById("topbarAddBtn").addEventListener("click", function() {
    openTransactionModal("", "expense");
  });
  document.getElementById("floatingAddBtn").addEventListener("click", function() {
    openTransactionModal("", "expense");
  });
  document.getElementById("closeModalBtn").addEventListener("click", closeTransactionModal);
  document.getElementById("cancelModalBtn").addEventListener("click", closeTransactionModal);
  document.getElementById("transactionModal").addEventListener("click", function(event) {
    if (event.target === this) {
      closeTransactionModal();
    }
  });
  document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") {
      closeTransactionModal();
    }
  });
  document.getElementById("txTypeInput").addEventListener("change", function() {
    updateModalCategories(this.value, "");
  });
  document.getElementById("transactionForm").addEventListener("submit", handleTransactionSubmit);

  document.getElementById("txSearchInput").addEventListener("input", renderTransactionsTable);
  document.getElementById("txFilterDate").addEventListener("change", renderTransactionsTable);
  document.getElementById("txFilterCategory").addEventListener("change", renderTransactionsTable);
  document.getElementById("txFilterType").addEventListener("change", renderTransactionsTable);
  document.getElementById("txClearFiltersBtn").addEventListener("click", function() {
    document.getElementById("txSearchInput").value = "";
    document.getElementById("txFilterDate").value = "";
    document.getElementById("txFilterCategory").value = "all";
    document.getElementById("txFilterType").value = "all";
    renderTransactionsTable();
  });

  document.getElementById("recurringForm").addEventListener("submit", handleRecurringSubmit);
  document.getElementById("budgetForm").addEventListener("submit", handleBudgetSubmit);
  document.getElementById("budgetCancelBtn").addEventListener("click", resetBudgetForm);
  document.getElementById("goalForm").addEventListener("submit", handleGoalSubmit);

  document.getElementById("reportMonthInput").addEventListener("change", renderReports);
  document.getElementById("exportCsvBtn").addEventListener("click", exportMonthlyReportCsv);

  document.getElementById("sidebarThemeBtn").addEventListener("click", toggleThemeMode);
  document.getElementById("settingsThemeBtn").addEventListener("click", toggleThemeMode);
  document.getElementById("settingsCurrencySelect").addEventListener("change", handleCurrencyChange);
  document.getElementById("categoryForm").addEventListener("submit", handleAddCategory);
  document.getElementById("exportJsonBtn").addEventListener("click", exportAllDataJson);
  document.getElementById("importJsonInput").addEventListener("change", handleImportJson);
  document.getElementById("clearDataBtn").addEventListener("click", clearAllUserData);
  document.getElementById("loadSampleBtn").addEventListener("click", loadSampleData);
}

// this function runs when the page finishes loading
function startSpendWiseApp() {
  loadAllData();
  applyTheme();

  document.getElementById("settingsCurrencySelect").value = appSettings.currency;
  document.getElementById("reportMonthInput").value = getMonthKey(0);
  document.getElementById("currentDateLabel").innerHTML = new Date().toDateString();

  var autoAddedCount = processDueRecurringExpenses();
  setupEventListeners();
  refreshAllViews();

  if (autoAddedCount > 0) {
    showToast("Auto-added " + autoAddedCount + " recurring expense(s) for this month.", "success");
  }
}

// this function sets the active button class inside a group of button IDs
function setActiveButtonInGroup(buttonIds, activeId) {
  for (var i = 0; i < buttonIds.length; i++) {
    var btn = document.getElementById(buttonIds[i]);
    if (buttonIds[i] === activeId) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  }
}

// this function connects all interactive buttons, filters, and cards on the Dashboard
function setupDashboardInteractiveControls() {
  document.getElementById("privacyToggleBtn").addEventListener("click", function() {
    hideBalancesMode = !hideBalancesMode;
    this.innerHTML = hideBalancesMode ? "🙈 Show Amounts" : "👁️ Hide Amounts";
    renderDashboard();
  });

  document.getElementById("dashDemoBtn").addEventListener("click", loadSampleData);
  document.getElementById("dashFirstTxBtn").addEventListener("click", function() {
    openTransactionModal("", "expense");
  });

  document.getElementById("quickExpenseBtn").addEventListener("click", function() {
    openTransactionModal("", "expense");
  });
  document.getElementById("quickIncomeBtn").addEventListener("click", function() {
    openTransactionModal("", "income");
  });
  document.getElementById("quickBudgetBtn").addEventListener("click", function() {
    switchPage("budgets");
  });
  document.getElementById("quickGoalBtn").addEventListener("click", function() {
    switchPage("goals");
  });

  document.getElementById("kpiBalanceCard").addEventListener("click", function() {
    openTransactionsWithFilter("all", "all");
  });
  document.getElementById("kpiIncomeCard").addEventListener("click", function() {
    openTransactionsWithFilter("income", "all");
  });
  document.getElementById("kpiExpenseCard").addEventListener("click", function() {
    openTransactionsWithFilter("expense", "all");
  });
  document.getElementById("kpiSavingsCard").addEventListener("click", function() {
    switchPage("goals");
  });

  document.getElementById("dashManageBudgetsBtn").addEventListener("click", function() {
    switchPage("budgets");
  });
  document.getElementById("dashAllGoalsBtn").addEventListener("click", function() {
    switchPage("goals");
  });

  setupDashboardPeriodAndChartToggles();
}

// this function attaches click listeners to a group of toggle buttons
function bindToggleGroup(buttonIds, onSelectCallback) {
  for (var i = 0; i < buttonIds.length; i++) {
    (function(buttonId, index) {
      document.getElementById(buttonId).addEventListener("click", function() {
        setActiveButtonInGroup(buttonIds, buttonId);
        onSelectCallback(index);
      });
    })(buttonIds[i], i);
  }
}

// this function connects period, cashflow, breakdown, and recent-table toggles on the Dashboard
function setupDashboardPeriodAndChartToggles() {
  var periodModes = ["thisMonth", "lastMonth", "allTime"];
  bindToggleGroup(["periodThisMonth", "periodLastMonth", "periodAllTime"], function(index) {
    dashPeriodMode = periodModes[index];
    renderDashboard();
  });

  var rangeMonths = [3, 6, 12];
  bindToggleGroup(["cashflow3mBtn", "cashflow6mBtn", "cashflow12mBtn"], function(index) {
    dashCashflowMonths = rangeMonths[index];
    renderDashboardCharts();
  });

  var chartTypes = ["bar", "line"];
  bindToggleGroup(["cashflowBarBtn", "cashflowLineBtn"], function(index) {
    dashCashflowChartType = chartTypes[index];
    renderDashboardCharts();
  });

  var breakdownModes = ["category", "method"];
  bindToggleGroup(["breakdownCatBtn", "breakdownMethodBtn"], function(index) {
    dashBreakdownMode = breakdownModes[index];
    renderDashboardCharts();
  });

  var recentFilters = ["all", "income", "expense"];
  bindToggleGroup(["recentAllBtn", "recentIncomeBtn", "recentExpenseBtn"], function(index) {
    dashRecentFilter = recentFilters[index];
    renderRecentTransactions();
  });
}

document.addEventListener("DOMContentLoaded", startSpendWiseApp);
