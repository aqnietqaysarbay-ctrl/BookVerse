# BookVerse

BookVerse is a TypeScript book library with an Express API, PostgreSQL, Prisma, Zod and JWT authentication. Books, users and favorites are stored in PostgreSQL. `data.json` is the starting list of books that the seed script loads.

## Set up the backend

1. Install Node.js 20 or newer and PostgreSQL.
2. Run `npm install`.
3. Copy `.env.example` to `.env`, then set `DATABASE_URL` to your PostgreSQL database and replace `JWT_SECRET` with a long random value.
4. Run `npm run db:push` to create the `User`, `Book` and `Favorite` tables.
5. Run `npm run db:seed` to load the books from `data.json` (safe to run again).
6. Run `npm run dev` and open the Vite URL it prints, usually `http://localhost:5173`. The API runs on port 3000, so stop other projects that use port 3000 first.

This workspace has a local database in the ignored `.local/postgres` folder on port `55432`. If PostgreSQL is stopped, start it from the project folder with `/opt/homebrew/opt/postgresql@18/bin/pg_ctl -D .local/postgres -l .local/postgres.log -o "-p 55432 -h 127.0.0.1" start`. The generated connection string and JWT secret are in the ignored `.env` file.

Run `npm run build` and then `npm start` for the production server. `PORT` defaults to `3000`.

## Go Live preview

Go Live serves static files and cannot run the API or TypeScript source. The generated browser file at `build/main.js` lets the page load after `npm run build:frontend`; the frontend uses `data.json` and browser storage in this preview. Account creation and cross-device favorites require `npm run dev` with PostgreSQL configured.

## API

- `POST /auth/register` — create an account with `{ "name", "email", "password" }`
- `POST /auth/login` — sign in with `{ "email", "password" }`; returns a one-day JWT and public user details
- `GET /auth/me` — get the signed-in user; requires `Authorization: Bearer <token>`
- `GET /api/books?search=&genre=` — list and filter books
- `GET /api/books/:slug` — get a book by its title slug, for example `the-hobbit`
- `GET /api/favorites` — get the signed-in user's favorite book IDs
- `PUT /api/favorites` — save `{ "favorites": ["1984"] }` for the signed-in user
- `GET /api/books/:slug/chapters/:number` — one chapter of a free classic (Pride and Prejudice, The Great Gatsby)
- `GET /api/profile` — the signed-in user's profile: stats, reading now (with chapter), finished, favorites
- `PUT /api/reading/:slug` — save `{ "status": "reading", "chapter": 5 }` (status is `reading` or `finished`)
- `DELETE /api/reading/:slug` — remove a book from the reading list

## Pages

- `index.html` — the library
- `profile.html` — the reader profile
- `read.html?book=pride-and-prejudice&chapter=1` — the book reader

The full texts in `prisma/books` are public-domain books from Project Gutenberg. `npm run db:seed` splits them into chapters and saves them in the `Chapter` table.

Passwords are hashed with bcrypt. The database schema is in `prisma/schema.prisma`.
