# Image analysis proxy

Run this local-only proxy with provider credentials supplied through the
environment. Do not put keys in Flutter, GitHub, source control, or chat.

To use Azure Content Understanding OCR, configure the Foundry resource endpoint
and API key:

```sh
AZURE_CONTENT_UNDERSTANDING_ENDPOINT="https://rg-uemgta3-3000-resource-6159.services.ai.azure.com/" \
AZURE_CONTENT_UNDERSTANDING_KEY="YOUR-AZURE-CONTENT-UNDERSTANDING-KEY" \
AZURE_CONTENT_UNDERSTANDING_ENABLED="true" \
/usr/bin/python3 server/main.py
```

The analyzer defaults to `prebuilt-read` and the API version defaults to
`2026-06-01-preview`. Override the analyzer with
`AZURE_CONTENT_UNDERSTANDING_ANALYZER`. The endpoint and key are from the
Microsoft Foundry resource's **Keys and Endpoint** page. The API key can be
omitted when using Azure DefaultAzureCredential, such as a local Azure CLI login
or managed identity.

To use Gemini:

```sh
GEMINI_API_KEY="your-rotated-key" /usr/bin/python3 server/main.py
```

Several Gemini models are tried in turn, because Google answers 503 when one is
busy. Set `GEMINI_MODELS` to a comma-separated list to change them.

Send `"brief": true` with a request to leave out `receipt_text`, which is quicker.

To prefer Azure AI Vision OCR, configure an Azure AI Vision resource endpoint
and key:

```sh
AZURE_VISION_ENDPOINT="https://YOUR-RESOURCE.cognitiveservices.azure.com" \
AZURE_VISION_KEY="YOUR-AZURE-VISION-KEY" \
/usr/bin/python3 server/main.py
```

When Azure Content Understanding is enabled, it is used first. Azure AI Vision
is used next, then Gemini. If a reader fails, or finds no product with a price,
the next configured one is tried. When all of them fail, the 502 response lists a
short reason for each under `failures`. The Azure
Foundry project URL and Azure OpenAI `/openai/v1` URL are project/model
endpoints, not necessarily OCR endpoints; use the Azure AI Vision/Cognitive
Services resource endpoint for `AZURE_VISION_ENDPOINT`. Azure credentials
should be configured in Render, not in the app.

For local development, the proxy listens on `127.0.0.1:8000`. It accepts JPEG, PNG, or WebP images at
`POST /analyze` and returns product names, visible prices, confidence scores,
verbatim recognized text, and compact receipt-style text. Prices and receipt
fields are omitted or null when not legible; they are never guessed. Do not
deploy this unauthenticated development server publicly.

For Flutter web on the same machine, use the default proxy URL. For a physical
device, use an HTTPS-hosted proxy URL. Do not expose the development server on a
public network. The Render blueprint at the repository root builds
`server/Dockerfile`, checks `/health`, restricts browser CORS to the GitHub Pages
origin, and rate-limits image analysis. Add `GEMINI_API_KEY` or both Azure variables as secrets in the Render dashboard.
For Azure Content Understanding, add `AZURE_CONTENT_UNDERSTANDING_KEY` as a
secret in the Render dashboard and set `AZURE_CONTENT_UNDERSTANDING_ENABLED=true`.
The endpoint defaults to the supplied Foundry resource. Set the GitHub Actions repository variable
`GEMINI_PROXY_URL` to `https://YOUR-SERVICE.onrender.com/analyze`; never put the
provider key in GitHub, Flutter, or source control. Render's free service may sleep
while idle, so the first analysis request after inactivity can take longer.