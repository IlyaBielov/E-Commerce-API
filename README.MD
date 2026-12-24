# E-Commerce API

[![API tests](https://github.com/IlyaBielov/E-Commerce-API/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/IlyaBielov/E-Commerce-API/actions/workflows/tests.yml)

A TypeScript REST API for an online store. Customers can browse products, write reviews, and place orders. Administrators manage the catalog, upload product images, and view all orders.

The API calculates order totals in cents using prices from MongoDB. **Payments are simulated** through a [local Stripe substitute](utils/fakeStripeAPI.ts).

## API overview

All routes use the `/api/v1` prefix.

| Resource | Behavior |
| --- | --- |
| [Auth](routes/authRoutes.ts) | Email verification, signed `HttpOnly` cookies, session renewal, logout, and single-use password reset links. |
| [Users](routes/userRoutes.ts) | Profile and password updates. A new email address takes effect only after verification. |
| [Products](routes/productRoutes.ts) | Public catalog with admin-only product management and image uploads. |
| [Reviews](routes/reviewRoutes.ts) | One review per customer per product. MongoDB aggregation updates the average rating and review count after each change. |
| [Orders](routes/orderRoutes.ts) | Customers can access their own orders. Administrators can access all orders. |

## Technology

- **Backend** — Node.js 26, TypeScript, Express 4, Joi
- **Data** — MongoDB, Mongoose 9
- **Authentication** — JSON Web Tokens, bcryptjs, Nodemailer
- **Testing and CI** — Jest, SWC, Supertest, MongoDB Memory Server, GitHub Actions

## Run locally

Use Node.js 26 and a running MongoDB instance. Create a `.env` file in the project root with a unique JWT secret and [Ethereal](https://ethereal.email/) test credentials. Set `FRONTEND_ORIGIN` to the web client that handles verification and password reset links.

```dotenv
PORT=5000
MONGO_URL=mongodb://127.0.0.1:27017/ecommerce-dev
JWT_SECRET=replace-with-a-random-secret
FRONTEND_ORIGIN=http://localhost:3000
SMTP_USER=your-ethereal-username
SMTP_PASS=your-ethereal-password
```

```bash
npm ci
npm run dev
```

Try the public catalog with `curl http://localhost:5000/api/v1/products`. The first account registered in an empty database receives the admin role. Open the verification link in the Ethereal inbox before signing in.

## Tests and build

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check TypeScript across the API and tests |
| `npm test` | Run unit and integration tests with an isolated database and in-memory email delivery |
| `npm test -- --coverage` | Check coverage and generate `coverage/index.html` |
| `npm run build` | Compile the API into `dist/` |
| `npm start` | Run the compiled server from `dist/app.js` |

[GitHub Actions](.github/workflows/tests.yml) checks types, runs the [test suite](tests/README.md), and verifies the production build on every push. [Jest](jest.config.cjs) enforces 100% coverage for statements, branches, functions, and lines.

For deployment, run `npm ci --include=dev && npm run build && npm prune --omit=dev`, then start the server with `NODE_ENV=production npm start`. Use HTTPS for secure cookies and provide persistent storage for `public/uploads/`.
