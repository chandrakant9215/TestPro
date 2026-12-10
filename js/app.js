/**
 * TestPro Core Application Orchestrator (js/app.js)
 * ---------------------------------------------------------------------------
 * Dynamically hydrates branding, Light/Dark CSS theme tokens, SSC & Railway
 * sections from js/config.js, loads data/tests.json, and coordinates views.
 */

import { CONFIG } from "./config.js";
import { authService } from "./auth.js";
import {
  ExamEngine,
  computeLeaderboard,
  formatMarks,
  formatTimeMMSS,
  getLocalizedText,
  getSectionMeta,
  getTestRules,
  renderLeaderboardRows,
  syncSegmentedSlider
} from "./exam.js";

class TestProApp {
  constructor() {
    this.tests = [];
    this.testsLoaded = false;
    this.activeSectionId = (CONFIG.sections && CONFIG.sections[0]?.id) || "ssc";
    this.currentView = "dashboard";
    this.hubTab = "history";
    this.deferredInstallPrompt = null;
    this.dropdownOpen = false;
    this.currentTheme = this._resolveInitialTheme();
    this.displayedStats = { attempts: 0, accuracy: 0, streak: 0, bookmarks: 0 };

    this._cacheDom();
    this._applyTheme(this.currentTheme, false);
    this._applyConfig();
    this._bindGlobalEvents();

    this.examEngine = new ExamEngine({
      onNavigateView: (view) => this.navigateView(view),
      onAttemptSaved: () => this._refreshDashboardData(),
      onNotify: (msg) => this.showToast(msg),
      onRequestGoogleLogin: () => this.handleGoogleSignIn()
    });
  }

  _cacheDom() {
    this.dom = {
      navbar: document.getElementById("appNavbar"),
      brandHomeBtn: document.getElementById("brandHomeBtn"),
      brandLogoIcon: document.getElementById("brandLogoIcon"),
      brandName: document.getElementById("brandName"),
      brandSubtext: document.getElementById("brandSubtext"),
      heroTagline: document.getElementById("heroTagline"),
      streakBadgeBtn: document.getElementById("streakBadgeBtn"),
      streakBadgeText: document.getElementById("streakBadgeText"),
      themeToggleBtn: document.getElementById("themeToggleBtn"),
      examThemeToggleBtn: document.getElementById("examThemeToggleBtn"),
      installAppBtn: document.getElementById("installAppBtn"),
      authSlot: document.getElementById("authSlot"),

      statAttempts: document.getElementById("statAttempts"),
      statAccuracy: document.getElementById("statAccuracy"),
      statStreak: document.getElementById("statStreak"),
      statBookmarks: document.getElementById("statBookmarks"),

      categoryTabs: document.getElementById("categoryTabs"),
      activeSectionBanner: document.getElementById("activeSectionBanner"),
      activeSectionLogo: document.getElementById("activeSectionLogo"),
      activeSectionTitle: document.getElementById("activeSectionTitle"),
      activeSectionSubtitle: document.getElementById("activeSectionSubtitle"),
      testsCountLabel: document.getElementById("testsCountLabel"),
      testsGrid: document.getElementById("testsGrid"),

      views: {
        dashboard: document.getElementById("viewDashboard"),
        instructions: document.getElementById("viewInstructions"),
        exam: document.getElementById("viewExam"),
        analytics: document.getElementById("viewAnalytics"),
        myAnalytics: document.getElementById("viewMyAnalytics")
      },

      myAnalyticsBackBtn: document.getElementById("myAnalyticsBackBtn"),
      myAnalyticsSubtitle: document.getElementById("myAnalyticsSubtitle"),
      myAnalyticsExportBtn: document.getElementById("myAnalyticsExportBtn"),
      myHubTabsWrap: document.querySelector(".my-hub-tabs"),
      myHubContent: document.getElementById("myHubContent"),

      infoModal: document.getElementById("infoModal"),
      infoModalTitle: document.getElementById("infoModalTitle"),
      infoModalBody: document.getElementById("infoModalBody"),
      infoModalCloseBtn: document.getElementById("infoModalCloseBtn"),
      toastContainer: document.getElementById("toastContainer")
    };
  }

  _resolveInitialTheme() {
    const key = CONFIG.features.themeStorageKey || "testpro_theme";
    try {
      const saved = localStorage.getItem(key);
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      // Ignore storage access restrictions
    }
    if (CONFIG.features.defaultTheme === "dark" || CONFIG.features.defaultTheme === "light") {
      return CONFIG.features.defaultTheme;
    }
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  }

  _applyTheme(theme, persist = true) {
    this.currentTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", this.currentTheme);

    if (persist) {
      try {
        localStorage.setItem(CONFIG.features.themeStorageKey || "testpro_theme", this.currentTheme);
      } catch {
        // Ignore storage write errors
      }
    }

    const palette = this.currentTheme === "dark" && CONFIG.themeDark ? CONFIG.themeDark : CONFIG.theme;
    const rootStyle = document.documentElement.style;
    const cssVarMap = {
      "--bg": palette.background,
      "--surface": palette.surface,
      "--well": palette.well || palette.neutral,
      "--border": palette.border,
      "--primary": palette.primary,
      "--primary-end": palette.primaryEnd,
      "--primary-hover": palette.primaryHover,
      "--soft-tint": palette.softTint,
      "--emerald": palette.emerald,
      "--rose": palette.rose,
      "--violet": palette.violet,
      "--amber": palette.amber,
      "--neutral": palette.neutral,
      "--text-primary": palette.textPrimary,
      "--text-secondary": palette.textSecondary,
      "--text-muted": palette.textMuted
    };
    Object.entries(cssVarMap).forEach(([k, v]) => {
      if (v) rootStyle.setProperty(k, v);
    });

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", this.currentTheme === "dark" ? palette.background : palette.primary);
    }

    [this.dom?.themeToggleBtn, this.dom?.examThemeToggleBtn].forEach((btn) => {
      if (btn) {
        btn.setAttribute("aria-pressed", String(this.currentTheme === "dark"));
        btn.title = this.currentTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
      }
    });
  }

  _toggleTheme() {
    const next = this.currentTheme === "dark" ? "light" : "dark";
    this._applyTheme(next, true);
  }

  _applyConfig() {
    const { branding, features } = CONFIG;
    document.title = `${branding.appName} — ${branding.tagline}`;

    this.dom.brandLogoIcon.innerHTML = branding.logoIconSvg;
    this.dom.brandName.textContent = branding.logoText || branding.appName;
    this.dom.brandSubtext.textContent = branding.logoSubtext || "";
    this.dom.heroTagline.textContent = branding.tagline;

    if (!features.enablePWAInstall) {
      this.dom.installAppBtn.hidden = true;
    }
  }

  _bindGlobalEvents() {
    this.dom.brandHomeBtn.addEventListener("click", () => this.navigateView("dashboard"));
    this.dom.streakBadgeBtn.addEventListener("click", () => this.openMyAnalytics("history"));
    this.dom.myAnalyticsBackBtn.addEventListener("click", () => this.navigateView("dashboard"));
    this.dom.myAnalyticsExportBtn.addEventListener("click", () => this.downloadBackup());
    this.dom.infoModalCloseBtn.addEventListener("click", () => {
      this.dom.infoModal.hidden = true;
    });

    this.dom.themeToggleBtn.addEventListener("click", () => this._toggleTheme());
    this.dom.examThemeToggleBtn.addEventListener("click", () => this._toggleTheme());

    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
        try {
          if (!localStorage.getItem(CONFIG.features.themeStorageKey || "testpro_theme")) {
            this._applyTheme(e.matches ? "dark" : "light", false);
          }
        } catch {
          // Ignore
        }
      });
    }

    document.querySelectorAll("[data-hub-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.hubTab = btn.dataset.hubTab;
        document.querySelectorAll("[data-hub-tab]").forEach((b) =>
          b.classList.toggle("active", b.dataset.hubTab === this.hubTab)
        );
        syncSegmentedSlider(this.dom.myHubTabsWrap);
        this._renderMyHubContent();
      });
    });

    document.addEventListener("click", (e) => {
      if (this.dropdownOpen && !this.dom.authSlot.contains(e.target)) {
        this.dropdownOpen = false;
        this._syncDropdownVisibility();
      }
    });

    window.addEventListener("resize", () => {
      this._positionSectionIndicator();
      syncSegmentedSlider(this.dom.myHubTabsWrap);
      syncSegmentedSlider(document.querySelector("#viewInstructions .segmented-control"));
    });

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
      if (CONFIG.features.enablePWAInstall) {
        this.dom.installAppBtn.hidden = false;
      }
    });

    this.dom.installAppBtn.addEventListener("click", async () => {
      if (this.deferredInstallPrompt) {
        this.deferredInstallPrompt.prompt();
        const choice = await this.deferredInstallPrompt.userChoice;
        if (choice?.outcome === "accepted") {
          this.showToast(`${CONFIG.branding.appName} installed!`);
          this.dom.installAppBtn.hidden = true;
        }
        this.deferredInstallPrompt = null;
      } else {
        this.openInfoModal(
          `Install ${CONFIG.branding.appName}`,
          `<p>To install this app on your device, open your browser menu and choose <strong>Add to Home Screen</strong> or <strong>Install App</strong>.</p>`
        );
      }
    });
  }

  async bootstrap() {
    this._registerServiceWorker();
    this._renderSectionTabs();
    this._renderActiveSectionBanner();

    authService.onAuthChange((authState) => {
      this._renderAuthSlot(authState);
      this._refreshDashboardData();
      this.examEngine.refreshAuthBanner();
      if (this.currentView === "myAnalytics") {
        this._renderMyHubContent();
      }
    });

    await Promise.all([authService.init(), this._loadTests()]);
    this._refreshDashboardData();
  }

  _registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("[TestPro SW] Registration skipped:", err?.message || err);
      });
    }
  }

  async _loadTests() {
    try {
      const response = await fetch(CONFIG.data.testsUrl, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      this.tests = Array.isArray(payload.tests) ? payload.tests : [];
      this.testsLoaded = true;
      this._renderTestsGrid(true);
    } catch (err) {
      console.error("[TestPro] Failed to load tests.json:", err);
      this.dom.testsCountLabel.textContent = "Unable to load tests";
      this.dom.testsGrid.innerHTML = `
        <div class="surface-card" style="padding:24px; grid-column:1/-1;">
          <strong>Could not load test bank.</strong>
          <p class="muted-text" style="margin-top:6px;">Ensure <code>${CONFIG.data.testsUrl}</code> is served over HTTP/HTTPS.</p>
        </div>
      `;
    }
  }

  navigateView(viewName) {
    this.currentView = viewName;
    Object.entries(this.dom.views).forEach(([key, el]) => {
      const active = key === viewName;
      el.hidden = !active;
      el.classList.toggle("view-active", active);
    });

    this.dom.navbar.hidden = viewName === "exam";
    if (viewName === "dashboard") {
      window.requestAnimationFrame(() => this._positionSectionIndicator());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  _renderSectionTabs() {
    const sections = CONFIG.sections || [];
    this.dom.categoryTabs.dataset.activeSection = this.activeSectionId;
    this.dom.categoryTabs.innerHTML = `<span class="tab-indicator" aria-hidden="true"></span>`;

    sections.forEach((sec) => {
      const isActive = sec.id === this.activeSectionId;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cat-tab${isActive ? " active" : ""}`;
      btn.dataset.sectionId = sec.id;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(isActive));
      btn.innerHTML = `<span class="cat-tab-icon">${sec.logoSvg}</span><span></span>`;
      btn.querySelector("span:last-child").textContent = sec.label;

      btn.addEventListener("click", () => {
        if (this.activeSectionId === sec.id) return;
        this.activeSectionId = sec.id;
        this.dom.categoryTabs.dataset.activeSection = sec.id;
        this.dom.categoryTabs.querySelectorAll(".cat-tab").forEach((el) => {
          const act = el.dataset.sectionId === sec.id;
          el.classList.toggle("active", act);
          el.setAttribute("aria-selected", String(act));
        });
        this._positionSectionIndicator();
        this._renderActiveSectionBanner();
        this._renderTestsGrid(true);
      });

      this.dom.categoryTabs.appendChild(btn);
    });

    window.requestAnimationFrame(() => this._positionSectionIndicator());
  }

  _renderActiveSectionBanner() {
    const sec = getSectionMeta(this.activeSectionId);
    if (this.dom.activeSectionBanner) {
      this.dom.activeSectionBanner.dataset.section = sec.id;
    }
    this.dom.activeSectionLogo.innerHTML = sec.logoSvg;
    this.dom.activeSectionLogo.classList.toggle("is-railway", sec.id === "railway");
    this.dom.activeSectionTitle.textContent = sec.fullTitle || sec.label;
    this.dom.activeSectionSubtitle.textContent = sec.subtitle || "";
  }

  _positionSectionIndicator() {
    const container = this.dom.categoryTabs;
    const indicator = container?.querySelector(".tab-indicator");
    const activeBtn = container?.querySelector(".cat-tab.active");
    if (!indicator || !activeBtn) return;
    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  }

  _animateCountUp(el, fromVal, toVal, suffix = "") {
    if (!el) return;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || fromVal === toVal) {
      el.textContent = `${toVal}${suffix}`;
      return;
    }

    const start = performance.now();
    const duration = 460;
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(fromVal + (toVal - fromVal) * eased);
      el.textContent = `${current}${suffix}`;
      if (progress < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }

  _refreshDashboardData() {
    const stats = authService.getStats();

    this._animateCountUp(this.dom.statAttempts, this.displayedStats.attempts, stats.totalAttempts);
    this._animateCountUp(this.dom.statAccuracy, this.displayedStats.accuracy, stats.avgAccuracy, "%");
    this._animateCountUp(this.dom.statStreak, this.displayedStats.streak, stats.streak, "d");
    this._animateCountUp(this.dom.statBookmarks, this.displayedStats.bookmarks, stats.bookmarksCount);

    this.displayedStats = {
      attempts: stats.totalAttempts,
      accuracy: stats.avgAccuracy,
      streak: stats.streak,
      bookmarks: stats.bookmarksCount
    };

    this.dom.streakBadgeText.textContent = stats.streak > 0
      ? `${stats.streak}d Streak`
      : `${stats.uniqueTests} Tests`;

    this._renderTestsGrid(false);
  }

  _renderTestsGrid(animateCards = false) {
    if (!this.testsLoaded) return;
    const activeKey = this.activeSectionId.toLowerCase();
    const filtered = this.tests.filter(
      (t) => String(t.section || t.category || "").trim().toLowerCase() === activeKey
    );

    const activeMeta = getSectionMeta(this.activeSectionId);
    this.dom.testsCountLabel.textContent = `${filtered.length} ${activeMeta.label} ${filtered.length === 1 ? "Test" : "Tests"}`;
    this.dom.testsGrid.innerHTML = "";

    if (!filtered.length) {
      this.dom.testsGrid.innerHTML = `
        <div class="surface-card" style="padding:28px; grid-column:1/-1; text-align:center;">
          <strong>No mock tests in "${activeMeta.label}" yet.</strong>
          <p class="muted-text" style="margin-top:6px;">Add a test block with <code>"section": "${activeMeta.id}"</code> inside <code>data/tests.json</code> to publish it automatically.</p>
        </div>
      `;
      return;
    }

    filtered.forEach((test, idx) => {
      const rules = getTestRules(test);
      const qCount = test.questions.length;
      const totalMarks = Number((qCount * rules.positiveMarks).toFixed(2));
      const latestAttempt = authService.getLatestAttempt(test.id);
      const bestAttempt = authService.getBestAttempt(test.id);
      const section = getSectionMeta(test.section || test.category);

      const card = document.createElement("article");
      card.className = `test-card${animateCards ? " animate-enter" : ""}`;
      card.dataset.cat = section.id;
      card.style.setProperty("--stagger", String(idx));

      const badgeClass = section.id === "railway" ? "badge-railway" : "badge-soft";
      const primaryBtnClass = section.id === "railway" ? "btn-railway" : "btn-primary";
      const scoreBadge = latestAttempt
        ? `<span class="badge badge-emerald mono-num">Last: ${formatMarks(latestAttempt.score)}/${formatMarks(latestAttempt.maxScore)}</span>`
        : `<span class="badge badge-neutral">New</span>`;

      const scoreRatio = bestAttempt && bestAttempt.maxScore > 0
        ? Math.max(0, Math.min(100, Math.round((bestAttempt.score / bestAttempt.maxScore) * 100)))
        : 0;

      const progressMarkup = bestAttempt
        ? `
          <div class="card-score-progress">
            <div class="card-score-meta">
              <span>Best Score</span>
              <span class="mono-num">${formatMarks(bestAttempt.score)}/${formatMarks(bestAttempt.maxScore)} (${scoreRatio}%)</span>
            </div>
            <div class="card-progress-track">
              <div class="card-progress-fill" style="width:${scoreRatio}%"></div>
            </div>
          </div>
        `
        : "";

      card.innerHTML = `
        <div>
          <div class="test-card-top">
            <span class="badge ${badgeClass} cat-badge-with-icon">${section.logoSvg}<span></span></span>
            ${scoreBadge}
          </div>
          <h3 class="test-title"></h3>
        </div>
        <div class="test-specs">
          <div class="spec-row"><span>Questions</span><strong>${qCount}</strong></div>
          <div class="spec-row"><span>Total Marks</span><strong>${formatMarks(totalMarks)}</strong></div>
          <div class="spec-row"><span>Duration</span><strong>${rules.durationMinutes} min</strong></div>
          <div class="spec-row"><span>Marking</span><strong>+${formatMarks(rules.positiveMarks)} / -${formatMarks(rules.negativeMarks)}</strong></div>
        </div>
        ${progressMarkup}
        <div class="test-card-actions"></div>
      `;

      card.querySelector(".cat-badge-with-icon span").textContent = section.label;
      card.querySelector(".test-title").textContent = test.title;
      const actions = card.querySelector(".test-card-actions");

      if (latestAttempt) {
        const reattemptBtn = document.createElement("button");
        reattemptBtn.type = "button";
        reattemptBtn.className = "btn btn-outline";
        reattemptBtn.textContent = "Re-attempt";
        reattemptBtn.addEventListener("click", () => this.examEngine.openInstructions(test));

        const analysisBtn = document.createElement("button");
        analysisBtn.type = "button";
        analysisBtn.className = `btn ${primaryBtnClass}`;
        analysisBtn.textContent = "Analysis";
        analysisBtn.addEventListener("click", () => this.examEngine.showAnalytics(latestAttempt, test));

        actions.append(reattemptBtn, analysisBtn);
      } else {
        const startBtn = document.createElement("button");
        startBtn.type = "button";
        startBtn.className = `btn ${primaryBtnClass}`;
        startBtn.textContent = "Start Test";
        startBtn.addEventListener("click", () => this.examEngine.openInstructions(test));
        actions.appendChild(startBtn);
      }

      this.dom.testsGrid.appendChild(card);
    });
  }

  _renderAuthSlot(authState) {
    this.dom.authSlot.innerHTML = "";
    this.dropdownOpen = false;

    if (authState.isLoggedIn && authState.user) {
      const { displayName, email, photoURL } = authState.user;
      const initials = (displayName || "T")
        .split(" ")
        .slice(0, 2)
        .map((p) => p[0])
        .join("")
        .toUpperCase();

      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "profile-pill";
      pill.setAttribute("aria-expanded", "false");
      pill.innerHTML = photoURL
        ? `<img class="profile-avatar" src="${photoURL}" alt="${displayName}" referrerpolicy="no-referrer" /><span class="profile-name"></span>`
        : `<span class="profile-avatar">${initials}</span><span class="profile-name"></span>`;
      pill.querySelector(".profile-name").textContent = displayName;

      const dropdown = this._buildAccountDropdown({
        title: displayName,
        subtitle: email,
        showSignOut: true
      });

      pill.addEventListener("click", (e) => {
        e.stopPropagation();
        this.dropdownOpen = !this.dropdownOpen;
        pill.setAttribute("aria-expanded", String(this.dropdownOpen));
        this._syncDropdownVisibility();
      });

      this.dom.authSlot.append(pill, dropdown);
      return;
    }

    const guestMenuBtn = document.createElement("button");
    guestMenuBtn.type = "button";
    guestMenuBtn.className = "btn btn-outline btn-sm";
    guestMenuBtn.textContent = "My Analytics";
    guestMenuBtn.addEventListener("click", () => this.openMyAnalytics("history"));
    this.dom.authSlot.appendChild(guestMenuBtn);

    if (CONFIG.features.enableGoogleLogin) {
      const googleBtn = document.createElement("button");
      googleBtn.type = "button";
      googleBtn.id = "googleSignInBtn";
      googleBtn.className = "google-btn";
      googleBtn.innerHTML = `
        <svg viewBox="0 0 24 24" class="icon-16" aria-hidden="true">
          <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"/>
        </svg>
        <span>Continue with Google</span>
      `;
      googleBtn.addEventListener("click", () => this.handleGoogleSignIn());
      this.dom.authSlot.appendChild(googleBtn);
    }
  }

  _buildAccountDropdown({ title, subtitle, showSignOut }) {
    const dropdown = document.createElement("div");
    dropdown.className = "profile-dropdown";
    dropdown.hidden = true;

    dropdown.innerHTML = `
      <div class="dropdown-user-meta">
        <strong></strong>
        <span></span>
      </div>
      <button type="button" class="dropdown-item" data-dd="analytics">My Analytics</button>
      <button type="button" class="dropdown-item" data-dd="backup">Export Backup</button>
      ${showSignOut ? `<button type="button" class="dropdown-item danger" data-dd="signout">Sign Out</button>` : ""}
    `;
    dropdown.querySelector(".dropdown-user-meta strong").textContent = title;
    dropdown.querySelector(".dropdown-user-meta span").textContent = subtitle;

    dropdown.querySelector('[data-dd="analytics"]').addEventListener("click", () => {
      this.dropdownOpen = false;
      this._syncDropdownVisibility();
      this.openMyAnalytics("history");
    });

    dropdown.querySelector('[data-dd="backup"]').addEventListener("click", () => {
      this.dropdownOpen = false;
      this._syncDropdownVisibility();
      this.downloadBackup();
    });

    const signOutBtn = dropdown.querySelector('[data-dd="signout"]');
    if (signOutBtn) {
      signOutBtn.addEventListener("click", async () => {
        this.dropdownOpen = false;
        await authService.signOutUser();
        this.showToast("Signed out. Switched to Guest Mode.");
      });
    }

    return dropdown;
  }

  _syncDropdownVisibility() {
    const dd = this.dom.authSlot.querySelector(".profile-dropdown");
    if (dd) dd.hidden = !this.dropdownOpen;
  }

  async handleGoogleSignIn() {
    const res = await authService.signInWithGoogle();
    if (res.ok) {
      this.showToast(`Signed in as ${res.user.displayName || "Google User"}`);
      return;
    }

    if (res.reason === "firebase_unconfigured") {
      this.openInfoModal(
        "Guest Mode Active",
        `<p>Your progress is automatically saved in <strong>localStorage</strong> right now.</p>
         <p style="margin-top:10px;">To enable Google Sign-In and Firestore Cloud Sync across devices, add your Firebase project credentials inside <code>js/config.js</code> under <code>firebase</code>.</p>`
      );
      return;
    }

    if (res.reason === "error") {
      this.showToast(res.message || "Could not complete Google Sign-In.");
    }
  }

  openMyAnalytics(initialTab = "history") {
    this.hubTab = initialTab;
    document.querySelectorAll("[data-hub-tab]").forEach((b) =>
      b.classList.toggle("active", b.dataset.hubTab === this.hubTab)
    );
    const authState = authService.getAuthState();
    this.dom.myAnalyticsSubtitle.textContent = authState.isLoggedIn
      ? `Synced to Google Account (${authState.user.email})`
      : "Stored locally in Guest Mode — export anytime or sign in with Google to sync.";

    this._renderMyHubContent();
    this.navigateView("myAnalytics");
    window.requestAnimationFrame(() => syncSegmentedSlider(this.dom.myHubTabsWrap));
  }

  _renderMyHubContent() {
    const container = this.dom.myHubContent;
    container.innerHTML = "";

    if (this.hubTab === "history") {
      const attempts = authService.getAttempts();
      if (!attempts.length) {
        container.innerHTML = `
          <div class="surface-card" style="padding:28px; text-align:center;">
            <strong>No test attempts yet.</strong>
            <p class="muted-text" style="margin-top:6px;">Complete any mock test on the dashboard to see your score history and detailed solutions here.</p>
          </div>
        `;
        return;
      }

      attempts.forEach((attempt) => {
        const test = this.tests.find((t) => t.id === attempt.testId);
        const section = getSectionMeta(attempt.section || attempt.category);
        const lb = computeLeaderboard(attempt, test);
        const row = document.createElement("div");
        row.className = "surface-card history-row";
        const when = new Date(attempt.submittedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
        row.innerHTML = `
          <div>
            <span class="badge ${section.id === "railway" ? "badge-railway" : "badge-soft"} cat-badge-with-icon">${section.logoSvg}<span>${section.label}</span></span>
            <h3 style="margin:8px 0 4px; font-size:1.02rem;"></h3>
            <p class="muted-text">${when} • Time: ${formatTimeMMSS(attempt.timeTakenSeconds)}</p>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <div class="metric-box tone-blue"><span>Score</span><strong>${formatMarks(attempt.score)} / ${formatMarks(attempt.maxScore)}</strong></div>
            <div class="metric-box tone-amber"><span>Rank</span><strong>#${lb.rank}</strong></div>
            <div class="metric-box tone-emerald"><span>Accuracy</span><strong>${attempt.accuracy}%</strong></div>
            <button type="button" class="btn btn-primary btn-sm" ${test ? "" : "disabled"}>View Analysis</button>
          </div>
        `;
        row.querySelector("h3").textContent = attempt.testTitle || attempt.testId;
        const viewBtn = row.querySelector("button");
        if (test) {
          viewBtn.addEventListener("click", () => this.examEngine.showAnalytics(attempt, test));
        }
        container.appendChild(row);
      });
      return;
    }

    if (this.hubTab === "leaderboard") {
      const attempts = authService.getAttempts();
      if (!attempts.length) {
        container.innerHTML = `
          <div class="surface-card" style="padding:28px; text-align:center;">
            <strong>Complete a mock test to unlock your Leaderboard rank!</strong>
            <p class="muted-text" style="margin-top:6px;">Your Rank, Percentile, and live standing against peers appear here right after your first attempt.</p>
          </div>
        `;
        return;
      }

      const seenTests = new Set();
      attempts.forEach((attempt) => {
        if (seenTests.has(attempt.testId)) return;
        seenTests.add(attempt.testId);
        const test = this.tests.find((t) => t.id === attempt.testId);
        const bestAttempt = authService.getBestAttempt(attempt.testId) || attempt;
        const lb = computeLeaderboard(bestAttempt, test);
        const section = getSectionMeta(bestAttempt.section || bestAttempt.category);

        const card = document.createElement("section");
        card.className = "surface-card leaderboard-card";
        card.innerHTML = `
          <div class="leaderboard-head">
            <div>
              <span class="badge ${section.id === "railway" ? "badge-railway" : "badge-soft"} cat-badge-with-icon" style="margin-bottom:6px;">${section.logoSvg}<span>${section.label}</span></span>
              <h3></h3>
              <p class="muted-text">${lb.totalParticipants} Aspirants • Best Score: ${formatMarks(bestAttempt.score)} / ${formatMarks(bestAttempt.maxScore)}</p>
            </div>
            <span class="badge badge-amber mono-num">Rank #${lb.rank} • ${lb.percentile}%ile</span>
          </div>
          <div class="leaderboard-list"></div>
        `;
        card.querySelector("h3").textContent = bestAttempt.testTitle || bestAttempt.testId;
        renderLeaderboardRows(card.querySelector(".leaderboard-list"), lb, bestAttempt.maxScore);
        container.appendChild(card);
      });
      return;
    }

    const bookmarks = authService.getBookmarks();
    if (!bookmarks.length) {
      container.innerHTML = `
        <div class="surface-card" style="padding:28px; text-align:center;">
          <strong>No bookmarked questions yet.</strong>
          <p class="muted-text" style="margin-top:6px;">Tap the Bookmark button during a test or in Solution Review to save key GK questions here.</p>
        </div>
      `;
      return;
    }

    bookmarks.forEach((bm) => {
      const test = this.tests.find((t) => t.id === bm.testId);
      const question = test?.questions.find((q) => String(q.id) === String(bm.questionId));
      if (!test || !question) return;

      const section = getSectionMeta(test.section || test.category);
      const lang = CONFIG.features.defaultLanguage || "en";
      const options = getLocalizedText(question, "options", lang);
      const card = document.createElement("article");
      card.className = "surface-card solution-card";
      card.innerHTML = `
        <div class="solution-card-head">
          <span class="badge ${section.id === "railway" ? "badge-railway" : "badge-soft"} cat-badge-with-icon">${section.logoSvg}<span>${section.label} • ${test.title}</span></span>
          <button type="button" class="btn btn-outline btn-sm">Remove Bookmark</button>
        </div>
        <p class="question-stem" style="margin:0; font-size:1rem;"></p>
        <div class="explanation-box">
          <strong>Answer: <span class="ans-text"></span></strong>
          <div class="exp-text"></div>
        </div>
      `;
      const stemEl = card.querySelector(".question-stem");
      stemEl.setAttribute("lang", lang);
      stemEl.textContent = getLocalizedText(question, "question", lang);

      const ansEl = card.querySelector(".ans-text");
      ansEl.setAttribute("lang", lang);
      ansEl.textContent = options[question.correctIndex];

      const expEl = card.querySelector(".exp-text");
      expEl.setAttribute("lang", lang);
      expEl.textContent = getLocalizedText(question, "explanation", lang);
      card.querySelector("button").addEventListener("click", async () => {
        await authService.toggleBookmark(test.id, question.id);
        this._renderMyHubContent();
        this.showToast("Bookmark removed");
      });
      container.appendChild(card);
    });
  }

  downloadBackup() {
    const data = authService.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${CONFIG.branding.appName.toLowerCase()}-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    this.showToast("Backup downloaded (.json)");
  }

  openInfoModal(title, htmlBody) {
    this.dom.infoModalTitle.textContent = title;
    this.dom.infoModalBody.innerHTML = htmlBody;
    this.dom.infoModal.hidden = false;
  }

  showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    this.dom.toastContainer.appendChild(toast);
    window.setTimeout(() => toast.remove(), 3200);
  }
}

const app = new TestProApp();
app.bootstrap();
