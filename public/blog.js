(() => {
  const BOOKMARKS_KEY = "arl-solution-blog-bookmarks-v1";
  const pageSize = 9;
  const state = {
    category: "all",
    search: "",
    sort: "newest",
    page: 1,
    savedOnly: false,
    saved: new Set(),
    categories: [],
    controller: null,
    searchTimer: null,
  };

  const elements = {
    featured: document.getElementById("featuredArticle"),
    trending: document.getElementById("trendingArticles"),
    categories: document.getElementById("categoryNav"),
    grid: document.getElementById("articlesGrid"),
    pagination: document.getElementById("pagination"),
    summary: document.getElementById("resultsSummary"),
    search: document.getElementById("articleSearch"),
    searchForm: document.getElementById("searchForm"),
    sort: document.getElementById("sortArticles"),
    savedToggle: document.getElementById("savedArticlesToggle"),
    savedCount: document.getElementById("savedCount"),
    bookmarkStatus: document.getElementById("bookmarkStatus"),
    newsletterForm: document.getElementById("newsletterForm"),
    newsletterStatus: document.getElementById("newsletterStatus"),
  };

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function loadSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || "[]");
      if (!Array.isArray(saved)) throw new TypeError("Saved articles must be a list.");
      return new Set(saved.filter((slug) => typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)));
    } catch (error) {
      console.error("Could not read saved articles:", error.name || "Error");
      elements.bookmarkStatus.textContent = "Saved articles could not be loaded from this browser.";
      return new Set();
    }
  }

  function saveSaved() {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify([...state.saved]));
      elements.bookmarkStatus.textContent = "Saved articles updated.";
      return true;
    } catch (error) {
      console.error("Could not save an article:", error.name || "Error");
      elements.bookmarkStatus.textContent = "This browser could not save your article. Check its storage settings.";
      return false;
    }
  }

  function updateSavedCount() {
    elements.savedCount.textContent = String(state.saved.size);
  }

  function createBookmarkButton(article) {
    const button = makeElement("button", "bookmark-button");
    button.type = "button";
    button.dataset.slug = article.slug;
    button.setAttribute("aria-pressed", String(state.saved.has(article.slug)));
    button.setAttribute("aria-label", `${state.saved.has(article.slug) ? "Remove saved article" : "Save article"}: ${article.title}`);
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-4-6 4z");
    icon.appendChild(path);
    button.append(icon, document.createTextNode(state.saved.has(article.slug) ? "Saved" : "Save"));
    button.addEventListener("click", () => toggleBookmark(article));
    return button;
  }

  function toggleBookmark(article) {
    if (state.saved.has(article.slug)) {
      state.saved.delete(article.slug);
      elements.bookmarkStatus.textContent = `${article.title} removed from saved articles.`;
    } else {
      state.saved.add(article.slug);
      elements.bookmarkStatus.textContent = `${article.title} saved in this browser.`;
    }
    saveSaved();
    updateSavedCount();
    if (state.savedOnly) loadArticles();
    else {
      document.querySelectorAll(".bookmark-button").forEach((button) => {
        if (button.dataset.slug !== article.slug) return;
        const isSaved = state.saved.has(article.slug);
        button.setAttribute("aria-pressed", String(isSaved));
        button.setAttribute("aria-label", `${isSaved ? "Remove saved article" : "Save article"}: ${article.title}`);
        const label = button.lastChild;
        if (label) label.textContent = isSaved ? "Saved" : "Save";
      });
    }
  }

  function createCover(article, size = "standard") {
    const cover = makeElement("div", `article-cover article-cover--${size}`);
    cover.setAttribute("aria-hidden", "true");
    const label = makeElement("span", "cover-label", article.category);
    const mark = makeElement("span", "cover-mark", article.category.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase());
    const lines = makeElement("span", "cover-lines");
    for (const width of [82, 61, 73]) {
      const line = makeElement("i");
      line.style.setProperty("--line-width", `${width}%`);
      lines.appendChild(line);
    }
    cover.append(label, mark, lines);
    return cover;
  }

  function createCategoryButton(category, active = false) {
    const button = makeElement("button", `category-chip${active ? " active" : ""}`, category === "all" ? "All topics" : category);
    button.type = "button";
    button.dataset.category = category;
    button.setAttribute("aria-pressed", String(active));
    button.addEventListener("click", () => {
      state.category = category;
      state.page = 1;
      state.savedOnly = false;
      elements.savedToggle.setAttribute("aria-pressed", "false");
      syncCategoryButtons();
      updateAddressBar();
      loadArticles();
    });
    return button;
  }

  function syncCategoryButtons() {
    elements.categories.querySelectorAll(".category-chip").forEach((button) => {
      const active = button.dataset.category === state.category && !state.savedOnly;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function renderCategories(categories) {
    state.categories = categories;
    elements.categories.replaceChildren(createCategoryButton("all", state.category === "all" && !state.savedOnly));
    categories.forEach((category) => elements.categories.appendChild(createCategoryButton(category, category === state.category && !state.savedOnly)));
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Date unavailable"
      : new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(date);
  }

  function createMeta(article) {
    const meta = makeElement("div", "card-meta");
    meta.append(
      makeElement("span", "meta-item", `${article.readTime} min read`),
      makeElement("span", "meta-item", formatDate(article.publishedAt)),
      makeElement("span", "meta-item", `${Number(article.views || 0).toLocaleString()} reads`),
    );
    return meta;
  }

  function createArticleCard(article, size = "standard", rank = "") {
    const card = makeElement("article", `article-card article-card--${size}`);
    if (rank) {
      const rankLabel = makeElement("span", "trend-rank", rank);
      rankLabel.setAttribute("aria-hidden", "true");
      card.appendChild(rankLabel);
    }
    card.appendChild(createCover(article, size));
    const body = makeElement("div", "article-card-body");
    const category = createCategoryButton(article.category, false);
    category.classList.add("card-category");
    const title = makeElement("h3");
    const link = makeElement("a", "", article.title);
    link.href = `/blog/${encodeURIComponent(article.slug)}`;
    title.appendChild(link);
    body.append(category, title, makeElement("p", "article-excerpt", article.excerpt), createMeta(article));
    const footer = makeElement("div", "article-card-footer");
    footer.append(makeElement("span", "author-name", article.author?.name || "ARL.Solution"), createBookmarkButton(article));
    body.appendChild(footer);
    card.appendChild(body);
    return card;
  }

  function showMessage(container, message, retry) {
    const stateMessage = makeElement("div", "content-message");
    stateMessage.appendChild(makeElement("p", "", message));
    if (retry) {
      const button = makeElement("button", "retry-button", "Try again");
      button.type = "button";
      button.addEventListener("click", retry);
      stateMessage.appendChild(button);
    }
    container.replaceChildren(stateMessage);
  }

  async function getJson(url, options = {}) {
    const { headers, ...requestOptions } = options;
    const response = await fetch(url, {
      ...requestOptions,
      headers: { Accept: "application/json", ...(headers || {}) },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      throw new Error(typeof data?.message === "string" ? data.message : `The Knowledge Hub returned HTTP ${response.status}.`);
    }
    return data;
  }

  async function loadFeatured() {
    try {
      const data = await getJson("/api/blog/featured");
      const article = data.article;
      const card = makeElement("article", "featured-card");
      card.appendChild(createCover(article, "featured"));
      const body = makeElement("div", "featured-card-body");
      body.appendChild(makeElement("span", "eyebrow", `${article.category} · FEATURED`));
      const heading = makeElement("h3");
      const link = makeElement("a", "", article.title);
      link.href = `/blog/${encodeURIComponent(article.slug)}`;
      heading.appendChild(link);
      body.append(heading, makeElement("p", "article-excerpt", article.excerpt), createMeta(article));
      const actions = makeElement("div", "featured-actions");
      const readLink = makeElement("a", "primary-link", "Read the article");
      readLink.href = link.href;
      readLink.appendChild(makeElement("span", "", "→"));
      actions.append(readLink, createBookmarkButton(article));
      body.appendChild(actions);
      card.appendChild(body);
      elements.featured.replaceChildren(card);
    } catch (error) {
      showMessage(elements.featured, error.message, loadFeatured);
    }
  }

  async function loadTrending() {
    try {
      const data = await getJson("/api/blog/trending");
      if (!data.articles.length) {
        showMessage(elements.trending, "Trending articles will appear here as readers explore the library.");
        return;
      }
      elements.trending.replaceChildren(...data.articles.map((article, index) => createArticleCard(article, "trending", String(index + 1).padStart(2, "0"))));
    } catch (error) {
      showMessage(elements.trending, error.message, loadTrending);
    }
  }

  function makeListUrl() {
    const params = new URLSearchParams({
      page: String(state.savedOnly ? 1 : state.page),
      limit: String(state.savedOnly ? 24 : pageSize),
      sort: state.sort,
    });
    if (!state.savedOnly && state.category !== "all") params.set("category", state.category);
    if (state.search) params.set("search", state.search);
    return `/api/blog?${params}`;
  }

  function renderPagination(pagination) {
    elements.pagination.replaceChildren();
    if (state.savedOnly || pagination.pages < 2) return;

    const addPageButton = (page, label = String(page)) => {
      const button = makeElement("button", `page-button${page === pagination.page ? " active" : ""}`, label);
      button.type = "button";
      button.disabled = page === pagination.page;
      if (page === pagination.page) button.setAttribute("aria-current", "page");
      button.setAttribute("aria-label", `Page ${page}`);
      button.addEventListener("click", () => {
        state.page = page;
        updateAddressBar();
        loadArticles();
        document.getElementById("all-articles").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      elements.pagination.appendChild(button);
    };

    const previous = makeElement("button", "page-button page-arrow", "←");
    previous.type = "button";
    previous.disabled = !pagination.hasPrevious;
    previous.setAttribute("aria-label", "Previous page");
    previous.addEventListener("click", () => {
      if (!pagination.hasPrevious) return;
      state.page -= 1;
      updateAddressBar();
      loadArticles();
    });
    elements.pagination.appendChild(previous);

    const start = Math.max(1, pagination.page - 2);
    const end = Math.min(pagination.pages, start + 4);
    if (start > 1) {
      addPageButton(1);
      if (start > 2) elements.pagination.appendChild(makeElement("span", "page-ellipsis", "…"));
    }
    for (let page = start; page <= end; page += 1) addPageButton(page);
    if (end < pagination.pages) {
      if (end < pagination.pages - 1) elements.pagination.appendChild(makeElement("span", "page-ellipsis", "…"));
      addPageButton(pagination.pages);
    }

    const next = makeElement("button", "page-button page-arrow", "→");
    next.type = "button";
    next.disabled = !pagination.hasNext;
    next.setAttribute("aria-label", "Next page");
    next.addEventListener("click", () => {
      if (!pagination.hasNext) return;
      state.page += 1;
      updateAddressBar();
      loadArticles();
    });
    elements.pagination.appendChild(next);
  }

  async function loadArticles() {
    if (state.controller) state.controller.abort();
    const controller = new AbortController();
    state.controller = controller;
    elements.grid.setAttribute("aria-busy", "true");
    elements.grid.replaceChildren(makeElement("p", "loading-state", "Loading articles…"));
    try {
      const data = await getJson(makeListUrl(), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (data.categories.join("|") !== state.categories.join("|")) {
        renderCategories(data.categories);
        if (state.pendingCategory) {
          if (data.categories.includes(state.pendingCategory)) state.category = state.pendingCategory;
          state.pendingCategory = "";
          if (state.category !== "all") {
            state.page = 1;
            updateAddressBar();
            loadArticles();
            return;
          }
        }
      }
      let articles = data.articles;
      if (state.savedOnly) articles = articles.filter((article) => state.saved.has(article.slug));
      if (!articles.length) {
        const message = state.savedOnly
          ? "You have no saved articles yet. Use the bookmark control on an article to keep it here."
          : "No articles match these filters. Try another topic or search.";
        elements.grid.replaceChildren(makeElement("p", "empty-state", message));
      } else {
        elements.grid.replaceChildren(...articles.map((article) => createArticleCard(article)));
      }

      const total = state.savedOnly ? articles.length : data.pagination.total;
      elements.summary.textContent = state.savedOnly
        ? `${total} saved ${total === 1 ? "article" : "articles"}`
        : `${total} ${total === 1 ? "article" : "articles"}${state.search ? ` matching “${state.search}”` : ""}`;
      renderPagination(data.pagination);
      syncCategoryButtons();
    } catch (error) {
      if (error.name === "AbortError") return;
      elements.summary.textContent = "Articles could not be loaded.";
      showMessage(elements.grid, error.message, loadArticles);
      elements.pagination.replaceChildren();
    } finally {
      if (state.controller === controller) {
        state.controller = null;
        elements.grid.setAttribute("aria-busy", "false");
      }
    }
  }

  function updateAddressBar() {
    const params = new URLSearchParams();
    if (state.category !== "all") params.set("category", state.category);
    if (state.search) params.set("search", state.search);
    if (state.sort !== "newest") params.set("sort", state.sort);
    if (state.page > 1) params.set("page", String(state.page));
    const query = params.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
  }

  async function subscribe(event) {
    event.preventDefault();
    const email = document.getElementById("newsletterEmail").value.trim();
    const consent = document.getElementById("newsletterConsent").checked;
    const submit = elements.newsletterForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    elements.newsletterStatus.className = "form-status";
    elements.newsletterStatus.textContent = "Submitting…";
    try {
      const data = await getJson("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent }),
      });
      elements.newsletterStatus.classList.add("success");
      elements.newsletterStatus.textContent = data.message;
      elements.newsletterForm.reset();
    } catch (error) {
      elements.newsletterStatus.classList.add("error");
      elements.newsletterStatus.textContent = error.message || "Subscription could not be completed. Please try again.";
    } finally {
      submit.disabled = false;
    }
  }

  state.saved = loadSaved();
  updateSavedCount();

  const initialParams = new URLSearchParams(location.search);
  const initialCategory = initialParams.get("category") || "all";
  state.pendingCategory = initialCategory === "all" ? "" : initialCategory;
  state.search = (initialParams.get("search") || "").slice(0, 100);
  elements.search.value = state.search;
  const requestedSort = initialParams.get("sort");
  if (["newest", "popular", "oldest"].includes(requestedSort)) state.sort = requestedSort;
  elements.sort.value = state.sort;
  const requestedPage = Number(initialParams.get("page"));
  if (Number.isSafeInteger(requestedPage) && requestedPage > 0) state.page = Math.min(requestedPage, 100000);
  elements.savedToggle.setAttribute("aria-pressed", "false");

  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(state.searchTimer);
    state.search = elements.search.value.trim().slice(0, 100);
    state.page = 1;
    state.savedOnly = false;
    elements.savedToggle.setAttribute("aria-pressed", "false");
    updateAddressBar();
    loadArticles();
  });
  elements.search.addEventListener("input", () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => {
      state.search = elements.search.value.trim().slice(0, 100);
      state.page = 1;
      state.savedOnly = false;
      elements.savedToggle.setAttribute("aria-pressed", "false");
      updateAddressBar();
      loadArticles();
    }, 250);
  });
  elements.sort.addEventListener("change", () => {
    state.sort = elements.sort.value;
    state.page = 1;
    updateAddressBar();
    loadArticles();
  });
  elements.savedToggle.addEventListener("click", () => {
    state.savedOnly = !state.savedOnly;
    state.page = 1;
    elements.savedToggle.setAttribute("aria-pressed", String(state.savedOnly));
    syncCategoryButtons();
    loadArticles();
  });
  elements.newsletterForm.addEventListener("submit", subscribe);

  Promise.allSettled([loadFeatured(), loadTrending(), loadArticles()]).then((results) => {
    const unexpected = results.filter((result) => result.status === "rejected");
    if (unexpected.length) console.error("Knowledge Hub sections failed to initialize:", unexpected.length);
  });
})();
