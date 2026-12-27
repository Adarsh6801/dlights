# D Lights

Shop and rental website for mala bulbs, serial sets, MH lamps and electronics.

| Folder | What it is | Address |
| --- | --- | --- |
| `web` | Next.js shop | http://localhost:3000 |
| `admin` | React admin panel | http://localhost:3000/admin (while editing its code: http://localhost:5173/admin/) |
| `server` | Node API with MongoDB | http://localhost:4000 |

## Run it

MongoDB must be running. Then:

    npm install
    npm run setup     # first time only: secrets, admin login, sample products
    npm run dev

The admin username and first password are in `server/.env`. Change the password under Shop details.

After changing admin code, run `npm run build -w admin` to update http://localhost:3000/admin.

`npm test` checks pricing, stock, rental dates, accounts, blog, owner details, S3 storage, invoices and login. It uses a separate `dlights_test` database.

## Store files in Amazon S3

1. Create a private S3 bucket (leave Block Public Access on).
2. Create an IAM user allowed only `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on `arn:aws:s3:::YOUR-BUCKET/*`, and `s3:ListBucket` on the bucket.
3. Put the bucket name, region and keys in `server/.env` and restart. The API prints where files are stored when it starts.
4. If other projects use the same bucket, set `S3_PREFIX=dlights` so this shop keeps to its own folder, and limit the user to `YOUR-BUCKET/dlights/*`.

Until then files are kept in `server/uploads` (product photos) and `server/private` (customer documents). They are not moved to S3 automatically, so set S3 up before adding real photos and customers.

## Pictures

The pictures in `web/public/renders` are computer-made stock photos. They show for sample products and for any product or category without a photo of its own. Upload real photos in the admin panel to replace them. The `hero-` files are one scene lit by one lamp (or one third of the serial curtain) at a time; the home page mixes them, so every bulb can flicker and brighten on its own.

## Blog and owner details

Write posts under Blog in the admin panel. Drafts stay hidden until published. The owner's name, photo and story are under Shop, and appear on the home and About pages once the name is filled in.

## Our work

Under Our work in the admin panel, add a job for each house or function and choose its photos, several at a time. Jobs shown on the website appear on the home page (the latest six) and at `/work`. The first photo is the cover. Taking a photo off a job, or deleting the job, deletes the file.

## Logo

The logo files are in `brand/logo-v2`. Copies are used by the shop (`web/public`, `web/app/icon.png`), the admin panel (`admin/public`) and invoices (`server/src`).

## Orders and invoices

- **New order** in the admin panel starts with a new or an existing customer. A new one is saved to the customer list with the order.
- An order is either rent or buy. Rent needs a first day and an expected return day, and shows how many of each product are free on those days.
- **Change return day** on an order works the rent out again and holds the lights until the new day.
- Orders and Invoices are separate tabs. Both have tabs with counts, a search box, and filters that can be combined. The filters are kept in the address, so Back returns to the same view.
- **Create invoice** on an order opens it in Invoices. Choose **Close invoice** there once it is paid. Closing needs the payment method, date and reference ID (optional for cash) and marks the order paid. An invoice closed by mistake can be reopened.

## Dashboard

The admin panel opens on Home: work to do now, pending returns, pending orders, invoices not closed, rentals leaving and returning this week, money, rental and sale stock, and sales. The figures come from `server/src/dashboard.js`. Sales count every order placed except cancelled ones, after discounts, without deposits or courier charges.

## Admin on a phone

Once the site is online, open `/admin` on the phone and choose Add to Home Screen. On the same Wi-Fi as this computer, `http://COMPUTER-IP:3000/admin` works too.

## Rules built in

- Anyone can browse. Placing an order needs an account.
- Customer documents can only be opened by a signed-in admin.
- A customer's special price replaces the usual price. An order's own price replaces both.
- Prices can be edited until the order is marked paid or closed. An invoice shows the date it was revised.
- Invoices do not calculate GST.

- A product can have a one-day rent and set prices, such as ₹20 for 3 days. The cheapest mix for the days booked is charged. With only set prices (one-day rent 0), every started set is charged in full.
- Rental days include both the first day and the return day.
- A rental blocks stock from the first day to the return day, and longer if the lights are late.
- Stock is reserved when an order is placed, and given back when it is cancelled.
- Prices are always calculated by the server. Payment is offline.

## Search engines

Page titles, descriptions, share pictures, `/sitemap.xml` and `/robots.txt` are made from the products, categories, posts and shop details, so they stay current by themselves. Cart, account and order pages are kept out of search results.

- Fill in the town, address and phone under Shop details. The town is added to page titles, which is what people nearby search for.
- Copy `web/.env.example` to `web/.env.production` and set `SITE_URL` to the real address before going live.
- Then add the site to Google Search Console and submit `/sitemap.xml`, and make a Google Business Profile for the shop.

## Going live

- Run `npm run build` then `npm start` with `NODE_ENV=production`, behind HTTPS.
- The API serves the built admin panel at `/admin`. The shop on port 3000 also passes `/admin`, `/api` and `/uploads` on to it.
- Back up MongoDB, and the uploaded files if you are not using S3.
- Run one API process only; order booking relies on it.
