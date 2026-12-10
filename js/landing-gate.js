/**
 * TestPro Auth Gate & Interactive Landing Showcase (js/landing-gate.js)
 * ---------------------------------------------------------------------------
 * Displays an interactive overview of TestPro before authentication/profile
 * completion, and unlocks the mock tests catalog once ready.
 */

const SHOWCASE_FEATURES = {
  cbt: {
    badge: "Real CBT Interface",
    title: "Authentic SSC & Railway Exam Simulation",
    description:
      "Navigate seamlessly across questions with a 5-state Question Palette (Answered, Not Answered, Marked for Review, Answered & Marked, and Not Visited), Clear Response, and tactile option cards.",
    highlights: [
      "Split-pane Question Palette on desktop & slide-over drawer on mobile",
      "Instant jump to any question number with live status counts",
      "Keyboard-friendly radio options & submit summary confirmation"
    ],
    previewTitle: "Question Palette Preview",
    previewStats: ["Answered", "Marked", "Not Visited", "Submit Summary"]
  },
  bilingual: {
    badge: "Bilingual EN / HI",
    title: "Instant English & Hindi (Devanagari) Switching",
    description:
      "Switch between English and Hindi before or mid-exam with a single click—your selected options, bookmarks, and remaining timer remain completely intact.",
    highlights: [
      "Clean Inter + Hind Devanagari typography for effortless reading",
      "Bilingual question stems, options, and post-test explanations",
      "Dedicated EN / HI toggle in both Exam & Solution Review"
    ],
    previewTitle: "Live Language Toggle",
    previewStats: ["EN • English", "HI • हिन्दी", "Zero Reset", "Dual Solutions"]
  },
  online: {
    badge: "Online Live CBT",
    title: "Live Online CBT with Cloud & Session Sync",
    description:
      "Take verified SSC & Railway mock tests over a live connection with real-time test delivery, instant result syncing, and seamless progress persistence across devices.",
    highlights: [
      "Live connectivity verification before starting or submitting any test",
      "Real-time score, rank, and bookmark sync to your account",
      "Automatic local backup with one-click JSON export anytime"
    ],
    previewTitle: "Online Live CBT",
    previewStats: ["Live Server Sync", "Verified Submit", "Local Backup", "Cloud Sync"]
  },
  timer: {
    badge: "Smart Timer Controls",
    title: "Precision Countdown with Pause & Resume",
    description:
      "Track your pace with a tabular-nums countdown timer that alerts below 01:00 and auto-submits at 00:00—plus a Pause/Resume button that blurs questions when you step away.",
    highlights: [
      "Freezes remaining seconds accurately when paused",
      "Blurs & locks question canvas during breaks for fair practice",
      "Tracks per-question time spent for post-test insights"
    ],
    previewTitle: "Exam Timer Controls",
    previewStats: ["10:00 MM:SS", "Pause / Resume", "Privacy Blur", "Auto-Submit"]
  },
  leaderboard: {
    badge: "Live Analytics",
    title: "Scorecard Rings, Rank, Percentile & Leaderboard",
    description:
      "Review animated Score and Accuracy rings, 8 color-coded performance cards, peer Leaderboard standings, and filterable solutions right after submission.",
    highlights: [
      "Rank #1 Gold, #2 Silver, #3 Bronze & highlighted Your Rank row",
      "Filter solutions by All, Correct, Incorrect, Unattempted, or Bookmarked",
      "Automatic SSC / Railway section selection from your profile"
    ],
    previewTitle: "Post-Test Insights",
    previewStats: ["Score & Rank", "Percentile %", "Accuracy", "Leaderboard"]
  }
};

export function initLandingGate({ onAfterUnlock } = {}) {
  const landingSection = document.getElementById("landingShowcaseSection");
  const testsSection = document.getElementById("testsCatalogSection");
  const tabsContainer = document.getElementById("landingFeatureTabs");
  const panelEl = document.getElementById("landingFeaturePanel");

  let activeKey = "cbt";
  let isUnlocked = false;

  const positionSlider = () => {
    if (!tabsContainer) return;
    const indicator = tabsContainer.querySelector(".landing-tab-indicator");
    const activeTab = tabsContainer.querySelector(".landing-tab.active");
    if (!indicator || !activeTab) return;
    indicator.style.width = `${activeTab.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeTab.offsetLeft}px)`;
  };

  const renderPanel = (key) => {
    const feat = SHOWCASE_FEATURES[key] || SHOWCASE_FEATURES.cbt;
    if (!panelEl) return;

    panelEl.innerHTML = `
      <div class="showcase-panel-main">
        <span class="badge badge-soft">${feat.badge}</span>
        <h3 class="showcase-panel-title"></h3>
        <p class="showcase-panel-desc"></p>
        <ul class="showcase-highlights"></ul>
      </div>
      <div class="showcase-preview-box">
        <span class="showcase-preview-label"></span>
        <div class="showcase-chips-grid"></div>
      </div>
    `;

    panelEl.querySelector(".showcase-panel-title").textContent = feat.title;
    panelEl.querySelector(".showcase-panel-desc").textContent = feat.description;
    panelEl.querySelector(".showcase-preview-label").textContent = feat.previewTitle;

    const listEl = panelEl.querySelector(".showcase-highlights");
    feat.highlights.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      listEl.appendChild(li);
    });

    const chipsEl = panelEl.querySelector(".showcase-chips-grid");
    feat.previewStats.forEach((chipText, idx) => {
      const tones = ["tone-blue", "tone-emerald", "tone-amber", "tone-violet"];
      const chip = document.createElement("div");
      chip.className = `showcase-mini-chip ${tones[idx % tones.length]}`;
      chip.textContent = chipText;
      chipsEl.appendChild(chip);
    });

    panelEl.classList.remove("slide-fade");
    void panelEl.offsetWidth;
    panelEl.classList.add("slide-fade");
  };

  if (tabsContainer) {
    tabsContainer.querySelectorAll("[data-showcase-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.showcaseTab;
        if (!key || key === activeKey) return;
        activeKey = key;
        tabsContainer.querySelectorAll("[data-showcase-tab]").forEach((b) => {
          const act = b.dataset.showcaseTab === key;
          b.classList.toggle("active", act);
          b.setAttribute("aria-selected", String(act));
        });
        positionSlider();
        renderPanel(key);
      });
    });
  }

  window.addEventListener("resize", () => {
    if (!isUnlocked) positionSlider();
  });

  renderPanel(activeKey);
  window.requestAnimationFrame(positionSlider);

  const setGateUnlocked = (unlocked) => {
    isUnlocked = Boolean(unlocked);
    if (landingSection) landingSection.hidden = isUnlocked;
    if (testsSection) testsSection.hidden = !isUnlocked;

    if (isUnlocked && onAfterUnlock) {
      window.requestAnimationFrame(() => onAfterUnlock());
    } else if (!isUnlocked) {
      window.requestAnimationFrame(positionSlider);
    }
  };

  setGateUnlocked(false);

  return { setGateUnlocked };
}
