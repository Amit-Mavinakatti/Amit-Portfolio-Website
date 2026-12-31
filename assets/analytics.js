/* Creator & Developer Analytics
 * Isolated client-side enhancement. It only reads public profile endpoints
 * and never modifies existing portfolio data or behaviour.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const number = (value) => new Intl.NumberFormat("en-IN").format(value);
  const ACTIVITY_YEAR = new Date().getFullYear();
  const REFRESH_INTERVAL = 10 * 60 * 1000;
  let lastRefreshAt = 0;
  let refreshInProgress = false;
  const updatedLabel = () => "Refreshed " + new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  }).format(new Date());

  function setStatus(id, state, label) {
    const node = $(id);
    if (!node) return;
    node.dataset.state = state;
    node.textContent = label;
  }

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, {
      cache: "no-store",
      ...options,
      headers: { Accept: "application/json", ...(options.headers || {}) }
    });
    if (!response.ok) throw new Error("Request failed: " + response.status);
    return response.json();
  }

  function renderHeatmap(contributions) {
    const host = $("creator-github-heatmap");
    if (!host || !Array.isArray(contributions) || !contributions.length) return;
    const valid = contributions.filter((item) => item && new RegExp("^" + ACTIVITY_YEAR + "-").test(item.date));
    if (!valid.length) throw new Error("No current-year contribution history returned.");

    const firstDate = new Date(valid[0].date + "T00:00:00");
    const offset = firstDate.getDay();
    host.innerHTML = "";
    host.style.gridTemplateColumns = "repeat(" + Math.ceil((valid.length + offset) / 7) + ", minmax(3px, 1fr))";

    for (let i = 0; i < offset; i += 1) {
      const spacer = document.createElement("span");
      spacer.className = "creator-analytics-heatmap-cell";
      spacer.style.visibility = "hidden";
      spacer.setAttribute("aria-hidden", "true");
      host.appendChild(spacer);
    }

    valid.forEach((item) => {
      const cell = document.createElement("span");
      const count = Number(item.count) || 0;
      const level = Math.max(0, Math.min(4, Number(item.level) || (count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4)));
      cell.className = "creator-analytics-heatmap-cell level-" + level;
      cell.title = item.date + ": " + count + " contribution" + (count === 1 ? "" : "s");
      cell.setAttribute("aria-hidden", "true");
      host.appendChild(cell);
    });

    const total = valid.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
    $("creator-github-heatmap-note").textContent = number(total) + " contributions in " + ACTIVITY_YEAR;
  }

  async function loadGithub() {
    const username = "Amit-Mavinakatti";
    const contributionValue = $("creator-github-contributions");
    if (contributionValue && contributionValue.nextElementSibling) {
      contributionValue.nextElementSibling.textContent = "Contributions in " + ACTIVITY_YEAR;
    }
    const [profileResult, contributionResult, repositoriesResult] = await Promise.allSettled([
      fetchJson("https://api.github.com/users/" + username),
      fetchJson("https://github-contributions-api.jogruber.de/v4/" + username + "?y=" + ACTIVITY_YEAR),
      fetchJson("https://api.github.com/users/" + username + "/repos?type=owner&sort=updated&per_page=100")
    ]);

    if (profileResult.status === "fulfilled") {
      const profile = profileResult.value;
      $("creator-github-repos").textContent = number(profile.public_repos || 0);
      $("creator-github-followers").textContent = number(profile.followers || 0);
    }

    if (contributionResult.status === "fulfilled") {
      const payload = contributionResult.value;
      const total = payload.total && (payload.total[String(ACTIVITY_YEAR)] ?? payload.total);
      if (Number.isFinite(Number(total))) $("creator-github-contributions").textContent = number(Number(total));
      renderHeatmap(payload.contributions);
    } else {
      $("creator-github-heatmap-note").textContent = "Contribution history unavailable right now";
      $("creator-github-heatmap").innerHTML = '<span class="creator-analytics-heatmap-placeholder">GitHub contribution history could not be loaded. Open the profile to view the live graph.</span>';
    }

    const successful = [profileResult, contributionResult].filter((result) => result.status === "fulfilled").length;
    if (successful === 2) {
      setStatus("creator-github-status", "live", "Live · GitHub");
      $("creator-github-updated").textContent = updatedLabel();
    } else if (successful === 1) {
      setStatus("creator-github-status", "error", "Partial data");
      $("creator-github-updated").textContent = "Some GitHub metrics are unavailable";
    } else {
      setStatus("creator-github-status", "error", "Unavailable");
      $("creator-github-updated").textContent = "Open GitHub for current profile data";
    }

    if (repositoriesResult.status === "fulfilled") renderRepositories(repositoriesResult.value);
    else renderRepositoryFallback();
  }

  function renderRepositories(repositories) {
    const host = $("creator-analytics-projects");
    if (!host) return;
    const items = (Array.isArray(repositories) ? repositories : [])
      .filter((repo) => !repo.fork && !repo.archived)
      .sort((a, b) => new Date(b.pushed_at || b.updated_at) - new Date(a.pushed_at || a.updated_at))
      .slice(0, 3);

    if (!items.length) return renderRepositoryFallback();

    host.innerHTML = "";
    items.forEach((repo) => {
      const card = document.createElement("a");
      card.className = "creator-analytics-project-card";
      card.href = repo.html_url;
      card.target = "_blank";
      card.rel = "noopener noreferrer";

      const top = document.createElement("div");
      top.className = "creator-analytics-project-top";
      const icon = document.createElement("i");
      icon.className = "far fa-folder-open";
      icon.setAttribute("aria-hidden", "true");
      const label = document.createElement("small");
      label.textContent = repo.private ? "PRIVATE" : "PUBLIC REPOSITORY";
      top.append(icon, label);

      const title = document.createElement("h3");
      title.textContent = repo.name;
      const description = document.createElement("p");
      description.textContent = repo.description || "A public repository from my development work.";
      const meta = document.createElement("div");
      meta.className = "creator-analytics-project-meta";

      const language = document.createElement("span");
      language.innerHTML = '<i class="fas fa-code" aria-hidden="true"></i>';
      language.append(document.createTextNode(repo.language || "Multiple files"));
      const stars = document.createElement("span");
      stars.innerHTML = '<i class="far fa-star" aria-hidden="true"></i>';
      stars.append(document.createTextNode(number(repo.stargazers_count || 0)));
      const date = document.createElement("span");
      date.innerHTML = '<i class="far fa-clock" aria-hidden="true"></i>';
      date.append(document.createTextNode("Updated " + new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(repo.pushed_at || repo.updated_at))));
      meta.append(language, stars, date);
      card.append(top, title, description, meta);
      host.appendChild(card);
    });
  }

  function renderRepositoryFallback() {
    const host = $("creator-analytics-projects");
    if (!host) return;
    host.innerHTML = '<a class="creator-analytics-project-card" href="https://github.com/Amit-Mavinakatti?tab=repositories" target="_blank" rel="noopener noreferrer"><div class="creator-analytics-project-top"><i class="fab fa-github" aria-hidden="true"></i><small>PUBLIC REPOSITORIES</small></div><h3>Explore my recent builds</h3><p>Repository activity could not be synced right now. Open GitHub to inspect the latest projects and source code.</p><div class="creator-analytics-project-meta"><span><i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i> View repositories</span></div></a>';
  }

  async function loadLeetCode() {
    const username = "AmitMavinakatti";
    const cacheKey = "creator-analytics:leetcode:" + username.toLowerCase();
    const cacheTtl = 30 * 60 * 1000;
    let cached = null;

    try {
      cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
    } catch (_) {
      cached = null;
    }

    const renderStats = (user, savedAt, isCached) => {
      const rows = user && user.submitStats && user.submitStats.acSubmissionNum;
      if (!Array.isArray(rows)) throw new Error("LeetCode public stats were not returned.");

      const get = (difficulty) => {
        const row = rows.find((item) => item.difficulty === difficulty);
        return row ? Number(row.count) || 0 : 0;
      };
      const all = get("All");
      const easy = get("Easy");
      const medium = get("Medium");
      const hard = get("Hard");
      $("creator-leetcode-total").textContent = number(all);
      $("creator-leetcode-easy").textContent = number(easy);
      $("creator-leetcode-medium").textContent = number(medium);
      $("creator-leetcode-hard").textContent = number(hard);
      const max = Math.max(easy, medium, hard, 1);
      $("creator-leetcode-easy-bar").style.width = (easy / max * 100) + "%";
      $("creator-leetcode-medium-bar").style.width = (medium / max * 100) + "%";
      $("creator-leetcode-hard-bar").style.width = (hard / max * 100) + "%";
      setStatus("creator-leetcode-status", isCached ? "cached" : "live", isCached ? "Cached · LeetCode" : "Live · LeetCode");
      $("creator-leetcode-updated").textContent = (isCached ? "Last successful sync " : "Updated ") +
        new Intl.DateTimeFormat("en-IN", {
          day: "2-digit", month: "short", year: "numeric",
          hour: "2-digit", minute: "2-digit"
        }).format(new Date(savedAt));
    };

    if (cached && cached.user && Number.isFinite(cached.savedAt) && Date.now() - cached.savedAt < cacheTtl) {
      renderStats(cached.user, cached.savedAt, true);
      return;
    }

    const query = `query userPublicProfile($username: String!) {
      matchedUser(username: $username) {
        username
        submitStats {
          acSubmissionNum { difficulty count submissions }
        }
      }
    }`;
    const params = new URLSearchParams({
      query,
      variables: JSON.stringify({ username })
    });
    const endpoint = "https://proxy.cors.dev/https://leetcode.com/graphql?" + params.toString();

    try {
      const payload = await fetchJson(endpoint);
      const user = payload && payload.data && payload.data.matchedUser;
      if (!user || user.username.toLowerCase() !== username.toLowerCase()) {
        throw new Error("The supplied LeetCode profile could not be matched.");
      }
      const savedAt = Date.now();
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ savedAt, user }));
      } catch (_) {
        // Private browsing or storage restrictions must not block live stats.
      }
      renderStats(user, savedAt, false);
    } catch (error) {
      if (cached && cached.user && Number.isFinite(cached.savedAt)) {
        renderStats(cached.user, cached.savedAt, true);
        setStatus("creator-leetcode-status", "cached", "Cached · LeetCode");
      } else {
        throw error;
      }
    }
  }

  function markLeetCodeUnavailable() {
    setStatus("creator-leetcode-status", "error", "Unavailable");
    $("creator-leetcode-updated").textContent = "Live stats unavailable; open the profile for current data";
  }

  async function refreshAll() {
    if (refreshInProgress || document.visibilityState === "hidden") return;
    refreshInProgress = true;
    lastRefreshAt = Date.now();
    try {
      await Promise.allSettled([loadGithub(), loadLeetCode().catch(markLeetCodeUnavailable)]);
    } finally {
      refreshInProgress = false;
    }
  }

  function init() {
    if (!$("creator-analytics")) return;
    refreshAll();
    window.setInterval(() => {
      if (Date.now() - lastRefreshAt >= REFRESH_INTERVAL) refreshAll();
    }, 60 * 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefreshAt >= REFRESH_INTERVAL) refreshAll();
    });
    window.addEventListener("focus", () => {
      if (Date.now() - lastRefreshAt >= REFRESH_INTERVAL) refreshAll();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
