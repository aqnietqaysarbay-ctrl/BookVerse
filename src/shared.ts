// Small helpers used by the profile page (profile.ts) and the reader page (read.ts)

export interface Book {
  slug: string;
  title: string;
  author: string;
  year: number;
  genre: string;
  rating: number;
  image: string;
  buyUrl?: string | null;
  chapterCount: number;
}

// Reads one property from data that came from the server
export function objectProperty(value: unknown, key: string) {
  if (value === null || typeof value !== "object") return undefined;
  return Reflect.get(value, key);
}

export function isBook(value: unknown): value is Book {
  return typeof objectProperty(value, "slug") === "string" &&
    typeof objectProperty(value, "title") === "string" &&
    typeof objectProperty(value, "author") === "string" &&
    typeof objectProperty(value, "year") === "number" &&
    typeof objectProperty(value, "genre") === "string" &&
    typeof objectProperty(value, "rating") === "number" &&
    typeof objectProperty(value, "image") === "string" &&
    typeof objectProperty(value, "chapterCount") === "number";
}

export function getElement(selector: string) {
  const element = document.querySelector(selector);
  if (!(element instanceof HTMLElement)) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

export function escapeHtml(value: string | number) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function getStars(rating: number) {
  const rounded = Math.round(rating);
  return "★★★★★".slice(0, rounded) + "☆☆☆☆☆".slice(0, 5 - rounded);
}

// Only links that start with https:// are shown, so nothing strange can run
export function buyLink(book: Book, className: string) {
  if (!book.buyUrl || !book.buyUrl.startsWith("https://")) return "";
  return `<a class="${className}" href="${escapeHtml(book.buyUrl)}" target="_blank" rel="noopener noreferrer">🛒 Buy</a>`;
}

export function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("bookverse-token") ?? ""}`,
  };
}

// Dark mode is saved, so every page opens in the same theme
export function setupTheme(button: HTMLElement) {
  if (localStorage.getItem("bookverse-theme") === "dark") {
    document.body.classList.add("dark");
  }

  function updateLabel() {
    if (document.body.classList.contains("dark")) {
      button.textContent = "Light Mode";
    } else {
      button.textContent = "Dark Mode";
    }
  }

  updateLabel();
  button.addEventListener("click", () => {
    document.body.classList.toggle("dark");
    if (document.body.classList.contains("dark")) {
      localStorage.setItem("bookverse-theme", "dark");
    } else {
      localStorage.setItem("bookverse-theme", "light");
    }
    updateLabel();
  });
}

// The address of the live server on Render
const liveServer = "https://bookverse-e8jg.onrender.com";

// GitHub Pages only hosts files, it has no server or database.
// So when the site is opened on github.io, requests go to the server on Render.
// On localhost and on Render the server is on the same address, so the path stays as it is.
export function apiUrl(path: string) {
  if (window.location.hostname.endsWith("github.io")) {
    return liveServer + path;
  }
  return path;
}
