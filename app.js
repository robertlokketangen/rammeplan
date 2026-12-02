(() => {
  "use strict";

  // The reference copy stays separate from curated teaching aids, so source text
  // remains identifiable and can be searched without being mistaken for advice.
  const data = window.PLAN_DATA;
  const sourceIndex = Array.isArray(window.PLAN_SOURCE_INDEX) ? window.PLAN_SOURCE_INDEX : [];
  const importedKey = "rammeplanverkstaden-import-v1";
  const state = { query: "", selectedTags: new Set(), sort: "relevance", imported: [], reflectionIndex: -1 };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const allTopics = () => [...data.topics, ...sourceIndex, ...state.imported];
  const tagLabel = id => data.tags.find(tag => tag.id === id)?.label || id;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  // Navigation swaps one semantic view at a time; links keep working as anchors
  // and the same function also supports keyboard and mobile-menu interaction.
  function showView(name, options = {}) {
    $$(".view").forEach(view => {
      const active = view.id === `view-${name}`;
      view.hidden = !active;
      view.classList.toggle("active", active);
    });
    $$(".nav-link").forEach(link => {
      const active = link.dataset.viewLink === name;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    $("#primary-nav").classList.remove("open");
    $(".menu-toggle").setAttribute("aria-expanded", "false");
    if (options.scrollTarget) {
      document.getElementById(options.scrollTarget)?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function setupNavigation() {
    $$("[data-view-link]").forEach(link => link.addEventListener("click", event => {
      event.preventDefault();
      const target = link.dataset.viewLink;
      showView(target, { scrollTarget: link.dataset.scroll });
      if (target === "oppslagsverk") renderSearch();
      if (target === "fem-minutt") renderFiveMinute();
    }));
    $(".menu-toggle").addEventListener("click", event => {
      const open = event.currentTarget.getAttribute("aria-expanded") !== "true";
      event.currentTarget.setAttribute("aria-expanded", String(open));
      $("#primary-nav").classList.toggle("open", open);
    });
    window.addEventListener("hashchange", () => {
      const name = location.hash.replace("#", "");
      if ($(`#view-${CSS.escape(name)}`)) showView(name);
    });
  }

  // Keep the landing page focused on common tasks rather than chapter numbers.
  function renderTopicCards() {
    const target = $("#home-topic-grid");
    target.replaceChildren();
    data.topics.slice(0, 6).forEach(topic => {
      const button = document.createElement("button");
      button.className = "topic-card";
      button.type = "button";
      button.innerHTML = `<strong>${esc(topic.title)}</strong><span>${esc(topic.short)}</span>`;
      button.addEventListener("click", () => {
        state.query = topic.title;
        $("#reference-search-input").value = topic.title;
        showView("oppslagsverk");
        renderSearch();
      });
      target.append(button);
    });
  }

  // The short overview acts as a route into the detailed source records.
  function renderFiveMinute() {
    const target = $("#five-minute-grid");
    target.replaceChildren();
    data.fiveMinute.forEach((card, index) => {
      const topic = data.topics.find(item => item.id === card.topic);
      const article = document.createElement("article");
      article.className = "five-card";
      article.innerHTML = `<span class="five-number" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
        <h2>${esc(card.title)}</h2><p>${esc(card.text)}</p>
        <a class="topic-link" href="#${esc(card.topic)}" data-topic-open="${esc(card.topic)}">Utforsk: ${esc(topic?.title || card.title)} <span aria-hidden="true">→</span></a>`;
      target.append(article);
    });
    $$("[data-topic-open]", target).forEach(link => link.addEventListener("click", event => {
      event.preventDefault();
      openTopic(link.dataset.topicOpen);
    }));
  }

  // Search uses normalized text for matching, but renders the original spelling.
  // A selected tag is an inclusive filter: a record may match any chosen tag.
  function renderFilters() {
    const container = $("#filter-chips");
    container.replaceChildren();
    data.tags.forEach(tag => {
      const button = document.createElement("button");
      button.className = "filter-chip";
      button.type = "button";
      button.textContent = tag.label;
      button.setAttribute("aria-pressed", String(state.selectedTags.has(tag.id)));
      button.addEventListener("click", () => {
        if (state.selectedTags.has(tag.id)) state.selectedTags.delete(tag.id);
        else state.selectedTags.add(tag.id);
        renderFilters();
        renderSearch();
      });
      container.append(button);
    });
  }

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("nn-NO").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function searchableText(topic) {
    return [
      topic.title, topic.short, topic.summary, topic.plan, topic.teacher, topic.examples,
      (topic.keywords || []).join(" "), (topic.tags || []).join(" "), topic.sourceRef, topic.originalText
    ].filter(Boolean).join(" ");
  }

  // Titles and summaries rank above body text, while every query term must match.
  function scoreTopic(topic, query) {
    const terms = normalize(query).split(/\s+/).filter(term => term.length > 1);
    if (!terms.length) return 1;
    const fields = [topic.title, topic.short, topic.summary, topic.plan, topic.teacher, topic.examples,
      (topic.keywords || []).join(" "), (topic.tags || []).join(" "), topic.originalText].map(normalize);
    const scores = terms.map(term => {
      let score = 0;
      if (fields[0].includes(term)) score += 12;
      if (fields[1].includes(term)) score += 6;
      if (fields[2].includes(term)) score += 4;
      if (fields.slice(3).some(field => field.includes(term))) score += 2;
      return score;
    });
    return scores.every(value => value > 0) ? scores.reduce((sum, value) => sum + value, 0) : 0;
  }

  function visibleResults(query = state.query) {
    const normalizedQuery = query.trim();
    let results = allTopics()
      .filter(topic => state.selectedTags.size === 0 || [...state.selectedTags].some(tag => (topic.tags || []).includes(tag)))
      .map(topic => ({ topic, score: scoreTopic(topic, normalizedQuery) }))
      .filter(result => result.score > 0);
    if (state.sort === "az") results.sort((a, b) => a.topic.title.localeCompare(b.topic.title, "nn"));
    else results.sort((a, b) => b.score - a.score || a.topic.title.localeCompare(b.topic.title, "nn"));
    return results;
  }

  // Construct marks as text nodes so source text can never become executable HTML.
  function appendHighlighted(container, text, query) {
    const terms = [...new Set(normalize(query).split(/\s+/).filter(term => term.length > 1))];
    if (!terms.length) {
      container.textContent = text || "";
      return;
    }
    const original = String(text || "");
    const pattern = new RegExp(`(${terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    let last = 0;
    let match;
    while ((match = pattern.exec(original)) !== null) {
      container.append(document.createTextNode(original.slice(last, match.index)));
      const mark = document.createElement("mark");
      mark.textContent = match[0];
      container.append(mark);
      last = match.index + match[0].length;
      if (match[0].length === 0) pattern.lastIndex++;
    }
    container.append(document.createTextNode(original.slice(last)));
  }

  // Search results share one card renderer across live suggestions and full search.
  function renderResultCard(result, query = state.query) {
    const { topic, score } = result;
    const article = document.createElement("article");
    article.className = "search-result";
    const heading = document.createElement("h2");
    const title = document.createElement("a");
    title.href = `#${encodeURIComponent(topic.id)}`;
    title.textContent = topic.title;
    title.addEventListener("click", event => { event.preventDefault(); openTopic(topic.id); });
    heading.append(title);
    const excerpt = document.createElement("p");
    appendHighlighted(excerpt, topic.summary || topic.text || topic.short || "", query);
    const meta = document.createElement("div");
    meta.className = "result-meta";
    const ref = document.createElement("span");
    ref.textContent = topic.sourceRef ? `Kjelde: ${topic.sourceRef}` : `Relevans: ${score}`;
    const source = document.createElement("span");
    if (topic.url) {
      const sourceLink = document.createElement("a");
      sourceLink.href = topic.url;
      sourceLink.target = "_blank";
      sourceLink.rel = "noopener noreferrer";
      sourceLink.textContent = "Opne kjelda";
      source.append(sourceLink);
    } else source.textContent = "Importert arbeidsindeks";
    meta.append(ref, source);
    const tags = document.createElement("div");
    tags.className = "tag-list";
    (topic.tags || []).forEach(id => {
      const chip = document.createElement("span");
      chip.className = "tag";
      chip.textContent = tagLabel(id);
      tags.append(chip);
    });
    article.append(heading, excerpt, tags, meta);
    return article;
  }

  function renderSearch() {
    const results = visibleResults();
    const target = $("#search-results");
    target.replaceChildren();
    $("#result-count").textContent = `${results.length} treff`;
    if (!results.length) {
      const p = document.createElement("p");
      p.className = "empty-state";
      p.textContent = state.query || state.selectedTags.size
        ? "Ingen treff med dette søket og filteret. Prøv eit anna ord eller nullstill filter."
        : "Skriv eit søkjeord, eller vel eit tema for å bla i arbeidsindeksen.";
      target.append(p);
      renderAccordions();
      return;
    }
    results.forEach(result => target.append(renderResultCard(result)));
    renderAccordions();
  }

  // Accordions show a practical interpretation beside the exact indexed source page.
  function renderAccordions() {
    const container = $("#topic-accordions");
    container.replaceChildren();
    const results = visibleResults();
    results.forEach(({ topic }) => {
      const details = document.createElement("details");
      details.className = "topic-accordion";
      details.id = `accordion-${topic.id}`;
      const summary = document.createElement("summary");
      summary.textContent = topic.title;
      const content = document.createElement("div");
      content.className = "accordion-content";
      const parts = [
        ["Kort forklart", topic.short || topic.summary],
        ["Kva seier rammeplanen?", topic.plan || topic.text || topic.originalText || "Avsnitt frå kjeldedokumentet er importert. Kontroller kjeldeplassering og kontekst før bruk."],
        ["Kva betyr dette for meg som lærar?", topic.teacher || "Bruk avsnittet som utgangspunkt for lokal fagleg refleksjon."],
        ["Praktiske døme", topic.examples || "Kople innhaldet til ei konkret undervisningsøkt eller eit lokalt samarbeid."]
      ];
      parts.forEach(([heading, text]) => {
        const section = document.createElement("section");
        const h = document.createElement("h3");
        h.textContent = heading;
        const p = document.createElement("p");
        p.textContent = text || "Ikkje lagt inn.";
        section.append(h, p);
        content.append(section);
      });
      if (topic.originalText) {
        const quote = document.createElement("section");
        quote.className = "quote-block";
        quote.innerHTML = `<h3>Originaltekst frå kjelda</h3><p>${esc(topic.originalText)}</p>`;
        content.append(quote);
      }
      if (topic.url) {
        const source = document.createElement("p");
        source.innerHTML = `<a href="${esc(topic.url)}" target="_blank" rel="noopener noreferrer">Opne kjelda: ${esc(topic.sourceRef || "Rammeplanmateriale")}</a>`;
        content.append(source);
      }
      details.append(summary, content);
      container.append(details);
    });
  }

  // Deep links open the relevant accordion after switching to the reference view.
  function openTopic(id) {
    showView("oppslagsverk");
    renderSearch();
    const detail = document.getElementById(`accordion-${id}`);
    if (detail) {
      detail.open = true;
      detail.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  // Both search boxes use the same index, filters and ranking rules.
  function setupSearch() {
    const homeInput = $("#search-input");
    const referenceInput = $("#reference-search-input");
    homeInput.addEventListener("input", () => {
      const query = homeInput.value.trim();
      const results = visibleResults(query).slice(0, 4);
      const target = $("#home-search-results");
      target.replaceChildren();
      if (!query) return;
      const heading = document.createElement("p");
      heading.textContent = results.length ? `Forslag (${results.length}${results.length === 4 ? "+" : ""})` : "Ingen treff – prøv eit anna søkjeord.";
      target.append(heading);
      results.forEach(result => target.append(renderResultCard(result, query)));
    });
    $("#global-search").addEventListener("submit", event => {
      event.preventDefault();
      state.query = homeInput.value.trim();
      referenceInput.value = state.query;
      showView("oppslagsverk");
      renderSearch();
    });
    referenceInput.addEventListener("input", () => {
      state.query = referenceInput.value.trim();
      renderSearch();
    });
    $("#reference-search").addEventListener("submit", event => {
      event.preventDefault();
      state.query = referenceInput.value.trim();
      renderSearch();
    });
    $("#sort-results").addEventListener("change", event => {
      state.sort = event.target.value;
      renderSearch();
    });
    $("#clear-filters").addEventListener("click", () => {
      state.selectedTags.clear();
      state.query = "";
      referenceInput.value = "";
      homeInput.value = "";
      renderFilters();
      renderSearch();
      $("#home-search-results").replaceChildren();
    });
  }

  // Planning suggestions are deliberately prompts rather than generated lesson
  // plans: the teacher remains responsible for choices and local context.
  function renderPlannerResults(event) {
    if (event) event.preventDefault();
    const theme = $("#field-theme").value.trim();
    const fields = [$("#field-area").value, $("#field-age").value, $("#field-format").value].filter(Boolean);
    const query = [theme, ...fields].join(" ");
    const mapping = data.plannerMappings?.find(item =>
      item.terms.some(term => normalize(theme).includes(normalize(term)))
    );
    const mappedTopics = (mapping?.topicIds || [])
      .map(id => allTopics().find(topic => topic.id === id))
      .filter(Boolean);
    const matching = visibleResults(query).map(result => result.topic);
    const fallbackTopics = allTopics()
      .filter(topic => state.selectedTags.size === 0 || [...state.selectedTags].some(tag => (topic.tags || []).includes(tag)))
      .slice(0, 5);
    const additionalTopics = mappedTopics.length || matching.length ? [] : fallbackTopics;
    const selected = [...new Map([...mappedTopics, ...matching, ...additionalTopics]
      .map(topic => [topic.id, topic])).values()]
      .slice(0, 6)
      .map(topic => ({ topic }));
    const target = $("#planner-results");
    target.replaceChildren();
    const heading = document.createElement("h2");
    heading.textContent = "Perspektiv å ta med i planlegginga";
    target.append(heading);
    if (!theme && fields.length === 0) {
      target.innerHTML = '<p class="empty-state">Vel eit tema eller fyll inn eitt eller fleire felt for å få forslag.</p>';
      return;
    }
    if (!selected.length) {
      target.innerHTML += '<p class="empty-state">Ingen treff. Prøv eit breiare tema eller fjern temafilter.</p>';
      return;
    }
    selected.forEach(({ topic }) => {
      const article = document.createElement("article");
      article.className = "suggestion";
      const matchedWords = [theme, ...fields].filter(value => normalize(searchableText(topic)).includes(normalize(value)));
      const planningDetail = mapping?.details?.[topic.id];
      const valueMap = {
        inkludering: ["likeverd", "tilhøyrsle"],
        medverknad: ["medverknad", "eigarskap"],
        samarbeid: ["fellesskap", "samskaping"],
        berekraft: ["berekraft"],
        læring: ["læring", "utvikling"]
      };
      const principleMap = {
        inkludering: ["inkluderande deltaking"],
        medverknad: ["elevmedverknad"],
        vurdering: ["vurdering som støttar læring"],
        samarbeid: ["samhandling"],
        fordjuping: ["progresjon og fordjuping"],
        læring: ["kunstfagleg utforsking"]
      };
      const values = planningDetail?.values || [...new Set((topic.tags || []).flatMap(tag => valueMap[tag] || []))];
      const principles = planningDetail?.principles || [...new Set((topic.tags || []).flatMap(tag => principleMap[tag] || []))];
      const concepts = planningDetail?.concepts || (topic.keywords || []).slice(0, 4);
      const question = planningDetail?.question || "Kva skal elevane få påverke, utforske eller vise i dette opplegget?";
      const sourceLink = topic.url
        ? `<a href="${esc(topic.url)}" target="_blank" rel="noopener noreferrer">${esc(topic.sourceRef || "Opne kjelda")} →</a>`
        : `<a href="#${esc(topic.id)}" data-planner-topic="${esc(topic.id)}">${esc(topic.sourceRef || "Sjå relevant oppslag")} →</a>`;
      article.innerHTML = `<h2><a href="#${esc(topic.id)}" data-planner-topic="${esc(topic.id)}">${esc(topic.title)}</a></h2>
        <p class="muted">${esc(matchedWords.length ? `Treff på: ${matchedWords.join(", ")}` : "Mogleg relevant perspektiv")}</p>
        <p>${esc(topic.teacher || topic.summary || topic.text)}</p>
        <div class="planner-details">
          <p><strong>Relevant rammeplandel:</strong> ${sourceLink}</p>
          <p><strong>Moglege verdiar å vektleggje:</strong> ${esc(values.join(", ") || "Vel verdiar ut frå elevgruppa og temaet.")}</p>
          <p><strong>Prinsipp å ta med:</strong> ${esc(principles.join(", ") || "Kople aktivitet og faglege mål til elevane sine føresetnader.")}</p>
          <p><strong>Sentrale omgrep:</strong> ${esc(concepts.join(", ") || (topic.tags || []).map(tagLabel).join(", "))}</p>
          <p><strong>Praktisk døme:</strong> ${esc(topic.examples || "La elevane utforske og dele eigne uttrykk.")}</p>
          <p><strong>Refleksjonsspørsmål:</strong> ${esc(question)}</p>
        </div>
        <div class="tag-list">${(topic.tags || []).map(id => `<span class="tag">${esc(tagLabel(id))}</span>`).join("")}</div>`;
      target.append(article);
    });
    $$("[data-planner-topic]", target).forEach(link => link.addEventListener("click", eventClick => {
      eventClick.preventDefault();
      openTopic(link.dataset.plannerTopic);
    }));
  }

  // Map checklist answers to related themes; this is a reflection aid, not a score.
  function setupChecklist() {
    const container = $("#checklist-items");
    data.checklist.forEach(item => {
      const label = document.createElement("label");
      label.className = "check-row";
      label.innerHTML = `<input type="checkbox" value="${esc(item.id)}"><span>${esc(item.text)}</span>`;
      container.append(label);
    });
    $("#checklist-form").addEventListener("submit", event => {
      event.preventDefault();
      const selectedIds = new Set($$("input:checked", container).map(input => input.value));
      const coveredTags = new Set(data.checklist.filter(item => selectedIds.has(item.id)).flatMap(item => item.tags));
      const related = data.topics.filter(topic => topic.tags.some(tag => coveredTags.has(tag)));
      const result = $("#checklist-results");
      result.replaceChildren();
      const heading = document.createElement("h3");
      heading.textContent = selectedIds.size
        ? "Dette opplegget støttar særleg desse delane av arbeidsindeksen"
        : "Vel minst eitt punkt for å få ei oppsummering";
      result.append(heading);
      if (!selectedIds.size) return;
      const list = document.createElement("ul");
      related.forEach(topic => {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = `#${topic.id}`;
        link.textContent = topic.title;
        link.addEventListener("click", eventClick => { eventClick.preventDefault(); openTopic(topic.id); });
        li.append(link);
        list.append(li);
      });
      result.append(list);
      const note = document.createElement("p");
      note.className = "small";
      note.textContent = "Koplingane er tematiske forslag, ikkje ei formell vurdering av opplegget.";
      result.append(note);
    });
  }

  // Reflection cards can be narrowed by theme and are intentionally one-at-a-time.
  function setupReflections() {
    const select = $("#reflection-topic");
    [...new Set(data.reflections.map(card => card.theme))].forEach(theme => {
      const option = document.createElement("option");
      option.value = theme;
      option.textContent = theme.charAt(0).toLocaleUpperCase("nn-NO") + theme.slice(1);
      select.append(option);
    });
    const render = () => {
      const theme = select.value;
      const available = data.reflections.filter(card => !theme || card.theme === theme);
      if (!available.length) return;
      state.reflectionIndex = (state.reflectionIndex + 1) % available.length;
      const card = available[state.reflectionIndex];
      const target = $("#reflection-card");
      target.replaceChildren();
      const quote = document.createElement("blockquote");
      quote.textContent = card.text;
      const link = document.createElement("a");
      link.href = `#${card.topic}`;
      link.textContent = "Utforsk relevant tema →";
      link.addEventListener("click", event => { event.preventDefault(); openTopic(card.topic); });
      target.append(quote, link);
    };
    $("#next-reflection").addEventListener("click", render);
    select.addEventListener("change", () => { state.reflectionIndex = -1; render(); });
    render();
  }

  // Each compass choice reveals indicators and one question for local quality work.
  function setupQuality() {
    $$(".compass-point").forEach(button => button.addEventListener("click", () => {
      $$(".compass-point").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
      const item = data.quality[button.dataset.quality];
      const topic = data.topics.find(entry => entry.id === item.topic);
      const target = $("#quality-detail");
      target.innerHTML = `<p class="eyebrow">Kvalitetskompass</p><h3>${esc(item.title)}</h3>
        <p>${esc(item.explanation)}</p><h3>Moglege indikatorar</h3>
        <ul>${item.indicators.map(indicator => `<li>${esc(indicator)}</li>`).join("")}</ul>
        <p><strong>Refleksjon:</strong> ${esc(item.question)}</p>
        <a href="#${esc(item.topic)}" data-quality-topic="${esc(item.topic)}">Relevant tema: ${esc(topic?.title || item.topic)} →</a>`;
      $("[data-quality-topic]", target).addEventListener("click", event => {
        event.preventDefault();
        openTopic(event.currentTarget.dataset.qualityTopic);
      });
    }));
  }

  // The partner map uses real buttons for reliable keyboard access on every screen.
  function setupPartners() {
    const map = $("#partner-map");
    data.partners.forEach(partner => {
      const button = document.createElement("button");
      button.className = "partner-node";
      button.type = "button";
      button.textContent = partner.title;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        $$(".partner-node", map).forEach(node => node.setAttribute("aria-pressed", String(node === button)));
        const topic = data.topics.find(item => item.id === partner.topic);
        const target = $("#partner-detail");
        target.innerHTML = `<p class="eyebrow">Samarbeidskart</p><h3>${esc(partner.title)}</h3>
          <p>${esc(partner.prompt)}</p><p><strong>Mogleg inngang:</strong> ${esc(partner.example)}</p>
          <a href="#${esc(partner.topic)}" data-partner-topic="${esc(partner.topic)}">Relevant tema: ${esc(topic?.title || partner.topic)} →</a>`;
        $("[data-partner-topic]", target).addEventListener("click", event => {
          event.preventDefault();
          openTopic(event.currentTarget.dataset.partnerTopic);
        });
      });
      map.append(button);
    });
  }

  // Imported documents are treated as untrusted input. Only safe URL schemes are
  // retained, and all imported text is inserted as text or escaped HTML.
  function normalizeImportedItem(item, index) {
    if (!item || typeof item !== "object") throw new Error(`Avsnitt ${index + 1} er ikkje eit objekt.`);
    const title = typeof item.title === "string" && item.title.trim() ? item.title.trim() : `Importert avsnitt ${index + 1}`;
    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (!text) throw new Error(`Avsnitt «${title}» manglar tekst.`);
    let safeUrl = "";
    if (typeof item.url === "string" && item.url.trim()) {
      const candidate = item.url.trim();
      if (candidate.startsWith("#") || candidate.startsWith("./") || candidate.startsWith("/")) {
        safeUrl = candidate;
      } else {
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol === "https:" || parsed.protocol === "http:") safeUrl = parsed.href;
        } catch {
          safeUrl = "";
        }
      }
    }
    return {
      id: `import-${index}-${title.toLocaleLowerCase("nn-NO").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
      title, short: typeof item.short === "string" ? item.short : text.slice(0, 180),
      summary: typeof item.summary === "string" ? item.summary : text, plan: text,
      teacher: "Bruk kjeldeavsnittet som utgangspunkt for lokal fagleg refleksjon.",
      examples: "Kople avsnittet til ei konkret undervisningsøkt, ei elevgruppe eller eit utviklingsspørsmål.",
      originalText: typeof item.originalText === "string" ? item.originalText : text,
      tags: Array.isArray(item.tags) ? item.tags.map(String).filter(tag => data.tags.some(known => known.id === tag)) : [],
      keywords: Array.isArray(item.keywords) ? item.keywords.map(String) : [],
      url: safeUrl,
      sourceRef: typeof item.sourceRef === "string" ? item.sourceRef : title,
      page: Number.isInteger(item.page) ? item.page : undefined
    };
  }

  function splitTextFile(text) {
    // Text extracts have no reliable structure metadata, so headings become
    // provisional records and must be checked after import.
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    const sections = [];
    let title = "Rammeplan – innleiing";
    let buffer = [];
    const flush = () => {
      const body = buffer.join("\n").trim();
      if (body) sections.push({ title, text: body });
      buffer = [];
    };
    lines.forEach(line => {
      const trimmed = line.trim();
      const heading = /^(#{1,4}\s+.+|(?:\d+\.)+\s+.+|[A-ZÆØÅ][^.!?]{2,90})$/.test(trimmed);
      if (heading && buffer.join("").trim().length > 100) {
        flush();
        title = trimmed.replace(/^#{1,4}\s+/, "");
      } else if (heading && !buffer.length) {
        title = trimmed.replace(/^#{1,4}\s+/, "");
      } else buffer.push(line);
    });
    flush();
    if (!sections.length && text.trim()) sections.push({ title: "Importert rammeplantekst", text: text.trim() });
    return sections;
  }

  function setupImport() {
    // Additional materials stay in this browser; the checked-in source index is
    // never overwritten by an optional import or by the clear-import action.
    const status = $("#import-status");
    try {
      const saved = JSON.parse(localStorage.getItem(importedKey) || "[]");
      if (Array.isArray(saved)) state.imported = saved.map(normalizeImportedItem);
    } catch (error) {
      console.error("Klarte ikkje lese tidlegare import:", error);
      status.textContent = "Tidlegare import kunne ikkje lesast. Importer kjelda på nytt.";
    }
    if (state.imported.length) status.textContent = `${sourceIndex.length} kjeldesider frå Rammeplanen 2025 og ${state.imported.length} ekstra importerte avsnitt er klare.`;
    $("#source-file").addEventListener("change", async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      const extension = file.name.split(".").pop().toLowerCase();
      if (!["txt", "json"].includes(extension)) {
        status.textContent = "Filtypen er ikkje støtta. Vel ei TXT- eller JSON-fil; PDF må først konverterast til tekst.";
        event.target.value = "";
        return;
      }
      try {
        const content = await file.text();
        const parsed = extension === "json" ? JSON.parse(content) : splitTextFile(content);
        if (!Array.isArray(parsed)) throw new Error("JSON-fila må innehalde ei liste med avsnitt.");
        const normalized = parsed.map(normalizeImportedItem);
        if (!normalized.length) throw new Error("Fila inneheld ingen avsnitt med tekst.");
        state.imported = [...state.imported, ...normalized];
        localStorage.setItem(importedKey, JSON.stringify(state.imported));
        status.textContent = `${normalized.length} avsnitt frå «${file.name}» er importerte. Totalt ${state.imported.length}.`;
        renderSearch();
      } catch (error) {
        status.textContent = `Importen mislukkast: ${error.message}`;
      }
      event.target.value = "";
    });
    $("#clear-import").addEventListener("click", () => {
      state.imported = [];
      localStorage.removeItem(importedKey);
      status.textContent = "Importert innhald er fjerna frå denne nettlesaren.";
      renderSearch();
    });
  }

  renderTopicCards();
  renderFiveMinute();
  renderFilters();
  setupNavigation();
  setupSearch();
  $("#planner-form").addEventListener("submit", renderPlannerResults);
  $("#planner-form").addEventListener("input", renderPlannerResults);
  setupChecklist();
  setupReflections();
  setupQuality();
  setupPartners();
  setupImport();
  renderSearch();
})();
