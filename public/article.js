(() => {
  const BOOKMARKS_KEY = "arl-solution-blog-bookmarks-v1";
  const status = document.querySelector(".action-status");
  const progress = document.querySelector(".reading-progress");
  const progressFill = progress?.querySelector("span");
  const bookmarkButton = document.querySelector(".bookmark-button[data-slug]");
  let saved = new Set();
  let framePending = false;

  function report(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("error", isError);
  }

  function loadSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || "[]");
      if (!Array.isArray(value)) throw new TypeError("Saved articles must be a list.");
      return new Set(value.filter((slug) => typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)));
    } catch (error) {
      console.error("Could not read saved articles:", error.name || "Error");
      report("Saved articles could not be loaded from this browser.", true);
      return new Set();
    }
  }

  function updateBookmark() {
    if (!bookmarkButton) return;
    const active = saved.has(bookmarkButton.dataset.slug);
    bookmarkButton.setAttribute("aria-pressed", String(active));
    bookmarkButton.textContent = active ? "Saved" : "Save article";
  }

  function toggleBookmark() {
    if (!bookmarkButton) return;
    const slug = bookmarkButton.dataset.slug;
    const wasSaved = saved.has(slug);
    if (wasSaved) saved.delete(slug);
    else saved.add(slug);

    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify([...saved]));
      updateBookmark();
      report(wasSaved ? "Article removed from saved articles." : "Article saved in this browser.");
    } catch (error) {
      if (!wasSaved) saved.delete(slug);
      else saved.add(slug);
      updateBookmark();
      console.error("Could not save an article:", error.name || "Error");
      report("This browser could not save the article. Check its storage settings.", true);
    }
  }

  async function copyText(value, successMessage) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(value);
      report(successMessage);
    } catch (error) {
      console.error("Copy action failed:", error.name || "Error");
      report("Copy was unavailable. You can copy the article URL from your browser address bar.", true);
    }
  }

  function shareArticle(type) {
    const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
    const title = document.title;
    const description = document.querySelector('meta[name="description"]')?.content || "";

    if (type === "copy") {
      copyText(url, "Article link copied.");
      return;
    }
    if (type === "native" && navigator.share) {
      navigator.share({ title, text: description, url }).catch((error) => {
        if (error.name !== "AbortError") report("Sharing could not be opened.", true);
      });
      return;
    }

    const shareUrl = type === "linkedin"
      ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`
      : `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`;
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  }

  function updateProgress() {
    framePending = false;
    if (!progressFill || !progress) return;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const percent = scrollable <= 0 ? 100 : Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100));
    progressFill.style.width = `${percent}%`;
    progress.setAttribute("aria-valuenow", String(Math.round(percent)));
  }

  function requestProgressUpdate() {
    if (framePending) return;
    framePending = true;
    window.requestAnimationFrame(updateProgress);
  }

  saved = loadSaved();
  updateBookmark();
  bookmarkButton?.addEventListener("click", toggleBookmark);
  document.querySelectorAll("[data-share]").forEach((button) => {
    button.addEventListener("click", () => shareArticle(button.dataset.share));
  });
  document.querySelectorAll(".copy-code").forEach((button) => {
    button.addEventListener("click", () => {
      const code = button.closest(".code-block")?.querySelector("code");
      if (code) copyText(code.textContent, "Code copied.");
    });
  });
  window.addEventListener("scroll", requestProgressUpdate, { passive: true });
  window.addEventListener("resize", requestProgressUpdate, { passive: true });
  updateProgress();
})();
