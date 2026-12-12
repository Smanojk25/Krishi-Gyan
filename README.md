<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Krishi Gyan

## Run locally

**Prerequisites:** Node.js and the Vercel CLI.

1. Install dependencies with `npm install`.
2. Link this project to Vercel using `npx vercel link`.
3. Add `GEMINI_API_KEY` to the Vercel project environment variables, then pull the Development value with `npx vercel env pull .env.local`.
4. Run `npx vercel dev` to start the frontend and the `/api/gemini` function together.

Do not add `.env.local` or expose the Gemini key through a `VITE_` variable. The Gemini requests are handled by a Vercel serverless function so the key stays on the server.
The public API route can still be called by visitors, so configure usage quotas for the Gemini key to guard against unexpected charges.

## Deploy to Vercel

Import the GitHub repository into Vercel and add `GEMINI_API_KEY` under the project's Environment Variables for the environments you use. Vercel detects the Vite frontend and the function in `api/`.

The optional FastAPI/TensorFlow service in `backend/` is not used by the current frontend and is not deployed by this Vercel setup. It requires a separate Python-capable host if you want to run it.
