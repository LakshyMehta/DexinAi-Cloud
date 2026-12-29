# DexinAi Cloud

This is an independent cloud app. Your local DexinAi library and models are never imported. The app uses Supabase for email sign-in, Postgres and private file storage. Cloudflare Workers serves the site and handles Workers AI calls.

## 1. Prepare the free accounts

Use a fresh [Supabase Free project](https://supabase.com/dashboard) and a [Cloudflare Workers Free account](https://dash.cloudflare.com/). Check the plan in both dashboards. Skip paid upgrades and do not enable paid Workers, billing add-ons, R2 or paid model providers. A GitHub repository and custom domain are optional.

Install Node.js 22.17+ or Node 24 LTS and npm. In Terminal run

    cd "$HOME/Desktop/Startups/DexinAi Cloud"
    npm ci

## 2. Set up Supabase

Open SQL Editor in the new project. Copy the **entire** schema.sql file, paste into a new query, then Run once. On a Mac you can copy it from the project directory using

    pbcopy < schema.sql

Check Table Editor for public.library, Storage for a private dexin-private bucket, and Database Functions for search_library. Keep row-level security enabled. Do not add public bucket policies. In Authentication enable email/password and confirm email. The app requires a verified email for AI requests. For a small invite-only trial you can disable new signups and create confirmed test accounts yourself in Authentication → Users. Avoid anonymous sign-ins. The built-in mail sender has strict limits, so use dashboard-created confirmed users if confirmation messages fail.

Open the project's Connect panel for the project URL and Settings → API Keys for the publishable key. Use only the sb_publishable_ key. Never put a database password, service_role or sb_secret_ key in this project. The publishable key is visible to browsers by design. The SQL policies enforce privacy.

## 3. Configure and deploy from Terminal

    npm run setup
    npx wrangler login
    npx wrangler whoami
    npm run check
    npm run deploy

Setup asks for the URL and publishable key and verifies them against Supabase. Authorize Wrangler in the browser, choose your Free account and register a free workers.dev subdomain if prompted. The check command runs a dry build. The deploy command publishes the site. Copy the printed https://dexinai-cloud.YOUR-SUBDOMAIN.workers.dev address. No Mac server needs to stay running.

## 4. Finish sign-in

In Supabase → Authentication → URL Configuration set Site URL to the exact deployed HTTPS origin. Save it before creating users. For local development only, add your exact local Wrangler URL to the redirect allowlist. Do not use wildcard origins.

## 5. Verify before inviting anyone

- Sign in as account A and save a small TXT file, then a link. Try saving the same file again and opening the duplicate. Check that the bucket is private.
- Sign in as account B in a private window. Verify that A's data is absent. In Supabase SQL Editor, simulate B's JWT with the following read-only check, substituting B's real user UUID. Both results should be empty while B has no items.

      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','REPLACE_WITH_B_UUID',true);
      select auth.uid(), dexin_internal.verified(); -- must show B and true
      select id from public.library;
      select name from storage.objects where bucket_id='dexin-private';
      rollback;

- As A, try a short video with Analyze enabled. Check the observations, transcript, summary and Q&A. Delete the test item and verify removal in both Storage and Table Editor.
- For code changes use npm run test (local Chrome required, simulated accounts), npm run check, then npm run deploy. These tests do not exercise hosted auth, RLS or AI.

## Limits and privacy

All users share your project quotas. [Supabase Free](https://supabase.com/pricing) includes 1 GB file storage and 500 MB database storage. Free projects may pause when inactive. [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) includes 100,000 requests/day. [Workers AI Free](https://developers.cloudflare.com/workers-ai/platform/pricing/) includes 10,000 neurons/day. Review current plans before publishing. Start with a few trusted accounts. Public registration allows anyone to consume shared quotas. Default limits are listed below. Uploaded files are not scanned for malware.

Uploads are limited to 45 MiB each. Text, Markdown, CSV, JSON, DOCX and text PDFs support extraction (first 100 PDF pages, up to 200,000 characters). Other files can be stored with notes. Links are bookmarks. Paste captions in notes for links. Search scans extracted text, titles, tags, notes and summaries. AI samples long items. Media processing uses browser codecs, three video frames and up to the first three minutes of decodable audio. Some formats may yield only visuals or speech. Check results against originals.

AI analysis starts automatically after saving. For PDFs without extractable text, up to the first three pages are sent as images. Analysis and questions send the relevant content to Cloudflare. Do not submit confidential data without permission. Keep the tab open during analysis and retry if interrupted. AI may be unavailable when quotas run out. Stored data is still accessible subject to hosting quotas. This app downloads files through the authenticated Storage API. Media previews download the whole file, which consumes storage bandwidth. Deleting an item is permanent. Keep independent backups.


## Security checklist before launch

1. Use the updated schema.sql once on an **empty project**. If you already ran an older schema, do not run this file over existing data. The older policies require a separate migration. Keep dexin_internal out of the exposed API schemas. Do not add broad storage or table policies.
2. Use a dedicated project, require email confirmation, disable anonymous users and set minimum password length to 12 in the Supabase dashboard. Enable MFA on your administrator accounts. Start with **new registrations disabled** and create confirmed accounts for testers. If opening public registration, plan for bot protection, email delivery and abuse monitoring. Supabase CAPTCHA needs matching frontend integration before enabling it.
3. Use only the public project URL and sb_publishable_ key in setup. Never paste private keys into chat or source. For email confirmation, use the same browser tab if possible. If the link opens elsewhere, return and sign in after verification. Sessions are tab-scoped. Explicitly sign out on shared computers.
4. Run npm ci, npm audit, npm test and npm run check. The browser test uses local Chrome with simulated Supabase responses. Database tests simulate Supabase schemas on PGlite. After publishing, complete the two-account test above using real verified test accounts before onboarding anyone.
5. Use the exact site URL in Supabase, keep GitHub private until reviewed, and check Cloudflare and Supabase usage. The build generates the browser connection policy from wrangler.toml. Run npm run build after changing project settings.
6. The AI route checks the authenticated user, browser origin, payload schema and size. It allows approximately 15 requests per user and 60 per IP per minute per Cloudflare location. The default per-account insert checks stop new uploads once existing storage reaches 100 MiB or 1,000 objects, and stop library inserts at 1,000 items. These are soft thresholds. One last upload or concurrent writes may exceed them. They do not reserve capacity or guarantee availability.
7. Uploaded files and AI responses are untrusted. Only open files you trust. The app never automatically executes model output or grants the model tools. AI can still be misled by a document or image. Check sources. This is not an independent security audit or end-to-end encrypted vault.

### Cloud interface update

Home and the walkthrough are available before login. Store it and Fetch it require your private account. The theme, guide and video use the same UI sources and sample footage as the desktop app. Cloud uploads default to AI analysis. Uncheck the option to turn this off before uploading. This choice is remembered on the device. Keep the tab open until analysis finishes. The AI route tries Cloudflare-hosted Llama for text with Gemma as a fallback. Media uses Gemma and Whisper. Supported YouTube URLs request public title and channel information via YouTube oEmbed when analysis is enabled. This does not transcribe a linked video. Upload a copy or paste captions for richer analysis.
