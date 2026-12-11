# Restaurants, messaging and food assistant

The customer navigation now opens `/restaurants`. Each active seller account
(isAdmin, excluding super/local admins) has a shop at `/restaurants/:sellerId`.
Only food assigned to that seller appears in its shop. Empty shops show an empty
state. Existing booking URLs redirect to the restaurant directory; reservation
records remain available for historical admin reporting.

Customers start a conversation from a shop. `/messages` and `/seller/messages`
show their respective inboxes. Messages are stored in MongoDB and refreshed every
four seconds while the page is open. The server derives customer/seller identity
from authentication and checks conversation membership on every read and write.
Messages are limited to 2000 characters; the latest 50 load first, with older
history available using the Load older messages button. Ensure MongoDB indexes
are created, particularly the unique customer/seller conversation index.

The authenticated `/assistant` page recommends meals using available stock and
current PKR prices from up to 80 dishes in active seller shops. It supports follow-up
questions and Roman Urdu. The backend excludes recognized non-food listings,
checks the model's selected dish IDs, and supplies prices and links from the menu.
It can help with choosing meals and comparing menu prices.

To enable AI, add `OPENAI_API_KEY` and `OPENAI_MODEL` to `backend/.env`, choosing a
Responses API text model available in your OpenAI project, then restart the backend.
Example settings:

```dotenv
OPENAI_API_KEY=your-server-api-key
OPENAI_MODEL=your-enabled-model-id
```

The key stays server-side. No new npm package is required (Node 18+ native fetch).
Without a working AI provider, the assistant uses the same menu to answer basic
dish and budget searches. The chat labels these results as Menu search. When the
menu has no eligible dishes, the assistant shows an empty state immediately.
If the menu request fails, the chat restores the user's question for retrying.
There is an in-memory limit of ten requests per authenticated user per minute;
multi-instance deployments should use a shared rate-limit store.

The integration uses the official Responses API:
https://developers.openai.com/api/reference/resources/responses/methods/create

For local AI without API credits, install Ollama on the backend computer, run
`ollama pull qwen3:1.7b`, and set these values in `backend/.env`:

```dotenv
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:1.7b
```

Restart the backend after changing environment settings. Keep Ollama running
while using the assistant. The assistant switches to menu search if the provider
fails to answer within 25 seconds. To switch to OpenAI, set
`AI_PROVIDER=openai` and configure the OpenAI key and model above.
Ollama must run on the deployed backend host when deploying the app; the user's
desktop instance is only available to their local backend. The local API stays
on loopback and is not exposed to the internet.

Run `npm run ai:check` in `backend` to check an actual answer using the current
environment and real database menu without creating users or orders. The check
prints the answer source so you can tell when an AI provider was used.

The floating **AI Help Desk** appears on customer pages and answers common
questions about tracking, checkout, and payment in English or Roman Urdu. Its
built-in replies and navigation links work for guests without an AI service.
For signed-in customers, the Help Desk supports both **Google Gemini**
(`GEMINI_API_KEY`, default model `gemini-3.5-flash-lite`) and **xAI Grok**
(`GROK_API_KEY` or `XAI_API_KEY`, default model `grok-3-mini`) in `backend/.env`
(using `HELP_DESK_PROVIDER` to choose explicitly, or auto-detecting `gemini` first
when `GEMINI_API_KEY` is set) so it can answer both Smart Bite support questions
(with safe order and menu context) and general questions conversationally. If no
key is configured or the provider is unavailable, it falls back to built-in Smart
Bite topic guidance. The conversation clears on refresh, when clicking Clear chat,
or when switching accounts.

Verification: run `npm test` in backend and frontend, then `npm run build` in
frontend. For a live check, use two customer accounts and two seller accounts:
open a seller shop as customer A, send a message, reply from that seller's inbox,
and verify customer B and the other seller cannot access the conversation URL.
Test the assistant with a configured project key and an in-stock seller dish.
