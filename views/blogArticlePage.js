const { escapeHtml, renderArticleContent } = require("../lib/blogPresentation");

function renderArticleCard(article) {
  return `<article class="related-card">
    <span class="eyebrow">${escapeHtml(article.category)}</span>
    <h3><a href="/blog/${escapeHtml(article.slug)}">${escapeHtml(article.title)}</a></h3>
    <p>${escapeHtml(article.excerpt)}</p>
    <span class="article-meta">${article.readTime} min read</span>
  </article>`;
}

function renderBlogArticlePage(article, relatedArticles, options = {}) {
  const { html: contentHtml, toc } = renderArticleContent(article.content);
  const siteBase = options.siteBase || "";
  const canonicalUrl = siteBase ? `${siteBase}/blog/${article.slug}` : "";
  const shareUrl = canonicalUrl || options.currentUrl || `/blog/${article.slug}`;
  const imageUrl = siteBase ? `${siteBase}${article.image}` : article.image;
  const wordCount = article.content.reduce((total, block) => {
    const text = block.text || block.code || (block.items || []).join(" ");
    return total + String(text).trim().split(/\s+/).filter(Boolean).length;
  }, 0);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.excerpt,
    datePublished: new Date(article.publishedAt).toISOString(),
    dateModified: new Date(article.updatedAt).toISOString(),
    author: { "@type": "Person", name: article.author.name },
    publisher: {
      "@type": "Organization",
      name: "ARL.Solution",
      ...(siteBase ? { logo: { "@type": "ImageObject", url: `${siteBase}/images/arl-solution-transparent.png` } } : {}),
    },
    image: imageUrl,
    articleSection: article.category,
    keywords: article.tags.join(", "),
    wordCount,
    timeRequired: `PT${article.readTime}M`,
    ...(canonicalUrl ? { mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl } } : {}),
  };
  const jsonLd = JSON.stringify(structuredData).replace(/</g, "\\u003c");
  const tocHtml = toc.map((item) => `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`).join("");
  const resourcesHtml = article.resources.length
    ? `<section class="further-reading" aria-labelledby="further-reading-title"><h2 id="further-reading-title">Further reading</h2><ul>${article.resources.map((resource) => `<li><a href="${escapeHtml(resource.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(resource.label)} <span aria-hidden="true">↗</span></a></li>`).join("")}</ul></section>`
    : "";
  const relatedHtml = relatedArticles.map(renderArticleCard).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#faf9f6">
  <meta name="description" content="${escapeHtml(article.excerpt)}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="ARL.Solution">
  <meta property="og:title" content="${escapeHtml(article.title)} | ARL.Solution">
  <meta property="og:description" content="${escapeHtml(article.excerpt)}">
  <meta property="og:image" content="${escapeHtml(imageUrl)}">
  <meta property="article:published_time" content="${escapeHtml(new Date(article.publishedAt).toISOString())}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(article.title)} | ARL.Solution">
  <meta name="twitter:description" content="${escapeHtml(article.excerpt)}">
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
  ${canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">` : ""}
  <title>${escapeHtml(article.title)} | ARL.Solution Knowledge Hub</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap">
  <link rel="stylesheet" href="/blog.css?v=2">
  <link rel="icon" href="/images/arl-favicon.png" type="image/png">
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body class="article-page">
  <a class="skip-link" href="#article-content">Skip to article</a>
  <div class="reading-progress" role="progressbar" aria-label="Article reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
  <header class="site-header">
    <a class="site-brand" href="/index.html"><img src="/images/arl-solution-transparent.png" alt="ARL.Solution" width="1386" height="339"><span>Knowledge Hub</span></a>
    <nav class="site-nav" aria-label="Main navigation"><a href="/blog.html">All articles</a><a href="/index.html#contact">Contact</a></nav>
  </header>
  <main class="article-page-main">
    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/blog.html">Knowledge Hub</a><span aria-hidden="true">/</span><a href="/blog.html?category=${encodeURIComponent(article.category)}">${escapeHtml(article.category)}</a></nav>
    <header class="article-header">
      <span class="eyebrow">${escapeHtml(article.category)}</span>
      <h1>${escapeHtml(article.title)}</h1>
      <p class="article-deck">${escapeHtml(article.excerpt)}</p>
      <div class="article-byline">
        <span class="author-avatar" aria-hidden="true">RK</span>
        <span><strong>${escapeHtml(article.author.name)}</strong><small>ARL.Solution · ${new Date(article.publishedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}</small></span>
        <span class="article-meta">${article.readTime} min read · ${Number(article.views || 0).toLocaleString()} views</span>
      </div>
      <div class="article-actions" aria-label="Article actions">
        <button type="button" class="bookmark-button" data-slug="${escapeHtml(article.slug)}" aria-pressed="false">Save article</button>
        <button type="button" class="share-button" data-share="copy">Copy link</button>
        <button type="button" class="share-button" data-share="linkedin">LinkedIn</button>
        <button type="button" class="share-button" data-share="x">Share on X</button>
      </div>
      <p class="action-status" aria-live="polite"></p>
    </header>
    <div class="article-layout">
      <article class="article-content" id="article-content">${contentHtml}${resourcesHtml}</article>
      <aside class="article-sidebar">
        <nav class="toc-card" aria-label="Table of contents"><h2>On this page</h2><ol>${tocHtml}</ol></nav>
        <section class="author-card"><span class="author-avatar" aria-hidden="true">RK</span><h2>About the author</h2><p><strong>${escapeHtml(article.author.name)}</strong></p><p>${escapeHtml(article.author.bio)}</p><a href="/index.html#contact">Get in touch <span aria-hidden="true">→</span></a></section>
      </aside>
    </div>
    <section class="related-section" aria-labelledby="related-title"><div class="section-heading"><span class="eyebrow">KEEP EXPLORING</span><h2 id="related-title">Related articles</h2></div><div class="related-grid">${relatedHtml || `<p class="empty-state">More articles in this topic are coming soon.</p>`}</div></section>
  </main>
  <footer class="site-footer"><p>© ${new Date(article.publishedAt).getUTCFullYear()} ARL.Solution · <a href="/blog.html">Knowledge Hub</a></p><p>Practical notes for building better software.</p></footer>
  <script src="/article.js?v=1" defer></script>
</body>
</html>`;
}

module.exports = renderBlogArticlePage;
