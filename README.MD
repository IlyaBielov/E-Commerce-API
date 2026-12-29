# E-Commerce API

[![API tests](https://github.com/IlyaBielov/E-Commerce-API/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/IlyaBielov/E-Commerce-API/actions/workflows/tests.yml)

A TypeScript REST API for an online store. Customers can browse products, write reviews, and place orders. Administrators manage the catalog, upload product images, and view all orders.

The API calculates order totals in cents using prices from MongoDB. **Payments are simulated** through a [local Stripe substitute](src/shared/utils/fakeStripeAPI.ts).

## API overview

All routes use the `/api/v1` prefix.

| Resource | Behavior |
| --- | --- |
| [Auth](src/modules/auth/auth.routes.ts) | Email verification, signed `HttpOnly` cookies, session renewal, logout, and single-use password reset links. |
| [Users](src/modules/users/user.routes.ts) | Profile and password updates. A new email address takes effect only after verification. |
| [Products](src/modules/products/product.routes.ts) | Public catalog with admin-only product management and image uploads. |
| [Reviews](src/modules/reviews/review.routes.ts) | One review per customer per product. MongoDB aggregation updates the average rating and review count after each change. |
| [Orders](src/modules/orders/order.routes.ts) | Customers can access their own orders. Administrators can access all orders. |

## Architecture

The API is a **modular monolith**. One Node.js application serves five feature modules under [src/modules](src/modules/). Each module groups its routes, validation, business rules and data access. Modules collaborate through function calls. For example, checkout calls the products module to reserve stock.

Within each feature, **layered architecture** separates HTTP handling, business decisions and persistence. The service layer uses **ports and adapters**. A port is a TypeScript interface that describes what a service needs. An adapter implements that interface for a specific storage system.

### From HTTP to storage and back

```text
                        Client
                          │  HTTP request
                          ▼
                  Express application
               JSON and signed cookies
                          │
                          ▼
                  Router + middleware ──── rejected request ───┐
           Authentication and authorization                    │
               Zod validation → DTO                            │
                          │                                    ▼
                          ▼                              Error handler
                      Controller                         HTTP 4xx / 5xx
                          │  Validated input + user ID
                          ▼
                        Service
              Business rules and use cases
              Domain entities with string IDs
                          │
                          │  Unit of Work for atomic writes
                          ▼
                 Repository interface
                          │
            ┌─────────────┴─────────────┐
            ▼                           ▼
     Application and              Service tests
     integration tests                  │
            │                           │
            ▼                           ▼
    Mongoose repository         In-memory repository
    Data mapper + model         Plain entity copies
            │                           │
            ▼                           ▼
         MongoDB                  JavaScript Map

    Success path
    Repository → Entity → Service → Controller → Presenter → JSON
```

The application and tests each select **one** implementation when they create a service. For example, the product service calls `findById` in both environments. The [MongoDB adapter](src/modules/products/product.repository.ts) converts a document to a plain entity. The [test adapter](tests/support/memory.ts) returns a copy from a Map. Both return `null` when the product is missing.

[server.ts](src/server.ts) connects to MongoDB and starts the HTTP server. [app.ts](src/app.ts) assembles the Express application. [services.ts](src/services.ts) is the **composition root** where the application chooses repositories, password hashing, email delivery and the simulated payment function.

### Follow a checkout request

```mermaid
sequenceDiagram
    participant Client
    participant API as Express API
    participant Orders as Order service
    participant Products as Product service
    participant DB as MongoDB
    Client->>API: POST /api/v1/orders
    API->>API: Authenticate buyer and validate cart
    API->>Orders: createOrder(items, userId)
    Orders->>Orders: Combine duplicate items
    Note over Orders,DB: Unit of Work starts one transaction
    Orders->>Products: reserveProducts(quantities, tx.products)
    Products->>DB: Read catalog prices and conditionally reduce stock
    alt Insufficient stock
        DB-->>Products: Fewer products matched than requested
        Products-->>Orders: ConflictError
        Orders->>DB: Roll back all stock changes
        Orders-->>API: Forward error
        API-->>Client: 409 Conflict
    else All items reserved
        DB-->>Products: All quantities available
        Products-->>Orders: Catalog items and quantities
        Orders->>Orders: Calculate total and simulate payment setup
        Orders->>DB: Save pending order with tx.orders
        DB-->>Orders: Order saved
        Orders->>DB: Commit stock and order together
        Orders-->>API: Order entity
        API-->>Client: 201 Created with order and clientSecret
    end
```

The diagram follows a valid cart through two stock outcomes. Database calls go through repositories. The [Unit of Work](src/shared/unitOfWork.ts) controls commit and rollback. If the order write fails after stock was reserved, the reservation rolls back too. Creating the order leaves it `pending`. A separate [payment request](#checkout) changes its status to `paid`.

Trace the code from the [route](src/modules/orders/order.routes.ts) and [controller](src/modules/orders/order.controller.ts) to the [order service](src/modules/orders/order.service.ts), [stock reservation](src/modules/products/product.service.ts) and [MongoDB transaction](src/db/transaction.ts). The [HTTP presenters](src/shared/presentation.ts) preserve API v1 fields such as `_id`.

### Design patterns in the code

| Pattern | How the project uses it |
| --- | --- |
| Service Layer | The [review service](src/modules/reviews/review.service.ts) checks ownership and coordinates each review change with a product rating update. |
| Repository | [ProductRepository](src/modules/products/product.repository.interface.ts) defines operations such as `findByIds` and `decrementStock`. The [Mongoose implementation](src/modules/products/product.repository.ts) handles queries and bulk writes. |
| Data Mapper | [toProduct](src/modules/products/product.mapper.ts) converts a Mongoose document into a plain [ProductEntity](src/modules/products/product.entity.ts). [User mappers](src/modules/users/user.mapper.ts) keep password hashes and verification tokens out of public profiles. |
| Unit of Work | [execute](src/shared/unitOfWork.ts) gives a service repositories that share one transaction. The [user service](src/modules/users/user.service.ts) uses them to change a password and revoke sessions together. |
| Factory functions and Dependency Injection | [createOrderService](src/modules/orders/order.service.ts) receives its repository, transaction implementation and checkout settings as arguments. [Service tests](tests/modules/orders/order.service.test.ts) supply alternatives directly. |
| Chain of Responsibility | [Product routes](src/modules/products/product.routes.ts) run authentication, authorization and validation in sequence. A failed check stops the request before the controller runs. |
| Data Transfer Object (DTO) | [Zod schemas](src/modules/products/product.dto.ts) define the input for each operation. TypeScript derives the corresponding types with `z.infer`. |

### Programming paradigms and design principles

- **Functional composition.** Service factories return functions that capture their dependencies in closures. Higher-order functions such as [authorizePermissions](src/shared/middleware/authorize.middleware.ts) turn a role list into reusable Express middleware.
- **Asynchronous and event-driven programming.** Services use `async/await` for database and email operations. The [server](src/server.ts) waits for the `listening` event and handles `SIGINT` and `SIGTERM` to drain active requests.
- **Single responsibility and dependency inversion (SOLID).** A tax rule belongs in the order service. A MongoDB query belongs in a repository. The service depends on the repository contract, so the same checkout logic runs against [in-memory repositories](tests/support/memory.ts) and MongoDB.
- **Idempotency and concurrency control.** The [order repository](src/modules/orders/order.repository.ts) updates only pending orders. Retrying the same payment on a paid order returns the existing result. A [unique index](src/modules/orders/order.model.ts) prevents two orders from sharing one payment ID.

### Project layout

```text
src/
├── server.ts              # Database connection and HTTP server lifecycle
├── app.ts                 # Express configuration and route registration
├── services.ts            # Production dependency injection
├── config/                # Environment validation
├── db/                    # MongoDB connection, transactions and error mapping
├── modules/               # auth, users, products, reviews, orders
├── scripts/               # Administrator promotion CLI
└── shared/                # Sessions, middleware, validation, storage and utilities
tests/
├── modules/               # Feature and service tests
├── support/memory.ts      # In-memory repositories and Unit of Work
├── integration/           # HTTP tests with a temporary MongoDB replica set
├── config/                # Environment validation tests
└── shared/                # Middleware and utility tests
```

### Where to make a change

| Change | Start here |
| --- | --- |
| Add an endpoint | `*.routes.ts` for the path and access rules, `*.dto.ts` for input and `*.controller.ts` for the response. |
| Change a business rule | `*.service.ts` and the [service tests](tests/modules/). Call services for writes so password hashing, rating updates and review cleanup run consistently. |
| Add a storage operation | Extend `*.repository.interface.ts`, then implement it in `*.repository.ts` and [tests/support/memory.ts](tests/support/memory.ts). |
| Change stored data | Check the Mongoose schema in `*.model.ts`, the domain type in `*.entity.ts` and the conversion in `*.mapper.ts`. Auth shares [user entities](src/modules/users/user.entity.ts) and [sessions](src/shared/sessions/). |
| Verify database behavior | Use [integration tests](tests/integration/api.test.ts) for indexes, rollback and concurrent writes. The in-memory implementation models sequential transactions. |

### Module boundaries

- The [reviews module](src/modules/reviews/review.routes.ts) owns `GET /api/v1/products/:id/reviews`. The [review service](src/modules/reviews/review.service.ts) calls `requireProduct` before creating a review. The [product service](src/modules/products/product.service.ts) removes a product and its reviews in one transaction.
- The [product controller](src/modules/products/product.controller.ts) sends uploads to [local storage](src/shared/storage/localStorage.service.ts). The upload route limits files to 1 MiB. Sharp checks the declared format, decodes JPEG, PNG or WebP images up to 25 megapixels and re-encodes them under generated filenames.
- [Shared code](src/shared/) provides role definitions, session types, permission checks, email delivery and common middleware. Feature-specific helpers such as [loadOrder](src/modules/orders/order.middleware.ts) stay in their module.

### Request validation

Each module defines Zod schemas in its DTO file and derives TypeScript types with `z.infer`. The [validation middleware](src/shared/middleware/validateBody.middleware.ts) calls `safeParse` and passes the parsed body to the controller. Invalid requests return HTTP 400 with a `msg` string describing the first issue and its field path when available.

- [Shared fields](src/shared/validation/fields.ts) define common rules for names, passwords, product IDs, and amounts in cents. Email validation uses `isEmailValid` from `@sideway/address` 5 without a top-level domain allowlist, so test domains remain valid.
- [Products](src/modules/products/product.dto.ts) accept zero prices and reject numeric strings. Product and review updates require at least one editable field.
- Request bodies reject unknown fields. [Cart items](src/modules/orders/order.dto.ts) accept extra fields but pass only the product ID and quantity to the order service.

### Displaying API data

Product descriptions, reviews, and user names are plain text. Express escapes `<`, `>`, and `&` in JSON responses. After parsing JSON, clients receive the original strings. Render them with `textContent` as in the [demo client](public/browser-app.js). Avoid passing these strings to `innerHTML`.

## Technology

- **Backend** — Node.js 26, TypeScript, Express 5.3, Zod 4
- **Data** — MongoDB, Mongoose 9
- **Authentication** — JSON Web Tokens, bcryptjs, Nodemailer
- **Testing and CI** — Jest, SWC, Supertest, MongoDB Memory Server, GitHub Actions

## Run locally

Use Node.js 26 and MongoDB Atlas or a local replica set. Checkout, review writes, product deletion, password changes and admin promotion require transactions. The example URI assumes an initialized replica set named `rs0`. Copy [.env.example](.env.example) to `.env` if you do not already have one. Set a unique `JWT_SECRET`, [Ethereal](https://ethereal.email/) credentials, and the HTTP or HTTPS `FRONTEND_ORIGIN` for verification and password reset links. Use an origin such as `http://localhost:3000` without a path, credentials, query or fragment. The browser client must use `credentials: "include"` for cookie requests from that origin.

[Configuration](src/config/env.ts) is validated once at startup. Invalid settings stop the process with a nonzero exit code. The error lists field names only. The default port is 5000. Set `JWT_LIFETIME` to a positive whole number followed by `s`, `m`, `h`, or `d`. It controls both the access token and its cookie and defaults to `15m`. Refresh tokens and cookies last 30 days. Omit `TAX_PERCENT` and `SHIPPING_FEE_CENTS` to use their defaults or set them to whole nonnegative numbers. Blank settings are rejected.

```bash
npm ci
npm run dev
```

Try the public catalog with `curl http://localhost:5000/api/v1/products`. Every public registration creates a `user`. Open the verification link in the Ethereal inbox before signing in. New passwords require at least six characters and must fit within [bcrypt’s 72-byte UTF-8 limit](https://github.com/dcodeIO/bcrypt.js#security-considerations).

Saving the current profile email cancels a pending address change. Changing or resetting the password also cancels it. Confirming a new email invalidates reset links sent to the previous address.

### Administrator access and sessions

Check that `MONGO_URL` points to the intended database. To grant admin access to a verified account, run the following command with its email address.

```sh
npm run admin:promote -- email@example.com
```

After a production build, use `node dist/scripts/promoteAdmin.js email@example.com`. Existing roles stay unchanged until you explicitly promote an account. The API shares one session across sign-ins for each account. Logout, promotion, password changes and password resets revoke that session on all devices. Sign in again to get new cookies.

### Checkout

Send product IDs and quantities to `POST /api/v1/orders`. Replace the sample ID with one from your catalog.

```json
{ "items": [{ "product": "507f1f77bcf86cd799439011", "amount": 2 }] }
```

The server merges duplicate items, loads catalog prices in one query and ignores client prices, tax and shipping fees. It rounds tax once to the nearest cent on the merchandise subtotal. With `TAX_PERCENT=8` and `SHIPPING_FEE_CENTS=100`, a subtotal of 2,500 cents costs 2,800 cents including delivery. Delivery is free when every product has `freeShipping` enabled.

Creating a pending order reduces stock in the same transaction. Insufficient stock returns HTTP 409 and rolls back the entire cart. Pending orders do not expire or release stock automatically. The course payment endpoint simulates a successful payment without verifying a charge with Stripe.

Only a `pending` order can become `paid` through `PATCH /api/v1/orders/:id`. Repeating the same payment ID on that paid order returns the existing result. A different ID, reuse on another order, or a transition from a canceled, failed or delivered order returns HTTP 409.

**Existing databases.** Startup waits for model indexes. The partial unique index on `orders.paymentIntentId` covers string values. Duplicate values in historical orders will prevent startup. Check the target database before upgrading with this read-only aggregation in mongosh. A result of zero rows means no duplicate payment IDs were found.

```js
db.orders.aggregate([
  { $match: { paymentIntentId: { $type: "string" } } },
  { $group: { _id: "$paymentIntentId", count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } },
  { $count: "duplicatePaymentIds" }
])
```

## Tests and build

| Command | Purpose |
| --- | --- |
| `npm run lint` | Lint the API and tests with ESLint |
| `npm run format:check` | Check formatting with Prettier |
| `npm run format` | Format the API, tests, and tool configuration |
| `npm run typecheck` | Check TypeScript across the API and tests |
| `npm test` | Run unit and integration tests with an isolated database and in-memory email delivery |
| `npm test -- --coverage` | Check coverage and generate `coverage/index.html` |
| `npm run build` | Compile the API into `dist/` |
| `npm start` | Run the compiled server from `dist/server.js` |

[GitHub Actions](.github/workflows/tests.yml) checks linting, formatting and types, runs the [test suite](tests/README.md), and verifies the production build on every push. [Jest](jest.config.cjs) enforces 100% coverage for statements, branches, functions, and lines.

For deployment, run `npm ci --include=dev && npm run build && npm prune --omit=dev`, then start the server with `NODE_ENV=production npm start`. Use HTTPS for secure cookies and provide persistent storage for `public/uploads/`.

On `SIGTERM` or `SIGINT`, the server stops accepting connections and waits up to 10 seconds for HTTP requests to finish before closing remaining connections and disconnecting MongoDB.
