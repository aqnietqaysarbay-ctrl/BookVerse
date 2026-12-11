import "dotenv/config";
import express, { type Request } from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import path from "node:path";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

let jwtSecret = "";
if (process.env.JWT_SECRET) {
  jwtSecret = process.env.JWT_SECRET;
} else {
  throw new Error("JWT_SECRET is missing in .env");
}

const app = express();

let port = 3000;
if (process.env.PORT) {
  port = Number(process.env.PORT);
}

app.use(cors());
app.use(express.json({ limit: "100kb" }));

////////// VALIDATION SCHEMAS

const registerSchema = z.object({
  name: z
    .string("Name is required")
    .trim()
    .min(1, "Name is required")
    .max(80, "Name must be 80 characters or less"),
  email: z.email("Enter a valid email address"),
  password: z
    .string("Password is required")
    .min(8, "Password must be 8–72 characters")
    .max(72, "Password must be 8–72 characters"),
});

const loginSchema = z.object({
  email: z.string("Email is required").min(1, "Email is required"),
  password: z.string("Password is required").min(1, "Password is required"),
});

const favoritesSchema = z.object({
  favorites: z
    .array(z.string(), "Favorites must be a list of book IDs")
    .max(100, "Too many favorites"),
});

const readingSchema = z.object({
  status: z.enum(["reading", "finished"], "Status must be reading or finished"),
  // the last chapter the user opened (optional)
  chapter: z
    .number("Chapter must be a number")
    .int("Chapter must be a whole number")
    .min(0, "Chapter cannot be negative")
    .optional(),
});


const tokenSchema = z.object({
  userId: z.number(),
});

////////// CHECK TOKEN
function getUserId(req: Request) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }

  const token = header.replace("Bearer ", "");

  try {
    const payload = jwt.verify(token, jwtSecret);
    const result = tokenSchema.safeParse(payload);

    if (!result.success) {
      return null;
    }

    return result.data.userId;
  } catch (error) {
    return null;
  }
}

////////// REGISTER
app.post("/auth/register", async (req, res) => {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      let message = "Name, email and password are required";
      const firstIssue = result.error.issues[0];
      if (firstIssue) {
        message = firstIssue.message;
      }

      return res.status(400).json({
        error: message,
        errors: result.error.issues,
      });
    }

    const body = result.data;
    const email = body.email.toLowerCase();

    const exists = await prisma.user.findUnique({
      where: { email: email },
    });

    if (exists) {
      return res.status(400).json({
        error: "Email is already registered",
      });
    }

    const hashedPassword = await bcrypt.hash(body.password, 10);

    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: email,
        password: hashedPassword,
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    res.status(201).json({ user });
  } catch (error) {
    console.error("REGISTER ERROR:", error);
    res.status(500).json({
      error: "Registration failed",
    });
  }
});

////////// LOGIN
app.post("/auth/login", async (req, res) => {
  try {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Email and password are required",
        errors: result.error.issues,
      });
    }

    const body = result.data;

    const user = await prisma.user.findUnique({
      where: { email: body.email.trim().toLowerCase() },
    });

    if (!user) {
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    const passwordIsCorrect = await bcrypt.compare(
      body.password,
      user.password,
    );

    if (!passwordIsCorrect) {
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    const token = jwt.sign({ userId: user.id }, jwtSecret, {
      expiresIn: "1d",
    });

    res.status(200).json({
      token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    res.status(500).json({
      error: "Login failed",
    });
  }
});

////////// GET CURRENT USER
app.get("/auth/me", async (req, res) => {
  try {
    const userID = getUserId(req);

    if (!userID) {
      return res.status(401).json({
        error: "Sign in to use your account",
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userID },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        error: "Account not found",
      });
    }

    res.status(200).json({ user });
  } catch (error) {
    console.error("GET ACCOUNT ERROR:", error);
    res.status(500).json({
      error: "Could not load your account",
    });
  }
});

////////// GET BOOKS
app.get("/api/books", async (req, res) => {
  try {
    let search = "";
    if (typeof req.query.search === "string") {
      search = req.query.search.trim();
    }

    let genre = "";
    if (typeof req.query.genre === "string") {
      genre = req.query.genre.trim();
    }
    const where: Prisma.BookWhereInput = {};

    if (genre) {
      where.genre = { equals: genre, mode: "insensitive" };
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { author: { contains: search, mode: "insensitive" } },
        { genre: { contains: search, mode: "insensitive" } },
        { tags: { has: search } },
      ];
    }

    const books = await prisma.book.findMany({
      where: where,
      orderBy: { id: "asc" },
      // _count tells how many chapters each book has (0 = cannot be read here)
      include: { _count: { select: { chapters: true } } },
    });

    const result = [];
    for (const book of books) {
      // Books without chapters cannot be read here, so they are hidden
      if (book._count.chapters === 0) continue;

      result.push({ ...book, chapterCount: book._count.chapters });
    }

    res.status(200).json(result);
  } catch (error) {
    console.error("GET BOOKS ERROR:", error);
    res.status(500).json({
      error: "Could not load books",
    });
  }
});


app.get("/api/books/:slug", async (req, res) => {
  try {
    const book = await prisma.book.findUnique({
      where: { slug: req.params.slug },
      include: { _count: { select: { chapters: true } } },
    });

    // A book without chapters is hidden, so it is "not found" too
    if (!book || book._count.chapters === 0) {
      return res.status(404).json({
        error: "Book not found",
      });
    }

    res.status(200).json({ ...book, chapterCount: book._count.chapters });
  } catch (error) {
    console.error("GET BOOK ERROR:", error);
    res.status(500).json({
      error: "Could not load this book",
    });
  }
});

////////// GET ONE CHAPTER
app.get("/api/books/:slug/chapters/:number", async (req, res) => {
  try {
    const number = Number(req.params.number);

    if (!Number.isInteger(number) || number < 1) {
      return res.status(400).json({
        error: "Chapter number must be 1 or more",
      });
    }

    const book = await prisma.book.findUnique({
      where: { slug: req.params.slug },
    });

    if (!book) {
      return res.status(404).json({
        error: "Book not found",
      });
    }

    const total = await prisma.chapter.count({
      where: { bookId: book.id },
    });

    if (total === 0) {
      return res.status(404).json({
        error: "This book is under copyright and cannot be read here",
      });
    }

    const chapter = await prisma.chapter.findUnique({
      where: {
        bookId_number: { bookId: book.id, number: number },
      },
    });

    if (!chapter) {
      return res.status(404).json({
        error: "Chapter not found",
      });
    }

    res.status(200).json({
      book: {
        slug: book.slug,
        title: book.title,
        author: book.author,
        image: book.image,
        buyUrl: book.buyUrl,
      },
      number: chapter.number,
      title: chapter.title,
      content: chapter.content,
      total: total,
    });
  } catch (error) {
    console.error("GET CHAPTER ERROR:", error);
    res.status(500).json({
      error: "Could not load this chapter",
    });
  }
});


app.get("/api/favorites", async (req, res) => {
  try {
    const userID = getUserId(req);

    if (!userID) {
      return res.status(401).json({
        error: "Sign in to use your account",
      });
    }

    const favorites = await prisma.favorite.findMany({
      where: { userId: userID },
      include: { book: true },
      orderBy: { createdAt: "asc" },
    });

    const slugs = [];
    for (const favorite of favorites) {
      slugs.push(favorite.book.slug);
    }

    res.status(200).json(slugs);
  } catch (error) {
    console.error("GET FAVORITES ERROR:", error);
    res.status(500).json({
      error: "Could not load favorites",
    });
  }
});

////////// SAVE FAVORITES
app.put("/api/favorites", async (req, res) => {
  try {
    const userID = getUserId(req);

    if (!userID) {
      return res.status(401).json({
        error: "Sign in to use your account",
      });
    }

    const result = favoritesSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: "Favorites must be a list of book IDs",
        errors: result.error.issues,
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userID },
    });

    if (!user) {
      return res.status(404).json({
        error: "Account not found",
      });
    }


    const books = await prisma.book.findMany({
      where: { slug: { in: result.data.favorites } },
    });

    const newFavorites = [];
    const slugs = [];
    for (const book of books) {
      newFavorites.push({ userId: userID, bookId: book.id });
      slugs.push(book.slug);
    }


    await prisma.$transaction([
      prisma.favorite.deleteMany({
        where: { userId: userID },
      }),
      prisma.favorite.createMany({
        data: newFavorites,
      }),
    ]);

    res.status(200).json(slugs);
  } catch (error) {
    console.error("SAVE FAVORITES ERROR:", error);
    res.status(500).json({
      error: "Could not save favorites",
    });
  }
});

////////// GET PROFILE
app.get("/api/profile", async (req, res) => {
  try {
    const userID = getUserId(req);

    if (!userID) {
      return res.status(401).json({
        error: "Sign in to use your account",
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userID },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        error: "Account not found",
      });
    }

    // load each book together with how many chapters it has
    const bookWithCount = {
      include: { _count: { select: { chapters: true } } },
    };

    const readings = await prisma.reading.findMany({
      where: { userId: userID },
      include: { book: bookWithCount },
      orderBy: { updatedAt: "desc" },
    });

    const favorites = await prisma.favorite.findMany({
      where: { userId: userID },
      include: { book: bookWithCount },
      orderBy: { createdAt: "desc" },
    });

    // Split the readings into two lists and count the chapters read
    const reading = [];
    const finished = [];
    let chaptersRead = 0;

    for (const item of readings) {
      // skip hidden books (books without chapters)
      if (item.book._count.chapters === 0) continue;

      const book = {
        ...item.book,
        chapterCount: item.book._count.chapters,
        chapter: item.chapter,
        updatedAt: item.updatedAt,
      };

      if (item.status === "finished") {
        finished.push(book);
        chaptersRead = chaptersRead + book.chapterCount;
      } else {
        reading.push(book);
        chaptersRead = chaptersRead + item.chapter;
      }
    }

    const favoriteBooks = [];
    for (const favorite of favorites) {
      // skip hidden books (books without chapters)
      if (favorite.book._count.chapters === 0) continue;

      favoriteBooks.push({
        ...favorite.book,
        chapterCount: favorite.book._count.chapters,
      });
    }

    res.status(200).json({
      user: user,
      stats: {
        reading: reading.length,
        finished: finished.length,
        favorites: favoriteBooks.length,
        chaptersRead: chaptersRead,
      },
      reading: reading,
      finished: finished,
      favorites: favoriteBooks,
    });
  } catch (error) {
    console.error("GET PROFILE ERROR:", error);
    res.status(500).json({
      error: "Could not load your profile",
    });
  }
});

////////// SAVE READING STATUS
app.put("/api/reading/:slug", async (req, res) => {
  try {
    const userID = getUserId(req);

    if (!userID) {
      return res.status(401).json({
        error: "Sign in to use your account",
      });
    }

    const result = readingSchema.safeParse(req.body);

    if (!result.success) {
      // show the first problem Zod found, for example "Chapter must be a number"
      return res.status(400).json({
        error: result.error.issues[0].message,
        errors: result.error.issues,
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userID },
    });

    if (!user) {
      return res.status(404).json({
        error: "Account not found",
      });
    }

    const book = await prisma.book.findUnique({
      where: { slug: req.params.slug },
    });

    if (!book) {
      return res.status(404).json({
        error: "Book not found",
      });
    }

    // the chapter cannot be bigger than the number of chapters in the book
    const total = await prisma.chapter.count({
      where: { bookId: book.id },
    });

    const chapter = result.data.chapter;

    if (chapter !== undefined && chapter > total) {
      return res.status(400).json({
        error: "This book has only " + total + " chapters",
      });
    }

    // upsert = change the status if this book is already in the list,
    // or add a new row if it is not
    const reading = await prisma.reading.upsert({
      where: {
        userId_bookId: { userId: userID, bookId: book.id },
      },
      update: {
        status: result.data.status,
        chapter: chapter,
      },
      create: {
        userId: userID,
        bookId: book.id,
        status: result.data.status,
        chapter: chapter,
      },
    });

    res.status(200).json({
      slug: book.slug,
      status: reading.status,
      chapter: reading.chapter,
    });
  } catch (error) {
    console.error("SAVE READING ERROR:", error);
    res.status(500).json({
      error: "Could not save reading status",
    });
  }
});

////////// DELETE READING STATUS
app.delete("/api/reading/:slug", async (req, res) => {
  try {
    const userID = getUserId(req);

    if (!userID) {
      return res.status(401).json({
        error: "Sign in to use your account",
      });
    }

    const book = await prisma.book.findUnique({
      where: { slug: req.params.slug },
    });

    if (!book) {
      return res.status(404).json({
        error: "Book not found",
      });
    }

    const deleted = await prisma.reading.deleteMany({
      where: { userId: userID, bookId: book.id },
    });

    if (deleted.count === 0) {
      return res.status(404).json({
        error: "This book is not in your reading list",
      });
    }

    res.status(200).json({
      message: "Removed from your reading list",
    });
  } catch (error) {
    console.error("DELETE READING ERROR:", error);
    res.status(500).json({
      error: "Could not remove reading status",
    });
  }
});


app.use(express.static(path.join(process.cwd(), "client-dist")));

app.listen(port, () => {
  console.log("BookVerse server running on port " + port);
});
