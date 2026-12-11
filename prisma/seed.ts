import "dotenv/config";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

// What one book in data.json looks like
const bookSchema = z.object({
  title: z.string(),
  author: z.string(),
  year: z.number().int(),
  genre: z.string(),
  rating: z.number().min(0).max(5),
  tags: z.array(z.string()),
  image: z.string(),
  description: z.string(),
  buyUrl: z.url().optional(),
});

// Splits a book text file into chapters.
// Every chapter starts with a line like "## Chapter 12" or "## Chapter 12: The Pool of Tears"
// The words after ":" become the chapter title, otherwise the title is "Chapter 12"
function splitChapters(bookText: string) {
  const chapters = [];
  let title = "";
  let lines: string[] = [];

  for (const line of bookText.split("\n")) {
    const heading = line.match(/^## Chapter (\d+)(: (.+))?\s*$/);

    // A normal text line belongs to the chapter we are reading now
    if (!heading) {
      lines.push(line);
      continue;
    }

    // A new heading: save the chapter before it (if there was one)
    if (title !== "") {
      chapters.push({ title: title, content: lines.join("\n").trim() });
    }

    title = "Chapter " + heading[1];
    if (heading[3]) {
      title = heading[3].trim();
    }
    lines = [];
  }

  // Save the last chapter of the book
  if (title !== "") {
    chapters.push({ title: title, content: lines.join("\n").trim() });
  }

  return chapters;
}

async function main() {
  const text = await readFile("data.json", "utf8");
  const result = z.array(bookSchema).safeParse(JSON.parse(text));

  if (!result.success) {
    console.error("data.json is not valid:", result.error.issues);
    process.exitCode = 1;
    return;
  }

  const books = result.data;

  for (const book of books) {
    // "To Kill a Mockingbird" -> "to-kill-a-mockingbird"
    // The frontend makes the same slug, so favorites keep working
    const slug = book.title.toLowerCase().replaceAll(" ", "-");

    // upsert = update the book if the slug exists, create it if it does not
    await prisma.book.upsert({
      where: { slug: slug },
      update: book,
      create: { slug: slug, ...book },
    });
  }

  console.log("Added " + books.length + " books to PostgreSQL.");

  // Public-domain books from Project Gutenberg that can be read on the site
  // The text files are in prisma/books, one file per book slug
  const readableBooks = [
    "pride-and-prejudice",
    "the-great-gatsby",
    "frankenstein",
    "dracula",
    "the-adventures-of-sherlock-holmes",
    "alice-in-wonderland",
    "little-women",
    "jane-eyre",
  ];

  for (const slug of readableBooks) {
    const book = await prisma.book.findUnique({ where: { slug: slug } });
    if (!book) {
      console.error("Book not found for chapters:", slug);
      continue;
    }

    const bookText = await readFile("prisma/books/" + slug + ".txt", "utf8");
    const parts = splitChapters(bookText);

    const chapters = [];
    let number = 0;
    for (const part of parts) {
      number++;
      chapters.push({
        bookId: book.id,
        number: number,
        title: part.title,
        content: part.content,
      });
    }

    // Replace the old chapters of this book with the new ones in one step
    await prisma.$transaction([
      prisma.chapter.deleteMany({ where: { bookId: book.id } }),
      prisma.chapter.createMany({ data: chapters }),
    ]);

    console.log("Added " + chapters.length + " chapters to " + book.title + ".");
  }
}

main()
  .catch((error) => {
    console.error("SEED ERROR:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
