import { apiUrl, authHeaders, buyLink, escapeHtml, getElement, getStars, isBook, objectProperty, setupTheme, } from "./shared.js";
function isReadingBook(value) {
    return isBook(value) && typeof objectProperty(value, "chapter") === "number";
}
function isReadingList(value) {
    return Array.isArray(value) && value.every(isReadingBook);
}
function isBookList(value) {
    return Array.isArray(value) && value.every(isBook);
}
const profileMessage = getElement("#profileMessage");
const messageTitle = getElement("#messageTitle");
const messageText = getElement("#messageText");
const messageActions = getElement("#messageActions");
const profilePage = getElement("#profilePage");
const readingList = getElement("#readingList");
const finishedList = getElement("#finishedList");
const favoritesList = getElement("#favoritesList");
setupTheme(getElement("#darkModeBtn"));
function showMessage(title, text) {
    messageTitle.textContent = title;
    messageText.textContent = text;
    messageActions.classList.remove("hidden");
    profileMessage.classList.remove("hidden");
    profilePage.classList.add("hidden");
}
function readerLink(book, chapter) {
    return `read.html?book=${encodeURIComponent(book.slug)}&chapter=${chapter}`;
}
// 1 -> "1 book", 3 -> "3 books"
function countText(count) {
    if (count === 1)
        return "1 book";
    return count + " books";
}
function emptyBox(text) {
    return `<div class="empty">${escapeHtml(text)} <a href="index.html#library">Browse the library →</a></div>`;
}
////////// READING NOW CARDS
function renderReading(list) {
    if (list.length === 0) {
        readingList.innerHTML = emptyBox("You are not reading anything yet.");
        return;
    }
    let html = "";
    for (const book of list) {
        let progress = "";
        let readButton = "";
        if (book.chapterCount > 0) {
            const chapter = Math.max(book.chapter, 1);
            const percent = Math.round((book.chapter / book.chapterCount) * 100);
            progress = `
        <div class="progress">
          <div class="progress-bar"><div style="width: ${percent}%"></div></div>
          <div class="progress-text"><span>Chapter ${book.chapter} of ${book.chapterCount}</span><span>${percent}%</span></div>
        </div>`;
            readButton = `<a class="btn btn-primary btn-small" href="${readerLink(book, chapter)}">Continue reading</a>`;
        }
        else {
            progress = `<div class="progress"><div class="progress-text"><span>Reading your own copy</span></div></div>`;
        }
        html += `
      <article class="reading-card">
        <img src="assets/${escapeHtml(book.image)}" alt="${escapeHtml(book.title)} cover">
        <div class="card-body">
          <h3>${escapeHtml(book.title)}</h3>
          <p class="card-author">${escapeHtml(book.author)}</p>
          <div class="card-tags"><span>${escapeHtml(book.genre)}</span><span>${escapeHtml(book.year)}</span></div>
          <p class="stars" aria-label="Rating ${escapeHtml(book.rating)} out of 5">${getStars(book.rating)} <small>${escapeHtml(book.rating)}</small></p>
          ${progress}
          <div class="card-actions">
            ${readButton}
            <button class="btn btn-outline btn-small finish-btn" type="button" data-slug="${escapeHtml(book.slug)}" data-total="${book.chapterCount}">✓ Mark finished</button>
            ${buyLink(book, "btn btn-outline btn-small")}
          </div>
        </div>
      </article>`;
    }
    readingList.innerHTML = html;
}
////////// FINISHED + FAVORITES SHELVES
function renderShelf(container, list, badge, badgeClass, emptyText) {
    if (list.length === 0) {
        container.innerHTML = emptyBox(emptyText);
        return;
    }
    let html = "";
    for (const book of list) {
        let readButton = "";
        if (book.chapterCount > 0) {
            readButton = `<a class="btn btn-primary btn-small" href="${readerLink(book, 1)}">📖 Read</a>`;
        }
        html += `
      <article class="shelf-book">
        <div class="shelf-cover">
          <img src="assets/${escapeHtml(book.image)}" alt="${escapeHtml(book.title)} cover">
          <span class="badge ${badgeClass}">${badge}</span>
        </div>
        <h3>${escapeHtml(book.title)}</h3>
        <p>${escapeHtml(book.author)} · <span class="stars">★</span> ${escapeHtml(book.rating)}</p>
        <div class="card-actions">
          ${readButton}
          ${buyLink(book, "btn btn-outline btn-small")}
        </div>
      </article>`;
    }
    container.innerHTML = html;
}
////////// LOAD PROFILE
async function loadProfile() {
    if (!localStorage.getItem("bookverse-token")) {
        showMessage("You are not signed in", "Sign in on the library page to see your reading profile.");
        return;
    }
    try {
        const response = await fetch(apiUrl("/api/profile"), { headers: authHeaders() });
        if (response.status === 401) {
            localStorage.removeItem("bookverse-token");
            showMessage("Your session expired", "Please sign in again on the library page.");
            return;
        }
        if (!response.ok)
            throw new Error("Could not load your profile");
        const data = await response.json();
        const user = objectProperty(data, "user");
        const stats = objectProperty(data, "stats");
        const reading = objectProperty(data, "reading");
        const finished = objectProperty(data, "finished");
        const favorites = objectProperty(data, "favorites");
        const name = objectProperty(user, "name");
        const email = objectProperty(user, "email");
        const createdAt = objectProperty(user, "createdAt");
        if (typeof name !== "string" || typeof email !== "string" || typeof createdAt !== "string") {
            throw new Error("Profile response was not valid");
        }
        if (!isReadingList(reading) || !isReadingList(finished) || !isBookList(favorites)) {
            throw new Error("Profile response was not valid");
        }
        // header
        getElement("#avatar").textContent = name.charAt(0).toUpperCase();
        getElement("#profileName").textContent = name;
        getElement("#profileEmail").textContent = "✉ " + email;
        const since = new Date(createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" });
        getElement("#profileSince").textContent = "📅 Member since " + since;
        // stats
        getElement("#statReading").textContent = String(reading.length);
        getElement("#statFinished").textContent = String(finished.length);
        getElement("#statFavorites").textContent = String(favorites.length);
        getElement("#statChapters").textContent = String(objectProperty(stats, "chaptersRead") ?? 0);
        getElement("#countReading").textContent = countText(reading.length);
        getElement("#countFinished").textContent = countText(finished.length);
        getElement("#countFavorites").textContent = countText(favorites.length);
        renderReading(reading);
        renderShelf(finishedList, finished, "✓ Finished", "", "No finished books yet.");
        renderShelf(favoritesList, favorites, "♥ Favorite", "badge-love", "No favorites yet.");
        profileMessage.classList.add("hidden");
        profilePage.classList.remove("hidden");
    }
    catch (error) {
        console.error(error);
        showMessage("Could not load your profile", "The server may be waking up. Try again in a moment.");
    }
}
////////// MARK FINISHED
readingList.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.classList.contains("finish-btn"))
        return;
    const slug = target.dataset.slug ?? "";
    const total = Number(target.dataset.total ?? "0");
    target.disabled = true;
    const response = await fetch(apiUrl(`/api/reading/${encodeURIComponent(slug)}`), {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ status: "finished", chapter: total }),
    });
    if (!response.ok) {
        target.disabled = false;
        target.textContent = "Could not save, try again";
        return;
    }
    await loadProfile();
});
getElement("#signOutBtn").addEventListener("click", () => {
    localStorage.removeItem("bookverse-token");
    window.location.href = "index.html";
});
void loadProfile();
