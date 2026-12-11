import { apiUrl, authHeaders, buyLink, escapeHtml, getElement, isBook, objectProperty, setupTheme } from "./shared.js";
const bookTitle = getElement("#bookTitle");
const chapterLabel = getElement("#chapterLabel");
const progressBar = getElement("#progressBar");
const readerNote = getElement("#readerNote");
const readerMessage = getElement("#readerMessage");
const reader = getElement("#reader");
const readerNav = getElement("#readerNav");
const chapterText = getElement("#chapterText");
const prevButton = getElement("#prevBtn");
const nextButton = getElement("#nextBtn");
const chapterSelect = getElement("#chapterSelect");
setupTheme(getElement("#darkModeBtn"));
// read.html?book=pride-and-prejudice&chapter=3
const params = new URLSearchParams(window.location.search);
const slug = params.get("book") ?? "";
let currentChapter = Number(params.get("chapter") ?? "1");
if (!Number.isInteger(currentChapter) || currentChapter < 1) {
    currentChapter = 1;
}
let totalChapters = 0;
const signedIn = localStorage.getItem("bookverse-token") !== null;
if (!signedIn) {
    readerNote.innerHTML = 'You are reading as a guest. <a href="index.html">Sign in</a> to save your progress.';
    readerNote.classList.remove("hidden");
}
////////// TEXT SIZE
let textSize = Number(localStorage.getItem("bookverse-reader-size") ?? "1.15");
if (!(textSize >= 0.95 && textSize <= 1.6)) {
    textSize = 1.15;
}
function changeTextSize(step) {
    textSize = Math.min(1.6, Math.max(0.95, textSize + step));
    document.body.style.setProperty("--reader-size", textSize + "rem");
    localStorage.setItem("bookverse-reader-size", String(textSize));
}
changeTextSize(0);
getElement("#smallerBtn").addEventListener("click", () => changeTextSize(-0.1));
getElement("#biggerBtn").addEventListener("click", () => changeTextSize(0.1));
function showMessage(title, text, actions) {
    getElement("#messageTitle").textContent = title;
    getElement("#messageText").textContent = text;
    getElement("#messageActions").innerHTML = actions;
    readerMessage.classList.remove("hidden");
    reader.classList.add("hidden");
    readerNav.classList.add("hidden");
}
// Shows the book cover and a Buy link for books that are under copyright
async function showCopyrightBook() {
    const response = await fetch(apiUrl(`/api/books/${encodeURIComponent(slug)}`));
    const book = await response.json();
    if (!isBook(book)) {
        showMessage("Book not found", "This book is not in the library.", '<a class="btn btn-primary" href="index.html">Back to the library</a>');
        return;
    }
    bookTitle.textContent = book.title;
    const cover = getElement("#messageCover");
    if (cover instanceof HTMLImageElement) {
        cover.src = "assets/" + book.image;
        cover.alt = book.title + " cover";
        cover.classList.remove("hidden");
    }
    showMessage(book.title, `${book.title} by ${book.author} is still under copyright, so the full text cannot be shared here. You can buy it and still track your reading in your profile.`, `${buyLink(book, "btn btn-primary")} <a class="btn btn-outline" href="index.html">Back to the library</a>`);
}
// Turns one paragraph into HTML. Text between _underscores_ is italic in Project Gutenberg books
function paragraphHtml(paragraph) {
    const parts = paragraph.split("_");
    let html = "";
    for (let i = 0; i < parts.length; i++) {
        if (i % 2 === 1) {
            html += "<em>" + escapeHtml(parts[i]) + "</em>";
        }
        else {
            html += escapeHtml(parts[i]);
        }
    }
    return "<p>" + html + "</p>";
}
function fillChapterSelect() {
    if (!(chapterSelect instanceof HTMLSelectElement) || chapterSelect.options.length === totalChapters)
        return;
    let html = "";
    for (let number = 1; number <= totalChapters; number++) {
        html += `<option value="${number}">Chapter ${number}</option>`;
    }
    chapterSelect.innerHTML = html;
}
////////// SAVE PROGRESS
async function saveProgress(status, chapter) {
    if (!signedIn)
        return;
    const response = await fetch(apiUrl(`/api/reading/${encodeURIComponent(slug)}`), {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ status: status, chapter: chapter }),
    });
    if (!response.ok) {
        console.error("Could not save reading progress");
    }
}
////////// LOAD CHAPTER
async function loadChapter(number) {
    try {
        const response = await fetch(apiUrl(`/api/books/${encodeURIComponent(slug)}/chapters/${number}`));
        const data = await response.json();
        const errorMessage = objectProperty(data, "error");
        if (response.status === 404 && typeof errorMessage === "string" && errorMessage.includes("copyright")) {
            await showCopyrightBook();
            return;
        }
        if (!response.ok) {
            showMessage("Chapter not found", typeof errorMessage === "string" ? errorMessage : "Try another chapter.", '<a class="btn btn-primary" href="index.html">Back to the library</a>');
            return;
        }
        const book = objectProperty(data, "book");
        const title = objectProperty(book, "title");
        const author = objectProperty(book, "author");
        const chapterTitle = objectProperty(data, "title");
        const content = objectProperty(data, "content");
        const total = objectProperty(data, "total");
        if (typeof title !== "string" || typeof author !== "string" || typeof chapterTitle !== "string" ||
            typeof content !== "string" || typeof total !== "number") {
            throw new Error("Chapter response was not valid");
        }
        currentChapter = number;
        totalChapters = total;
        document.title = `${title} · ${chapterTitle}`;
        bookTitle.textContent = title;
        chapterLabel.textContent = `Chapter ${number} of ${total}`;
        getElement("#readerBook").textContent = `${title} — ${author}`;
        getElement("#chapterTitle").textContent = chapterTitle;
        progressBar.style.width = Math.round((number / total) * 100) + "%";
        let html = "";
        for (const paragraph of content.split("\n\n")) {
            html += paragraphHtml(paragraph);
        }
        chapterText.innerHTML = html;
        fillChapterSelect();
        if (chapterSelect instanceof HTMLSelectElement)
            chapterSelect.value = String(number);
        if (prevButton instanceof HTMLButtonElement)
            prevButton.disabled = number === 1;
        if (number === total) {
            nextButton.textContent = "Finish book ✓";
        }
        else {
            nextButton.textContent = "Next →";
        }
        readerMessage.classList.add("hidden");
        reader.classList.remove("hidden");
        readerNav.classList.remove("hidden");
        // keep the chapter in the address bar, so a refresh stays on the same page
        window.history.replaceState(null, "", `read.html?book=${encodeURIComponent(slug)}&chapter=${number}`);
        window.scrollTo({ top: 0 });
        await saveProgress("reading", number);
    }
    catch (error) {
        console.error(error);
        showMessage("Reading needs the server", "Could not load this chapter. If you opened the GitHub Pages version, use the live site on Render instead.", '<a class="btn btn-primary" href="index.html">Back to the library</a>');
    }
}
prevButton.addEventListener("click", () => {
    if (currentChapter > 1)
        void loadChapter(currentChapter - 1);
});
nextButton.addEventListener("click", async () => {
    if (currentChapter < totalChapters) {
        void loadChapter(currentChapter + 1);
        return;
    }
    // last chapter: mark the book as finished
    if (!signedIn) {
        readerNote.innerHTML = 'You finished the book! 🎉 <a href="index.html">Sign in</a> to keep it in your profile.';
        readerNote.classList.remove("hidden");
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
    }
    await saveProgress("finished", totalChapters);
    window.location.href = "profile.html";
});
chapterSelect.addEventListener("change", () => {
    if (chapterSelect instanceof HTMLSelectElement)
        void loadChapter(Number(chapterSelect.value));
});
// ← and → keys turn the pages
document.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLSelectElement)
        return;
    if (event.key === "ArrowLeft" && currentChapter > 1)
        void loadChapter(currentChapter - 1);
    if (event.key === "ArrowRight" && currentChapter < totalChapters)
        void loadChapter(currentChapter + 1);
});
if (slug === "") {
    showMessage("No book selected", "Choose a book in the library first.", '<a class="btn btn-primary" href="index.html">Back to the library</a>');
}
else {
    void loadChapter(currentChapter);
}
