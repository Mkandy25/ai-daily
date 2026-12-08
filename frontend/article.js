// Ces sélecteurs relient la page d’article à ses données et à ses actions.
const detailStatus = document.querySelector("#detail-status");
const detailArticle = document.querySelector("#detail-article");
const detailMeta = document.querySelector("#detail-meta");
const detailTitle = document.querySelector("#detail-title");
const detailSummary = document.querySelector("#detail-summary");
const summaryControls = document.querySelector("#summary-controls");
const summaryLevel = document.querySelector("#summary-level");
const summaryHeadline = document.querySelector("#summary-headline");
const takeawaysList = document.querySelector("#takeaways-list");
const aiInsightsContent = document.querySelector("#ai-insights-content");
const sourceExcerpt = document.querySelector("#source-excerpt");
const detailContext = document.querySelector("#detail-context");
const detailSourceLink = document.querySelector("#detail-source-link");
const generateSummaryButton = document.querySelector("#generate-summary");
const summaryStatus = document.querySelector("#summary-status");
const i18n = window.aiDailyI18n;

// Le domaine local utilise FastAPI sur son port ; Vercel partage le même domaine.
const isLocalDevelopment = ["localhost", "127.0.0.1"].includes(
  window.location.hostname,
);
const API_BASE_URL = isLocalDevelopment ? "http://127.0.0.1:8000" : "";
let selectedArticle = null;
let structuredSummary = null;
let summaryRequestPending = false;

const insightLabels = {
  industry_impact: "detail.industryImpact",
  developer_impact: "detail.developerImpact",
  research_perspective: "detail.researchPerspective",
  further_reflection: "detail.furtherReflection",
};

// Ajoute un séparateur décoratif entre les informations de l’article.
function createSeparator() {
  const separator = document.createElement("span");
  separator.className = "meta-separator";
  separator.setAttribute("aria-hidden", "true");
  separator.textContent = "·";
  return separator;
}

// Affiche le résumé généré dans la langue actuellement choisie sur le site.
function renderGeneratedSummary() {
  if (!structuredSummary) {
    return;
  }
  const lang = i18n.getLanguage();
  const source = structuredSummary.source;
  const selectedSummary = structuredSummary.summaries[summaryLevel.value];
  if (!selectedSummary) return;
  detailSummary.textContent = selectedSummary[lang];
  detailSummary.hidden = false;
  summaryControls.hidden = false;
  summaryHeadline.textContent = source[`headline_${lang}`];
  summaryHeadline.hidden = false;
  takeawaysList.replaceChildren(...structuredSummary.key_takeaways.map((item) => {
    const li = document.createElement("li");
    li.textContent = item[lang];
    return li;
  }));
  document.querySelector("#takeaways-section").hidden = false;
  document.querySelector("#why-text").textContent = source[`why_it_matters_${lang}`];
  document.querySelector("#why-section").hidden = false;
  document.querySelector("#insight-text").textContent = source[`key_insight_${lang}`];
  document.querySelector("#insight-section").hidden = false;
  aiInsightsContent.replaceChildren();
  Object.entries(structuredSummary.insights).forEach(([key, texts]) => {
    const text = texts[lang];
    if (!text) return;
    const wrapper = document.createElement("div");
    const heading = document.createElement("h4");
    heading.textContent = i18n.translate(insightLabels[key] || key);
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    wrapper.append(heading, paragraph);
    aiInsightsContent.append(wrapper);
  });
  document.querySelector("#ai-insights").hidden = aiInsightsContent.childElementCount === 0;
}

// Affiche les champs réels de l’article sans interpréter le texte source comme du HTML.
function renderArticle(article) {
  selectedArticle = article;
  detailTitle.textContent = article.title;
  sourceExcerpt.textContent =
    article.summary || i18n.translate("feed.noSummary");
  detailContext.textContent = article.summary
    ? i18n.translate("detail.sourceSummaryContext")
    : i18n.translate("detail.noSourceSummary");

  const source = document.createElement("span");
  source.textContent = article.source;
  detailMeta.replaceChildren(source);

  if (article.published_at) {
    const date = new Date(article.published_at);
    if (!Number.isNaN(date.getTime())) {
      const time = document.createElement("time");
      time.dateTime = date.toISOString();
      time.textContent = new Intl.DateTimeFormat(
        i18n.getLanguage() === "fr" ? "fr-FR" : "en-US",
        { dateStyle: "medium" },
      ).format(date);
      detailMeta.append(createSeparator(), time);
    }
  }

  detailSourceLink.href = article.url;
  document.title = `${article.title} — AI Daily`;
  detailStatus.hidden = true;
  detailArticle.hidden = false;
}

// Charge l’article choisi grâce à son URL d’origine placée dans l’adresse.
async function loadArticle() {
  const articleUrl = new URLSearchParams(window.location.search).get("url");
  if (!articleUrl) {
    detailStatus.textContent = i18n.translate("detail.missing");
    return;
  }

  try {
    const response = await fetch(
      `${API_BASE_URL}/article?url=${encodeURIComponent(articleUrl)}`,
    );
    if (response.status === 404) {
      throw new Error(i18n.translate("detail.notFound"));
    }
    if (!response.ok) {
      throw new Error(i18n.translate("detail.loadError"));
    }

    renderArticle(await response.json());
  } catch (error) {
    detailStatus.textContent = error.message;
    console.error("Erreur lors du chargement de l’actualité :", error);
  }
}

// Demande une explication dans les deux langues seulement lorsque la personne le souhaite.
async function generateBilingualSummary() {
  if (!selectedArticle || summaryRequestPending) {
    return;
  }

  const requestedLevel = summaryLevel.value;
  summaryRequestPending = true;
  generateSummaryButton.disabled = true;
  summaryLevel.disabled = true;
  generateSummaryButton.textContent = i18n.translate("detail.generating");
  summaryStatus.hidden = true;

  try {
    const response = await fetch(
      `${API_BASE_URL}/article-summary?url=${encodeURIComponent(selectedArticle.url)}&level=${requestedLevel}`,
    );
    if (!response.ok) {
      const errorKey = response.status === 503
        ? "detail.summaryUnavailable"
        : "detail.generateError";
      throw new Error(i18n.translate(errorKey));
    }

    const result = await response.json();
    structuredSummary = {
      ...result,
      summaries: { ...(structuredSummary?.summaries || {}), ...result.summaries },
    };
    renderGeneratedSummary();
    generateSummaryButton.hidden = true;
  } catch (error) {
    summaryStatus.textContent = error.message || i18n.translate("detail.generateError");
    summaryStatus.hidden = false;
  } finally {
    summaryRequestPending = false;
    generateSummaryButton.disabled = false;
    summaryLevel.disabled = false;
    if (!generateSummaryButton.hidden) {
      generateSummaryButton.textContent = i18n.translate("detail.generate");
    }
  }
}

// Lie l’action de génération au bouton et respecte la langue choisie après chargement.
generateSummaryButton.addEventListener("click", generateBilingualSummary);
summaryLevel.addEventListener("change", () => {
  if (structuredSummary?.summaries[summaryLevel.value]) {
    renderGeneratedSummary();
  } else if (selectedArticle) {
    generateBilingualSummary();
  }
});
window.addEventListener("languagechange", () => {
  if (selectedArticle) {
    renderArticle(selectedArticle);
  }
  renderGeneratedSummary();
  if (!generateSummaryButton.hidden && !generateSummaryButton.disabled) {
    generateSummaryButton.textContent = i18n.translate("detail.generate");
  }
});

loadArticle();
