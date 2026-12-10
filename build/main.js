function objectProperty(value, key) {
    if (value === null || typeof value !== "object")
        return undefined;
    return Reflect.get(value, key);
}
function isBook(value) {
    return typeof objectProperty(value, "title") === "string" &&
        typeof objectProperty(value, "author") === "string" &&
        typeof objectProperty(value, "year") === "number" &&
        typeof objectProperty(value, "genre") === "string" &&
        typeof objectProperty(value, "rating") === "number" &&
        Array.isArray(objectProperty(value, "tags")) &&
        typeof objectProperty(value, "image") === "string" &&
        typeof objectProperty(value, "description") === "string";
}
function isBookList(value) {
    return Array.isArray(value) && value.every(isBook);
}
function isStringList(value) {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function isAccount(value) {
    return typeof objectProperty(value, "id") === "number" &&
        typeof objectProperty(value, "name") === "string" &&
        typeof objectProperty(value, "email") === "string";
}
function isAuthResult(value) {
    return typeof objectProperty(value, "token") === "string" && isAccount(objectProperty(value, "user"));
}
function getSortOption(value) {
    if (value === "title" || value === "year-old" || value === "year-new" || value === "favorites")
        return value;
    return "rating";
}
function getElement(selector) {
    const element = document.querySelector(selector);
    if (!(element instanceof HTMLElement))
        throw new Error(`Required page element not found: ${selector}`);
    return element;
}
function getInput(selector) {
    const element = getElement(selector);
    if (!(element instanceof HTMLInputElement))
        throw new Error(`Input not found: ${selector}`);
    return element;
}
function getSelect(selector) {
    const element = getElement(selector);
    if (!(element instanceof HTMLSelectElement))
        throw new Error(`Select not found: ${selector}`);
    return element;
}
function getForm(selector) {
    const element = getElement(selector);
    if (!(element instanceof HTMLFormElement))
        throw new Error(`Form not found: ${selector}`);
    return element;
}
const booksContainer = getElement("#booksContainer");
const slider = getElement(".slider");
const carouselTrack = getElement(".carouselTrack");
const carouselDots = getElement(".carouselDots");
const searchInput = getInput("#search");
const genreSelect = getSelect("#genreFilter");
const sortSelect = getSelect("#sortSelect");
const resultCount = getElement("#resultCount");
const resetButton = getElement("#resetBtn");
const modal = getElement("#bookModal");
const modalBox = getElement(".modalBox");
const themeButton = getElement("#darkModeBtn");
const favoriteCount = getElement("#favoriteCount");
const accountButton = getElement("#accountBtn");
const authModal = getElement("#authModal");
const authForm = getForm("#authForm");
const authStatus = getElement("#authStatus");
const authNameField = getElement(".name-field");
const authTitle = getElement("#authTitle");
const authSubmit = getElement(".auth-submit");
let books = [];
let currentSlide = 0;
let carouselTimer;
let backendAvailable = true;
let authMode = "login";
let currentUser = null;
const favorites = new Set(readGuestFavorites());
function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
function bookId(book) {
    return book.title.toLowerCase().replaceAll(" ", "-");
}
async function saveFavorites() {
    if (!backendAvailable || !currentUser) {
        localStorage.setItem("bookverse-guest-favorites", JSON.stringify([...favorites]));
        favoriteCount.textContent = String(favorites.size);
        return;
    }
    const response = await fetch("/api/favorites", {
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("bookverse-token") ?? ""}`,
        },
        body: JSON.stringify({ favorites: [...favorites] }),
    });
    if (!response.ok)
        throw new Error("Could not save favorites");
    favoriteCount.textContent = String(favorites.size);
}
function readGuestFavorites() {
    try {
        const value = JSON.parse(localStorage.getItem("bookverse-guest-favorites") || "[]");
        return isStringList(value) ? value : [];
    }
    catch {
        return [];
    }
}
function updateAccountButton() {
    accountButton.textContent = currentUser ? `Sign out (${currentUser.name})` : "Sign in";
    accountButton.title = currentUser ? `Signed in as ${currentUser.email}. Click to sign out.` : "Sign in or create an account";
}
function showAuth(mode = "login") {
    setAuthMode(mode);
    authStatus.textContent = "";
    authModal.classList.add("show");
    authModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    const emailInput = authForm.querySelector('input[name="email"]');
    if (emailInput instanceof HTMLInputElement)
        emailInput.focus();
}
function closeAuth() {
    authModal.classList.remove("show");
    authModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
}
function setAuthMode(mode) {
    authMode = mode;
    const isRegister = mode === "register";
    authTitle.textContent = isRegister ? "Create your account" : "Welcome back";
    authSubmit.textContent = isRegister ? "Create account" : "Sign in";
    authNameField.classList.toggle("hidden", !isRegister);
    authNameField.querySelector("input")?.toggleAttribute("required", isRegister);
    const password = authForm.querySelector('input[name="password"]');
    if (password instanceof HTMLInputElement)
        password.autocomplete = isRegister ? "new-password" : "current-password";
    document.querySelectorAll(".auth-tab").forEach((element) => {
        if (!(element instanceof HTMLButtonElement))
            return;
        const tab = element;
        const active = tab.dataset.authMode === mode;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
    });
}
async function loadAccountFavorites() {
    if (!currentUser)
        return;
    const token = localStorage.getItem("bookverse-token");
    const response = await fetch("/api/favorites", {
        headers: { Authorization: `Bearer ${token ?? ""}` },
    });
    if (!response.ok)
        throw new Error("Could not load account favorites");
    const favoriteData = await response.json();
    if (!isStringList(favoriteData)) {
        throw new Error("Favorites response was not valid");
    }
    const accountFavorites = favoriteData;
    readGuestFavorites().forEach((id) => accountFavorites.push(id));
    favorites.clear();
    [...new Set(accountFavorites)].forEach((id) => favorites.add(id));
    await saveFavorites();
    localStorage.removeItem("bookverse-guest-favorites");
}
async function signOut() {
    localStorage.removeItem("bookverse-token");
    currentUser = null;
    favorites.clear();
    readGuestFavorites().forEach((id) => favorites.add(id));
    updateAccountButton();
    updateStats();
    renderBooks();
}
async function restoreSession() {
    const token = localStorage.getItem("bookverse-token");
    if (!token) {
        readGuestFavorites().forEach((id) => favorites.add(id));
        updateAccountButton();
        return;
    }
    try {
        const response = await fetch("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok)
            throw new Error("Session expired");
        const result = await response.json();
        const user = objectProperty(result, "user");
        if (!isAccount(user))
            throw new Error("Account response was not valid");
        currentUser = user;
        await loadAccountFavorites();
    }
    catch {
        localStorage.removeItem("bookverse-token");
        currentUser = null;
        readGuestFavorites().forEach((id) => favorites.add(id));
    }
    updateAccountButton();
}
function getStars(rating) {
    const rounded = Math.round(rating);
    return "★★★★★".slice(0, rounded) + "☆☆☆☆☆".slice(0, 5 - rounded);
}
function populateGenres() {
    const genres = [...new Set(books.map((book) => book.genre))].sort();
    genreSelect.innerHTML = '<option value="">All Genres</option>';
    genres.forEach((genre) => {
        genreSelect.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(genre)}">${escapeHtml(genre)}</option>`);
    });
}
function updateStats() {
    const genres = new Set(books.map((book) => book.genre));
    const average = books.length ? books.reduce((sum, book) => sum + book.rating, 0) / books.length : 0;
    getElement("#bookCount").textContent = String(books.length);
    getElement("#genreCount").textContent = String(genres.size);
    getElement("#avgRating").textContent = average.toFixed(1);
    favoriteCount.textContent = String(favorites.size);
}
function createBookCard(book) {
    const id = bookId(book);
    const isFavorite = favorites.has(id);
    const card = document.createElement("article");
    card.className = "book-card";
    card.tabIndex = 0;
    card.innerHTML = `
    <div class="cover-wrap">
      <img src="assets/${escapeHtml(book.image)}" alt="${escapeHtml(book.title)} cover">
      <button class="favorite-btn ${isFavorite ? "active" : ""}" type="button" aria-label="Toggle favorite for ${escapeHtml(book.title)}">${isFavorite ? "♥" : "♡"}</button>
    </div>
    <div class="book-content">
      <h3>${escapeHtml(book.title)}</h3>
      <p class="book-meta">${escapeHtml(book.author)} · ${escapeHtml(book.year)}</p>
      <p class="book-meta">${escapeHtml(book.genre)}</p>
      <div class="tags">${book.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
      <div class="rating"><span class="stars" aria-label="${escapeHtml(book.rating)} out of 5">${getStars(book.rating)}</span><strong>${escapeHtml(book.rating)}</strong></div>
    </div>`;
    card.addEventListener("click", () => openModal(book));
    card.addEventListener("keydown", (event) => {
        if (event.target === card && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            openModal(book);
        }
    });
    const favoriteButton = card.querySelector(".favorite-btn");
    if (favoriteButton instanceof HTMLButtonElement) {
        favoriteButton.addEventListener("click", (event) => {
            event.stopPropagation();
            void toggleFavorite(book);
        });
    }
    return card;
}
function getFilteredBooks() {
    const query = searchInput.value.trim().toLowerCase();
    const genre = genreSelect.value;
    const filtered = books.filter((book) => {
        const searchable = [book.title, book.author, book.genre, book.year, ...book.tags].join(" ").toLowerCase();
        return searchable.includes(query) && (!genre || book.genre === genre);
    });
    const sort = getSortOption(sortSelect.value);
    return filtered.sort((a, b) => {
        if (sort === "title")
            return a.title.localeCompare(b.title);
        if (sort === "year-old")
            return a.year - b.year;
        if (sort === "year-new")
            return b.year - a.year;
        if (sort === "favorites")
            return Number(favorites.has(bookId(b))) - Number(favorites.has(bookId(a)));
        return b.rating - a.rating;
    });
}
function renderBooks() {
    const filtered = getFilteredBooks();
    booksContainer.replaceChildren();
    if (!filtered.length) {
        booksContainer.innerHTML = '<div class="empty-state"><h3>No books found</h3><p>Try a different search term, genre, or sort option.</p></div>';
    }
    else {
        filtered.forEach((book) => booksContainer.appendChild(createBookCard(book)));
    }
    resultCount.textContent = `${filtered.length} of ${books.length} books shown`;
}
function renderFeatured() {
    const featured = [...books].sort((a, b) => b.rating - a.rating).slice(0, 5);
    slider.replaceChildren();
    carouselTrack.replaceChildren();
    carouselDots.replaceChildren();
    featured.forEach((book, index) => {
        const carouselSlide = document.createElement("div");
        carouselSlide.className = "carouselSlide";
        carouselSlide.innerHTML = `
      <img src="assets/${escapeHtml(book.image)}" alt="${escapeHtml(book.title)}">
      <div class="carouselInfo"><h3>${escapeHtml(book.title)}</h3><p>${escapeHtml(book.description)}</p>
        <div class="meta-row"><span class="pill">${escapeHtml(book.author)}</span><span class="pill">${escapeHtml(book.genre)}</span><span class="pill">★ ${escapeHtml(book.rating)}</span></div>
      </div>`;
        carouselTrack.appendChild(carouselSlide);
        const dot = document.createElement("button");
        dot.className = `dot ${index === 0 ? "active" : ""}`;
        dot.type = "button";
        dot.setAttribute("aria-label", `Go to slide ${index + 1}`);
        dot.addEventListener("click", () => {
            currentSlide = index;
            showSlide();
            restartCarousel();
        });
        carouselDots.appendChild(dot);
        const slide = document.createElement("article");
        slide.className = "slide";
        slide.innerHTML = `<img src="assets/${escapeHtml(book.image)}" alt="${escapeHtml(book.title)} cover"><div class="slide-text"><h3>${escapeHtml(book.title)}</h3><p>${escapeHtml(book.author)} · ★ ${escapeHtml(book.rating)}</p></div>`;
        slide.addEventListener("click", () => openModal(book));
        slider.appendChild(slide);
    });
    currentSlide = 0;
    showSlide();
    restartCarousel();
}
function showSlide() {
    const slides = carouselTrack.querySelectorAll(".carouselSlide");
    if (!slides.length)
        return;
    currentSlide = (currentSlide + slides.length) % slides.length;
    carouselTrack.style.transform = `translateX(-${currentSlide * 100}%)`;
    carouselDots.querySelectorAll(".dot").forEach((dot, index) => dot.classList.toggle("active", index === currentSlide));
}
function restartCarousel() {
    window.clearInterval(carouselTimer);
    carouselTimer = window.setInterval(() => {
        currentSlide++;
        showSlide();
    }, 4500);
}
function openModal(book) {
    const isFavorite = favorites.has(bookId(book));
    modalBox.innerHTML = `
    <div class="modal-cover"><img src="assets/${escapeHtml(book.image)}" alt="${escapeHtml(book.title)} cover"></div>
    <div class="modal-text"><button class="close" type="button" aria-label="Close modal">&times;</button>
      <h3>${escapeHtml(book.title)}</h3><p class="book-meta">${escapeHtml(book.author)}</p>
      <p class="modal-description">${escapeHtml(book.description)}</p>
      <div class="detail-list"><div class="detail"><span>Genre</span>${escapeHtml(book.genre)}</div><div class="detail"><span>Year</span>${escapeHtml(book.year)}</div><div class="detail"><span>Rating</span>${escapeHtml(book.rating)} / 5</div><div class="detail"><span>Status</span>${isFavorite ? "Favorite" : "Not saved"}</div></div>
      <div class="tags">${book.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
      <button class="btn btn-primary modal-favorite" type="button">${isFavorite ? "Remove Favorite" : "Add Favorite"}</button>
    </div>`;
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    const closeButton = modalBox.querySelector(".close");
    if (closeButton instanceof HTMLButtonElement) {
        closeButton.focus();
        closeButton.addEventListener("click", closeModal);
    }
    modalBox.querySelector(".modal-favorite")?.addEventListener("click", () => void toggleFavorite(book).then(() => openModal(book)));
}
function closeModal() {
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
}
async function toggleFavorite(book) {
    const id = bookId(book);
    const wasFavorite = favorites.has(id);
    if (wasFavorite)
        favorites.delete(id);
    else
        favorites.add(id);
    try {
        await saveFavorites();
        updateStats();
        renderBooks();
    }
    catch (error) {
        if (wasFavorite)
            favorites.add(id);
        else
            favorites.delete(id);
        console.error(error);
        resultCount.textContent = "Could not save your favorites.";
    }
}
async function loadData() {
    try {
        const booksResponse = await fetch("/api/books");
        if (!booksResponse.ok)
            throw new Error("The server could not load library data");
        const bookData = await booksResponse.json();
        if (!isBookList(bookData))
            throw new Error("The books response was not valid");
        books = bookData;
    }
    catch (error) {
        backendAvailable = false;
        try {
            const response = await fetch("data.json");
            if (!response.ok)
                throw new Error("Could not load data.json");
            const bookData = await response.json();
            if (!isBookList(bookData))
                throw new Error("The local book data was not valid");
            books = bookData;
            readGuestFavorites().forEach((id) => favorites.add(id));
            console.info("Using the static preview. Run npm run dev to use the backend.");
        }
        catch (fallbackError) {
            resultCount.textContent = "Could not load books. Check that data.json is available.";
            console.error(error, fallbackError);
            return;
        }
    }
    if (backendAvailable)
        await restoreSession();
    else
        updateAccountButton();
    populateGenres();
    updateStats();
    renderFeatured();
    renderBooks();
}
getElement(".next").addEventListener("click", () => {
    currentSlide++;
    showSlide();
    restartCarousel();
});
getElement(".prev").addEventListener("click", () => {
    currentSlide--;
    showSlide();
    restartCarousel();
});
searchInput.addEventListener("input", renderBooks);
genreSelect.addEventListener("change", renderBooks);
sortSelect.addEventListener("change", renderBooks);
resetButton.addEventListener("click", () => {
    searchInput.value = "";
    genreSelect.value = "";
    sortSelect.value = "rating";
    renderBooks();
});
modal.addEventListener("click", (event) => {
    if (event.target === modal)
        closeModal();
});
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("show"))
        closeModal();
    if (event.key === "Escape" && authModal.classList.contains("show"))
        closeAuth();
});
accountButton.addEventListener("click", () => {
    if (currentUser)
        void signOut();
    else
        showAuth("login");
});
document.querySelectorAll(".auth-tab").forEach((element) => {
    if (!(element instanceof HTMLButtonElement))
        return;
    const tab = element;
    tab.addEventListener("click", () => {
        const mode = tab.dataset.authMode;
        if (mode === "login" || mode === "register")
            setAuthMode(mode);
    });
});
authModal.addEventListener("click", (event) => {
    if (event.target === authModal)
        closeAuth();
});
const authCloseButton = authModal.querySelector(".auth-close");
if (authCloseButton instanceof HTMLButtonElement)
    authCloseButton.addEventListener("click", closeAuth);
authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authStatus.textContent = "";
    if (!backendAvailable) {
        authStatus.textContent = "Accounts need the backend. Start it with npm run dev and open the Vite address.";
        return;
    }
    const formData = new FormData(authForm);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const body = authMode === "register"
        ? { email, password, name: String(formData.get("name") ?? "").trim() }
        : { email, password };
    try {
        const response = await fetch(`/auth/${authMode === "register" ? "register" : "login"}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const result = await response.json();
        const errorMessage = objectProperty(result, "error");
        if (!response.ok)
            throw new Error(typeof errorMessage === "string" ? errorMessage : "Could not complete that request");
        if (authMode === "register") {
            const password = authForm.querySelector('input[name="password"]');
            if (password instanceof HTMLInputElement)
                password.value = "";
            setAuthMode("login");
            authStatus.textContent = "Account created. Sign in with your new account.";
            return;
        }
        if (!isAuthResult(result))
            throw new Error("The server returned an invalid login response");
        localStorage.setItem("bookverse-token", result.token);
        currentUser = result.user;
        await loadAccountFavorites();
        updateAccountButton();
        updateStats();
        renderBooks();
        closeAuth();
    }
    catch (error) {
        authStatus.textContent = error instanceof Error ? error.message : "Could not sign in. Try again.";
    }
});
themeButton.addEventListener("click", () => {
    document.body.classList.toggle("dark");
    themeButton.textContent = document.body.classList.contains("dark") ? "Light Mode" : "Dark Mode";
});
void loadData();
