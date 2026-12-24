# E-Commerce API

[![API tests](https://github.com/IlyaBielov/E-Commerce-API/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/IlyaBielov/E-Commerce-API/actions/workflows/tests.yml)

An e-commerce REST API built with Node.js, Express, and MongoDB as part of the Node.js and Express course. I built the backend for a product catalog, reviews, and orders, then extended it with email verification, cookie-based sessions, and password recovery.

**Stack** · Node.js 26 · Express 4 · MongoDB · Mongoose 9 · JSON Web Tokens · bcrypt · Nodemailer

## What the API does

| Area | Implementation |
| --- | --- |
| Accounts and sessions | Email verification, signed `HttpOnly` access and refresh cookies, MongoDB-backed refresh sessions, and logout that revokes the active refresh session. |
| Password recovery | A timed, single-use reset link. The API stores a SHA-256 hash of the reset token and hashes the new password with bcrypt. |
| Product catalog | Public product browsing and admin-only product creation, updates, deletion, and image uploads. |
| Reviews | One review per user per product. MongoDB aggregation recalculates the product’s average rating and review count. |
| Orders | The server reads product prices from MongoDB and calculates order totals in cents. Payments use a simulated Stripe flow. |

### Where to look

- [Authentication controller](controllers/authController.ts) covers registration, email verification, login, logout, and password reset.
- [Authentication middleware](middleware/authentication.ts) connects verified sessions to protected routes and enforces role permissions.
- [Review model](models/Review.ts) defines review constraints and recalculates product ratings.
- [Order controller](controllers/orderController.ts) handles totals, order ownership, and the simulated payment step.

I verified the authentication flow with an isolated MongoDB instance and tested password reset and sign-in in Chrome using the course’s React client. The client runs separately from this API.

## Automated tests

[GitHub Actions](.github/workflows/tests.yml) runs TypeScript checks and the full Jest suite on every push. [Jest](jest.config.cjs) requires **100% coverage** for statements, branches, functions, and lines across the configured API source files. The coverage run fails if any metric drops below that threshold.

Use Node.js 26 from `.nvmrc` and run `npm ci` once after cloning. Tests supply their own configuration. You can run them without a local `.env`, a running API, or credentials for Atlas and SMTP.

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript types in the API and tests |
| `npm run test:unit` | Isolated tests without a MongoDB server |
| `npm run test:integration` | All five API routers via Supertest and a temporary MongoDB instance |
| `npm test` | All tests |
| `npm test -- --coverage` | All tests, coverage thresholds, and a local HTML report at `coverage/index.html` |
| `npm run test:watch` | Rerun tests while editing |

The [integration suite](tests/integration/api.test.ts) checks session renewal, concurrent password resets, review aggregation, and server-side order totals. It keeps email in memory and uses simulated payments. MongoDB runs on a temporary local port. The first run may download a MongoDB binary if no local binary is available. See the [testing guide](tests/README.md) for setup options and examples of test doubles.

## Локальний запуск API

Створи `.env` у корені репозиторію. Для локальної перевірки використовуй окрему тестову базу MongoDB і SMTP-дані свого акаунта [Ethereal](https://ethereal.email/).

```dotenv
PORT=5000
MONGO_URL=mongodb://127.0.0.1:27017/ecommerce-auth-dev
JWT_SECRET=replace-with-a-local-secret
FRONTEND_ORIGIN=http://localhost:3000
SMTP_USER=your-ethereal-username
SMTP_PASS=your-ethereal-password
```

```bash
nvm install
nvm use
npm ci
npm run dev
```

API працює на [localhost:5000](http://localhost:5000/). На головній є проста демоформа входу та кнопка перевірки сесії.

## Продакшен-збірка

З кореня проєкту на Node.js 26 виконай команди в окремому каталозі деплою.

```bash
npm ci --include=dev
npm run build
npm prune --omit=dev
NODE_ENV=production npm start
```

`npm run build` очищає `dist/` і компілює `app.ts` та його залежності за [tsconfig.build.json](tsconfig.build.json). Помилка TypeScript зупиняє збірку. Після зміни коду повтори збірку перед `npm start`. Для розробки залишай devDependencies і запускай `npm run dev`.

Для запуску потрібні `dist/`, `public/`, `package.json`, `package-lock.json` і продакшен-залежності. Якщо переносиш збірку на інший сервер, встанови там залежності через `npm ci --omit=dev`. Задай змінні середовища з розділу вище через налаштування сервісу. Для захищених cookies потрібен HTTPS.

Статика та завантажені зображення залишаються в `public/` поза збіркою. Процесу потрібен запис у `public/uploads/`. Для збереження нових файлів між деплоями використовуй постійний диск або зовнішнє сховище.

## React-клієнт секції 15

Якщо бекенд відкритий у `10-e-commerce-api/starter` усередині повного репозиторію курсу, React-клієнт є в сусідній секції. В іншому терміналі, з папки бекенду:

```bash
cd ../../11-auth-workflow/starter/front-end
npm ci --no-audit --no-fund
BROWSER=none HOST=localhost PORT=3000 node -e '
const configPath = require.resolve("react-scripts/config/webpackDevServer.config");
const createConfig = require(configPath);
require.cache[configPath].exports = (proxy, allowedHost) =>
  createConfig(proxy, allowedHost || "localhost");
require("react-scripts/scripts/start");
'
```

`npm ci` потрібна для першого запуску або після зміни залежностей. Команда запуску явно задає дозволений хост для старого `react-scripts`, який із проксі та `HOST=localhost` інакше повертає помилку `allowedHosts[0]`.

Клієнт пересилає запити `/api/v1` на `http://localhost:5000`. Після [входу](http://localhost:3000/login) відкривається [дашборд](http://localhost:3000/dashboard) з іменем, ID та роллю.

## Auth Workflow

| Метод і маршрут | Що робить |
| --- | --- |
| `POST /api/v1/auth/register` | Створює акаунт і надсилає лист підтвердження. Для непідтвердженого акаунта можна повторити запит із тим самим паролем, щоб надіслати лист знову. |
| `POST /api/v1/auth/verify-email` | Приймає `email` і `verificationToken`, підтверджує адресу та споживає токен. |
| `POST /api/v1/auth/login` | Після перевірки пароля й підтвердження пошти видає підписані `httpOnly` cookie `accessToken` на 1 день і `refreshToken` на 30 днів. |
| `GET /api/v1/users/showMe` | Повертає поточного користувача. Якщо access-токен сплив, middleware перевіряє refresh-сесію в MongoDB і видає нову access-cookie. |
| `DELETE /api/v1/auth/logout` | Відкликає поточну refresh-сесію й очищає cookie. Демосторінка секції 14 викликає той самий обробник через `GET /api/v1/auth/logout`. |
| `POST /api/v1/auth/forgot-password` | Приймає `email` і надсилає підтвердженому акаунту посилання на скидання. У MongoDB зберігається хеш токена зі строком дії 10 хвилин. |
| `POST /api/v1/auth/reset-password` | Приймає `email`, `token` і `password`, змінює пароль і споживає токен. |

Усі внутрішні модулі API перенесено на TypeScript: моделі, контролери, маршрути, middleware, помилки, підключення MongoDB та утиліти. `routes/authRoutes.ts` підключає Joi-валідацію для всіх п’яти POST-маршрутів Auth. JWT і поштові утиліти мають іменовані експорти та типи бібліотек.

Перевірка типів: `npm run typecheck` під Node.js 26. Подальші навчальні кроки описано у [плані TypeScript](TYPESCRIPT-PLAN.md).

Для ручної перевірки зареєструй новий акаунт, відкрий лист у **Ethereal → Open Mailbox**, підтвердь адресу й увійди. Потім вийди, відкрий [Forgot Password](http://localhost:3000/forgot-password), перейди за посиланням із нового листа й увійди з новим паролем. Перше використання посилання змінює стан акаунта, повторне повертає помилку.

## Конспект секції 14. E-Commerce API

#### Setup Basic Express Server

- [x] import express and assign to variable
- [x] setup start port variable (5000) and start function

#### Connect To DB

- [x] get connection string
- [x] setup .env with MONGO_URL variable and assign the value
- [x] import 'dotenv' and setup package
- [x] import connect() and invoke in the starter
- [x] restart the server
- [x] mongoose V6 info

#### Basic Routes and Middleware

- [x] setup / GET Route
- [x] setup express.json() middleware
- [x] setup 404 and errorHandler middleware
- [x] import 'express-async-errors' package

#### 404 vs ErrorHandler Middleware

#### Morgan Pacakge

- [Morgan Package](https://www.npmjs.com/package/morgan)

#### User Model

- [x] create models folder and User.ts file
- [x] create schema with name,email, password (all type:String)
- [x] export mongoose model

#### Validator Package

- [Validator](https://www.npmjs.com/package/validator)

#### Auth Routes Structure

- [x] create controllers folder
- [x] add `controllers/authController.ts`
- [x] export (register,login,logout) functions
- [x] res.send('some string value')
- [x] create routes folder
- [x] set up `routes/authRoutes.ts`
- [x] import all controllers
- [x] validate register, login, verify-email, forgot-password, and reset-password with Joi
- [x] support `GET /logout` and `DELETE /logout`
- [x] import authRoutes as authRouter in the app.ts
- [x] setup app.use('/api/v1/auth', authRouter)

#### Test Routes in Postman

#### Register Controller

- [x] create user
- [x] send response with entire user (only while testing)
- [x] check if email already in use (schema and controller)
- [x] ignore 'role'
- [x] alternative 'admin' setup

#### Handle Password

- [x] UserSchema.pre('save') - hook
- this points to User
- bcrypt.genSalt - number of rounds
- bcrypt.hash

#### JWT

- [x] require 'jsonwebtoken' package
- [x] create jwt - jwt.sign(payload,secret,options)
- [x] verify jwt - jwt.verify(token,secret)
- [x] configure `JWT_SECRET` in `.env`
- [x] restart the server !!!!
- [x] export JWT helpers from `utils/jwt.ts`
- [x] refactor cookie code
- [x] setup func attachCookiesToResponse
- [x] accept payload(res, tokenUser)
- [x] create token, setup cookie
- [x] optionally send back the response

#### Login Route

- [x] check if email and password exist, if one missing return 400
- [x] find user, if no user return 401
- [x] check password, if does not match return 401
- [x] require a verified email and attach the session cookies after login

#### Logout Route

- [x] revoke the refresh session and clear the session cookies for both `GET /logout` and `DELETE /logout`

#### User Routes Structure

- [x] add `controllers/userController.ts`
- [x] export (getAllUsers,getSingleUser,showCurrentUser,updateUser,updateUserPassword) functions
- [x] res.send('some string value')
- [x] set up `routes/userRoutes.ts`
- [x] import all controllers
- [x] setup just one route - router.route('/').get(getAllUsers);
- [x] import userRoutes as userRouter in the app.ts
- [x] setup app.use('/api/v1/users', userRouter)

#### GetAllUsers and GetSingleUser

- [x] Get all users where role is 'user' and remove password
- [x] Get Single User where id matches id param and remove password
- [x] If no user 404

#### Authenticate User Setup

#### Auth User Complete

#### Authorize Permissions Setup

- [x] hardcode

#### Authorize Permissions Complete

- [x] introduce params

#### ShowCurrentUser

- [x] get the authenticated user from `res.locals.user`
- [x] send response with user

#### UpdateUserPassword

- [x] almost identical to login user
- [x] add authenticateUser middleware in the route
- [x] validate `oldPassword` and `newPassword` with Joi
- [x] if one missing 400
- [x] look for user with `res.locals.user.userId`
- [x] check if oldPassword matches with user.comparePassword
- [x] if no match 401
- [x] if everything good set user.password equal to newPassword
- [x] await user.save()

#### createTokenUser in Utils

- [x] create a file in utils (createTokenUser)
- [x] setup a function that accepts user object and returns userToken object
- [x] export `createTokenUser` by name
- [x] setup all the correct imports/exports and refactor existing code

#### Update User Profile

- [x] add authenticateUser middleware in the route
- [x] validate `name` and `email` with Joi
- [x] save profile changes with `user.save()`
- [x] keep the current email active until the user confirms the new address
- [x] refresh the access cookie and return the updated token user

#### Setup and Apply checkPermissions()

#### Product Model

- [x] create Product.ts in models folder
- [x] create Schema
- [x] name : {type:String}
- [x] price: {type:Number}
- [x] description: {type:String}
- [x] image: {type:String}
- [x] category: {type:String}
- [x] company: {type:String}
- [x] colors: {type:[]}
- [x] featured: {type:Boolean}
- [x] freeShipping: {type:Boolean}
- [x] inventory:{type:Number}
- [x] averageRating:{type:Number}
- [x] user
- [x] set timestamps
- [x] export Product model

#### Product Structure

- [x] add productController file in controllers
- [x] export (createProduct, getAllProducts,
  getSingleProduct, updateProduct, deleteProduct, uploadImage) functions
- [x] res.send('function name')
- [x] setup productRoutes file in routes
- [x] import all controllers
- [x] only getAllProducts and getSingleProduct accessible to public
- [x] rest only by admin (setup middlewares)
- [x] typical setup
- [x] router.route('/uploadImage').post(uploadImage)
- [x] import productRoutes as productRouter in the app.ts
- [x] setup app.use('/api/v1/products', productRouter)

#### Product Routes in Postman

#### Create Product

- [x] attach `res.locals.user.userId` to the new product
- [x] validate the product body with Joi before calling `Product.create`
- [x] send back the product

#### Remaining Controllers (apart from uploadImage)

- [x] getAllProducts
- [x] getSingleProduct
- [x] validate the partial product update with Joi
- [x] deleteProduct
- [x] typical CRUD, utilize (task or job) project
- [x] remember we check already for role 'admin'

#### Upload Image

- [x] if some question, re-watch 07-file-upload
- [x] images folder with two images

#### Review Model

- [x] create Review.ts in models folder
- [x] create Schema
- [x] rating : {type:Number}
- [x] title: {type:String}
- [x] comment: {type:String}
- [x] user
- [x] product
- [x] set timestamps
- [x] export Review model

#### Review Structure

- [x] add `controllers/reviewController.ts`
- [x] export (createReview, getAllReviews, getSingleReview, updateReview, deleteReview) functions
- [x] res.send('function name')
- [x] set up `routes/reviewRoutes.ts`
- [x] import all controllers
- [x] only getAllReviews and getSingleReview accessible to public
- [x] rest only to users (setup middleware)
- [x] typical REST setup
- [x] import reviewRoutes as reviewRouter in the app.ts
- [x] setup app.use('/api/v1/reviews', reviewRouter)

#### Create Review

- [x] check for product in the req.body
- [x] validate the request body with Joi
- [x] attach `res.locals.user.userId` to the new review
- [x] create review
- [x] verify that a second review by the same user for the same product returns `400`

#### Get All Reviews and Get Single Review

- [x] both public routes, typical setup

#### Delete Review

- [x] get id from req.params
- [x] check if review exists
- [x] if no review, 404
- [x] check permissions with `res.locals.user` and `review.user`
- [x] use await review.deleteOne() (Mongoose 9)
- [x] send back 200

#### Update Review

- [x] get id from req.params
- [x] validate that the request body contains at least one of `rating`, `title`, or `comment`
- [x] check if review exists
- [x] if no review, 404
- [x] check permissions
- [x] update only the review fields supplied in the request
- [x] use await review.save()
- [x] send back 200

#### Populate

#### Virtuals

#### Get Single Product Reviews

#### Remove All Reviews

#### Aggregation Pipeline - Atlas and Code

#### Order Schema

- [x] create Order.js in models folder
- [x] create Schema
- [x] tax : {type:Number}
- [x] shippingFee: {type:Number}
- [x] subtotal: {type:Number}
- [x] total: {type:Number}
- [x] orderItems:[]
- [x] status:{type:String}
- [x] user
- [x] clientSecret:{type:String}
- [x] paymentId:{type:String}
- [x] set timestamps
- [x] export Order model

#### Order Structure

- [x] add orderController file in controllers
- [x] export (getAllOrders, getSingleOrder, getCurrentUserOrders,
  createOrder, updateOrder) functions
- [x] res.send('function name')
- [x] setup orderRoutes file in routes
- [x] import all controllers
- [x] authenticate user in all routes
- [x] getAllOrders admin only
- [x] typical REST setup
- [x] router.route('/showAllMyOrders').get(getCurrentUserOrders)
- [x] import orderRoutes as orderRouter in the app.ts
- [x] setup app.use('/api/v1/orders', orderRouter)

#### Order in Postman

#### Create Order

- [x] most complex

#### Get All Orders and Get Single Order

- [x] getAllOrders - admin only
- [x] getSingleOrder - chechPermissions

#### Get Current User Orders

- [x] find orders where user is equal to `res.locals.user.userId`

#### Update Order

- [x] get order id
- [x] get paymentIntentId (req.body)
- [x] get order
- [x] if does not exist - 404
- [x] check permissions
- [x] set paymentIntentId and status as 'paid'
- [x] order.save()

#### Create Docs

- [x] Export a Postman collection for E-Commerce API
- [ ] Generate an HTML API reference from the collection with [Docgen](https://github.com/thedevsaddam/docgen)

#### Security Packages

- [x] express-rate-limit (60 requests per 15 minutes)
- [x] helmet
- [x] xss-clean
- [x] express-mongo-sanitize
- [x] cors
- [x] trust proxy for deployment behind Render's proxy
- [x] file upload size limit (1 MiB)

#### Deploy on Render

[Адреса сервісу Render](https://node-course-e-commerce.onrender.com/)

- [x] `npm start` runs `node dist/app.js`, and `npm run dev` runs `tsx watch app.ts`.
- [ ] Set the Render build command to `npm ci --include=dev && npm run build && npm prune --omit=dev` and the start command to `npm start`. Set `NODE_ENV=production`.
- [x] Node.js 26 is declared in `package.json` and `.nvmrc`
- [x] `Procfile` starts the web process
- [x] `app.set('trust proxy', 1)` is enabled for Render
- [x] Deploy from the existing repository's `main` branch
- [ ] Verify `MONGO_URL`, `JWT_SECRET`, `FRONTEND_ORIGIN`, `SMTP_USER`, and `SMTP_PASS` for the deployed Auth Workflow
- [ ] Verify the latest deployment and API responses on Render
