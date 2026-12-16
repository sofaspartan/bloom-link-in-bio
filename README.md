# Bloom

Build link-in-bio pages and short CVs with React, Netlify Functions and Netlify Blobs. A page has an autosaved draft and a separate published snapshot. `/p/<slug>` always shows the latest published version. Each `/q/<id>` resolves the current destination at scan time, so an existing print remains usable after a slug change or a switch to another page.

## Run locally

Use Node 22.12+ and npm. From the project folder:

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. The development server runs the same API with a private, gitignored `.data/` directory for local storage. Local files, accounts and QR links do not migrate to Netlify. `npm test` runs the API tests, including an integration test with Netlify's local Blobs server. `npm run build` compiles the production frontend.

## Deploy to Netlify

1. Push the project to a Git provider connected to Netlify, then import it as a new site with the repository root as the base. Alternatively, in a checkout use the [Netlify CLI](https://docs.netlify.com/cli/get-started/) to log in, create or link a site, and run `netlify deploy --build --prod`. Do not upload only `dist/`: the site needs the function in `netlify/functions`.
2. `netlify.toml` configures Node 22, `npm run build` and `dist`. Netlify injects Blobs access into Functions. No database URL, email provider or third-party keys are needed. Do **not** set `LOCAL_DEV` on Netlify.
3. **For a public launch**, set `BLOOM_REQUIRE_ACCOUNT=1` in the Netlify site's environment variables (Functions scope) before deploying. This stops creation of new guest workspaces, treats an existing guest session as signed out, and starts visitors at login, with a sign-up option. It does not block public pages or QR links. Without this setting, opening `/` creates an isolated, editable sample workspace for each new browser, including published examples and public uploads. Guest sessions expire after 30 days; guest data isn't automatically purged. Signing up creates a separate account and does not copy the guest sample pages. Signing into a different account doesn't merge workspaces.
4. Configure your final HTTPS domain **before** distributing links or printing QR codes. The links use the current origin. Keep the domain and site stable. For a smoke test, publish a page, open its QR link in a second browser, click a link, and refresh Analytics. Pause the code and verify that the same URL no longer opens the page.

## Using Bloom

- Search, sort or filter pages, switch between grid and list, and use the three-dot menu to rename, change a URL, duplicate, publish, unpublish or delete. Changing a slug frees the old URL. Deleting a page removes codes pointing at it.
- Open **Share page** from a live card, or **Share** in the editor. Use **Page address** for a readable `/p/<slug>` link, or **Permanent link** (`/l/<id>`) for a URL that stays with the page even when its address changes. Both show only the published version and stop serving it while unpublished. Use **Copy link** or your device’s share sheet if available. Permanent links count as regular visits, not QR scans.
- **Unpublished edits** means the saved title or page design differs from what visitors see. Choose **Update live page** from the editor’s share dialog to publish those changes. Address changes take effect immediately.
- Start with a link page, CV, blank canvas, or a **page group**. A group shares one design across many pages, such as a team of CVs. Each person keeps their own address, QR code, and analytics. The group sheet edits one person per row. Name stays visible. Role, location, email, phones, and photo start visible. Socials, link label, and link are added from Add column, and that column adds the same block in Edit design. The photo is that person's profile photo. Email and phones fill the Contact block, which can be a list or buttons. Both open an email or a call. A single page can add the same Contact block from the block list. Import a CSV or Excel file from the downloadable template to add many people at once. Edit design once to update every live page in the group, including blocks you add, change, or remove. Removing a group keeps the pages and drops only the shared design.
- Start with a link page, CV or blank canvas. Drag blocks onto the canvas, select to edit, or use the block and move buttons. On a phone use the bottom tabs. Preview does not publish. **Publish** or **Update** replaces the live snapshot, omitting hidden blocks. The first publish creates a QR code if needed.
- Page design includes eighteen themes, shown six at a time. **Alignment** sets the profile, social icons and other page text to the left, center or right. A profile can stay as it is or add a cover that sits behind the avatar. Crop and zoom both photos. The avatar can be a circle, a square with adjustable corners, or hidden. Galleries can be a classic grid (with a chosen image ratio) or masonry, and both have adjustable corners. Link and file buttons can search a large icon set, shown a page at a time, and can choose **None** to hide the trailing arrow. A divider can change thickness, style, color, opacity and length.
- A guest workspace can restore the original starter pages from **Account**. That replaces edits, extra pages, QR codes, and uploaded files in that workspace.
- Use **Media library** to upload files and reuse them across pages, or choose built-in gallery images. Supported uploads: JPEG, PNG, WebP, AVIF, GIF, PDF, plain text and MP3, up to 4 MiB each. Files are publicly readable by anyone who knows their unique URL, including before publication. Deleting a file affects every page using it.
- RSS and Atom widgets load up to five items from HTTPS feeds that support cross-origin browser reads. If a source blocks those reads, the widget falls back to a direct link. Video blocks embed YouTube in privacy-enhanced mode.
- Store the eight recovery codes offline. Recovery replaces the password and all codes and revokes previous sessions. There is no email verification or email-based reset. Email is an account identifier, not proof of ownership.

## Operations and limits

The `bloom` Blobs store keeps an account, a page directory, each page, and that account's QR catalog as separate documents, plus lookup indexes, binary files, visit summaries and rate-limit records. Updates use strong reads and conditional writes. Editing a page writes that page. There is no combined workspace size limit and no limit on how many pages an account can hold. A single JSON request is limited to 256 KiB. Uploads are limited to 100 files and 4 MiB each, with 50 QR codes per page. An older single-document workspace is split the next time it is opened, including by a public visit. Concurrent edits to the same page can require a refresh.

The dashboard keeps cumulative counts. Detailed reports use the most recent 500 visits per page. Bounce rate is the share of visits without a link click. Time is visible time, sampled periodically and on link clicks and tab hiding. Heatmaps use normalized clicks and sampled pointer positions on the latest layout, so old positions may shift after redesigns. Scans count on the destination page. Public visits use random per-load IDs and respect Do Not Track and Global Privacy Control. No page analytics run inside the editor. Before launch, review consent and disclosure requirements for your audience, and configure suitable site-level abuse controls and storage monitoring. This design targets modest traffic; a busy page can have write contention on its analytics blob.

Fonts are self-hosted through Fontsource. Starter photography is from [Unsplash](https://unsplash.com/license); sample profiles and counters are illustrative. Icons use Lucide and React Icons.
