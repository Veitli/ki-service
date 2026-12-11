(() => {
  "use strict";
  const DATA_URL = "assets/data/kurse-chatbot.json";
  const STOPWORDS = new Set("ich mich mir du sie ihr wir was welche welcher welches gibt gibt es über fuer fur einen eine einem und oder der die das den dem des zu zum zur mit von bei auf im in am an ist sind kann können koennen kurs kurse training trainings ki bitte info infos informationen zeig zeigen suche suche nach mich interessiert".split(" "));
  const normalize = (text) => String(text).toLocaleLowerCase("de").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  const tokens = (text) => normalize(text).match(/[a-z0-9]+/g)?.filter((word) => word.length > 2 && !STOPWORDS.has(word)) || [];
  const includesAny = (text, terms) => terms.some((term) => text.includes(term));

  function findAnswer(question, courses) {
    const query = normalize(question);
    if (includesAny(query, ["preis", "kosten", "kostet", "teuer", "gebuehr", "euro", "rabatt", "budget"])) {
      return { text: "Zu Preisen liegen mir keine bestätigten Angaben vor. Bitte fragen Sie über die Kontaktseite nach einem Angebot.", contact: true };
    }
    if (includesAny(query, ["termin", "datum", "wann", "dauer", "dauert", "lange", "stunden", "tage", "buchung", "anmelden", "anmeldung", "verfuegbar"])) {
      return { text: "Zu Terminen, Dauer und Anmeldung liegen mir keine bestätigten Angaben vor. Bitte fragen Sie über die Kontaktseite nach.", contact: true };
    }
    const words = [...new Set(tokens(question))];
    const ranked = courses.map((course) => {
      const title = tokens(course.titel);
      const keywords = tokens((course.suchbegriffe || []).join(" "));
      const description = tokens(course.beschreibung);
      const score = words.reduce((sum, word) => sum + (title.includes(word) ? 4 : keywords.includes(word) ? 3 : description.includes(word) ? 1 : 0), 0);
      return { course, score };
    }).sort((a, b) => b.score - a.score);
    if (ranked[0]?.score >= 3) {
      // A clear match, or two equally relevant courses; no invented details.
      const matches = ranked.filter((item) => item.score >= 3 && item.score >= ranked[0].score - 1).slice(0, 2);
      return { text: matches.length === 1 ? "Dazu passt dieser Kurs:" : "Dazu passen diese Kurse:", courses: matches.map((item) => item.course) };
    }
    if (!words.length || includesAny(query, ["angebot", "uebersicht", "alle kurse", "welche kurse", "welche themen", "kursliste", "programm"])) {
      return { text: "Diese Kurse sind auf der Website vorgestellt:", courses };
    }
    return { text: "Dazu habe ich keine gesicherte Kursinformation. Fragen Sie gern nach einem der aufgeführten Kurse oder nutzen Sie die Kontaktseite.", contact: true };
  }

  function init() {
    const root = document.createElement("aside");
    root.className = "course-chat";
    root.setAttribute("aria-label", "Kursassistent");
    root.innerHTML = `
      <button class="course-chat-toggle" type="button" aria-expanded="false" aria-controls="course-chat-panel">✦ <span>Fragen zu Kursen?</span></button>
      <section class="course-chat-panel" id="course-chat-panel" aria-label="Kursassistent" hidden>
        <header class="course-chat-header"><div><strong>Kursassistent</strong><small>Antworten aus unserem Kursangebot</small></div><button class="course-chat-close" type="button" aria-label="Chat schließen">×</button></header>
        <div class="course-chat-messages" role="log" aria-live="polite" aria-relevant="additions"></div>
        <div class="course-chat-suggestions"><button type="button" data-question="Welche Kurse gibt es?">Alle Kurse</button><button type="button" data-question="KI für Einsteiger">Für Einsteiger</button><button type="button" data-question="Was kostet ein Kurs?">Preise</button></div>
        <form class="course-chat-form"><label class="visually-hidden" for="course-chat-input">Frage zu den Kursen</label><input id="course-chat-input" type="text" placeholder="Frage zu den Kursen …" maxlength="300" autocomplete="off" required><button type="submit" aria-label="Frage senden">Senden</button></form>
        <p class="course-chat-note">Automatische Antworten aus der Kursübersicht · Keine persönlichen Daten eingeben.</p>
      </section>`;
    document.body.append(root);
    const toggle = root.querySelector(".course-chat-toggle");
    const panel = root.querySelector(".course-chat-panel");
    const messages = root.querySelector(".course-chat-messages");
    const input = root.querySelector("input");
    const form = root.querySelector("form");
    let knowledge = null;
    let loading = null;

    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) input.focus();
      else toggle.focus();
    }
    function addMessage(text, sender, courses = [], contact = false) {
      const bubble = document.createElement("div");
      bubble.className = `course-chat-message course-chat-${sender}`;
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      bubble.append(paragraph);
      if (courses.length) {
        const list = document.createElement("ul");
        courses.forEach((course) => {
          const item = document.createElement("li");
          const title = document.createElement("strong");
          title.textContent = course.titel;
          const description = document.createElement("span");
          description.textContent = course.beschreibung;
          item.append(title, description);
          // Links are intentionally fixed; editable knowledge is never used as HTML or a URL.
          list.append(item);
        });
        bubble.append(list);
      }
      if (contact || courses.length) {
        const link = document.createElement("a");
        link.href = contact ? "contact.html" : "index.html#kurse";
        link.textContent = contact ? "Zur Kontaktseite →" : "Kurse auf der Website ansehen →";
        bubble.append(link);
      }
      messages.append(bubble);
      messages.scrollTop = messages.scrollHeight;
    }
    function loadKnowledge() {
      if (!loading) loading = fetch(DATA_URL, { cache: "no-cache" }).then((response) => {
        if (!response.ok) throw new Error("Kurswissen nicht erreichbar");
        return response.json();
      }).then((data) => {
        if (!Array.isArray(data.kurse) || !data.kurse.length || !data.kurse.every((course) => typeof course.titel === "string" && typeof course.beschreibung === "string" && Array.isArray(course.suchbegriffe))) throw new Error("Kurswissen ungültig");
        knowledge = data.kurse;
      }).catch((error) => {
        console.error("Kursassistent:", error);
        loading = null; // Retry after a temporary network failure.
        throw error;
      });
      return loading;
    }
    async function ask(question) {
      const text = question.trim().slice(0, 300);
      if (!text) return;
      addMessage(text, "user");
      input.value = "";
      try {
        await loadKnowledge();
        const answer = findAnswer(text, knowledge);
        addMessage(answer.text, "bot", answer.courses || [], answer.contact || false);
      } catch {
        addMessage("Das Kurswissen ist gerade nicht verfügbar. Bitte versuchen Sie es erneut oder nutzen Sie die Kontaktseite.", "bot", [], true);
      }
    }
    toggle.addEventListener("click", () => setOpen(panel.hidden));
    root.querySelector(".course-chat-close").addEventListener("click", () => setOpen(false));
    root.addEventListener("keydown", (event) => { if (event.key === "Escape" && !panel.hidden) setOpen(false); });
    form.addEventListener("submit", (event) => { event.preventDefault(); ask(input.value); });
    root.querySelectorAll("[data-question]").forEach((button) => button.addEventListener("click", () => ask(button.dataset.question)));
    addMessage("Hallo! Ich helfe Ihnen, einen passenden KI-Kurs zu finden. Welches Thema interessiert Sie?", "bot");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
