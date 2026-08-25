# Peth Backend — Headless Portfolio CMS API

A secure, scalable headless CMS + REST API backend for a premium graphic design / UI-UX portfolio website. The frontend (Next.js) consumes only the documented API — it never touches the database directly.

## Tech Stack

- **Node.js** + **TypeScript** (ESM)
- **Express** 4 — REST API framework
- **Prisma** ORM — database abstraction (SQLite for dev, PostgreSQL for production)
- **Argon2** — password hashing
- **JWT** — authentication (access + refresh tokens)
- **Zod** — request validation
- **Sharp** — image processing / thumbnail generation
- **Multer** — file upload handling
- **Helmet** + **CORS** + **express-rate-limit** — security
- **Swagger UI** — API documentation
- **Vitest** + **Supertest** — testing

## Requirements

- Node.js 18+ (tested on Node 24)
- npm 10+

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment config
cp .env.example .env

# 3. Generate Prisma client
npm run prisma:generate

# 4. Create database + run migrations
npm run prisma:migrate

# 5. Seed demo content
npm run seed

# 6. Start development server
npm run dev
```

The server starts on `http://localhost:4000`.

## Default Admin Credentials (from seed)

```
Email:    admin@peth-portfolio.local
Password: ChangeMe123!
```

**Change the admin password immediately after first login** via `POST /api/v1/auth/change-password`.

## Environment Variables

See `.env.example` for all configuration options. Key variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `4000` |
| `NODE_ENV` | Environment | `development` |
| `DATABASE_URL` | Database connection string | `file:./dev.db` (SQLite) |
| `JWT_ACCESS_SECRET` | JWT access token secret | **must change** |
| `JWT_REFRESH_SECRET` | JWT refresh token secret | **must change** |
| `FRONTEND_URL` | Allowed CORS origin(s) | `http://localhost:3000` |
| `STORAGE_PROVIDER` | Storage backend (`local`, `s3`, `r2`) | `local` |
| `STORAGE_PUBLIC_BASE_URL` | Public URL for stored files | `http://localhost:4000/uploads` |
| `SMTP_HOST` | SMTP server for email | (optional) |
| `MAX_FILE_SIZE_MB` | Max upload file size | `25` |

## Database

### Development (SQLite)

The default `DATABASE_URL` uses SQLite (`file:./dev.db`), which requires no external database server. The database file is created automatically on first migration.

### Production (PostgreSQL)

1. Change the `provider` in `prisma/schema.prisma` from `sqlite` to `postgresql`
2. Set `DATABASE_URL` to your PostgreSQL connection string:
   ```
   DATABASE_URL=postgresql://user:password@host:5432/peth?schema=public
   ```
3. Run migrations:
   ```bash
   npm run prisma:migrate:prod
   ```

### Migrations

```bash
# Create + apply a new migration (development)
npm run prisma:migrate

# Apply existing migrations (production)
npm run prisma:migrate:prod

# Reset database (⚠️ destroys all data)
npx prisma migrate reset

# Open Prisma Studio (database GUI)
npm run prisma:studio
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot reload (tsx watch) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled server from `dist/` |
| `npm run seed` | Seed database with demo content |
| `npm run prisma:generate` | Generate Prisma client |
| `npm run prisma:migrate` | Create + apply migrations |
| `npm run prisma:migrate:prod` | Apply migrations (production) |
| `npm run prisma:studio` | Open Prisma Studio database GUI |
| `npm test` | Run test suite |
| `npm run typecheck` | TypeScript type checking |
| `npm run lint` | Run ESLint |

## API Documentation

- **Swagger UI**: `http://localhost:4000/api/docs`
- **OpenAPI JSON**: `http://localhost:4000/api/docs.json`
- **Health check**: `http://localhost:4000/health`

See [API_INTEGRATION.md](./API_INTEGRATION.md) for a complete guide on connecting the frontend.

## Storage Configuration

### Local (Development)

Files are stored in the `uploads/` directory and served at `http://localhost:4000/uploads/`.

### S3 / R2 / Cloudinary (Production)

Set these environment variables:
```env
STORAGE_PROVIDER=s3  # or "r2", "cloudinary"
STORAGE_BUCKET=your-bucket
STORAGE_REGION=your-region
STORAGE_ACCESS_KEY=your-access-key
STORAGE_SECRET_KEY=your-secret-key
STORAGE_ENDPOINT=  # for R2 or custom S3 endpoints
STORAGE_PUBLIC_BASE_URL=https://cdn.yourdomain.com
```

## Authentication

1. **Login**: `POST /api/v1/auth/login` → returns `accessToken` + `refreshToken`
2. **Use token**: Send `Authorization: Bearer <accessToken>` header
3. **Refresh**: `POST /api/v1/auth/refresh` with `refreshToken` → new tokens
4. **Logout**: `POST /api/v1/auth/logout` with `refreshToken` to revoke it

Access tokens are short-lived (15 min). Refresh tokens are long-lived (7 days) and rotated on each use.

## Security Features

- Passwords hashed with Argon2
- JWT-based authentication with token rotation
- Helmet security headers
- Configurable CORS (no wildcard in production)
- Rate limiting (global + login + contact form)
- Input validation on every request (Zod)
- File upload validation (MIME type + extension + size)
- SQL injection protection via Prisma ORM
- Soft deletion for important CMS content
- Audit logging for admin actions
- No sensitive data in API responses (no password hashes, no secrets)

## Project Structure

```
src/
├── auth/              # Authentication (JWT, guards, login, refresh)
├── profile/           # Designer profile CMS
├── social-links/      # Social links CMS
├── settings/          # Website settings CMS
├── categories/        # Portfolio categories CMS
├── projects/          # Portfolio projects CMS (core)
├── media/             # Media uploads + management
├── tags/              # Project tags
├── tools/             # Design tools
├── services/          # Services CMS
├── skills/            # Skills CMS
├── testimonials/      # Testimonials CMS
├── design-process/    # Design process steps CMS
├── case-studies/      # Case study content (part of projects)
├── contact/           # Contact form + email service
├── dashboard/         # Admin dashboard statistics
├── audit/             # Audit log
├── common/            # Shared utilities (errors, response, async handler)
├── config/            # Environment + Swagger config
├── database/          # Prisma client
├── storage/           # Storage provider abstraction
├── jobs/              # Background jobs (placeholder)
└── main.ts            # App bootstrap + server
```

## Testing

```bash
# Run all tests
npm test

# Run in watch mode
npm run test:watch
```

Tests use a separate SQLite database (`test.db`) that is automatically created and cleaned between test runs.

## Deployment

### Production Checklist

1. **Set all environment variables** (never use defaults for secrets)
2. **Switch to PostgreSQL** (change `provider` in `prisma/schema.prisma`)
3. **Run migrations**: `npm run prisma:migrate:prod`
4. **Seed if needed**: `npm run seed` (then change admin password)
5. **Build**: `npm run build`
6. **Start**: `npm start`
7. **Configure storage** (S3/R2/Cloudinary)
8. **Configure SMTP** for contact form notifications
9. **Set up reverse proxy** (nginx/Caddy) with HTTPS
10. **Enable process manager** (PM2, systemd, Docker)

### Docker (example)

```dockerfile
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npx prisma generate
RUN npm run build
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
```

## License

MIT
