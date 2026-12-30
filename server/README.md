# Image analysis proxy

Run this local-only proxy with provider credentials supplied through the
environment. Do not put keys in Flutter, GitHub, source control, or chat.

To use the Document AI processor from the supplied Google Cloud URL, configure
Application Default Credentials and enable Document AI:

```sh
GOOGLE_APPLICATION_CREDENTIALS="/absolute/path/to/service-account.json" \
DOCUMENT_AI_ENABLED="true" \
/usr/bin/python3 server/main.py
```

The processor defaults to project `gen-lang-client-0579532107`, location `us`,
and processor ID `7e0ba1337b344fc5`. Override them with
`GOOGLE_CLOUD_PROJECT`, `DOCUMENT_AI_LOCATION`, and
`DOCUMENT_AI_PROCESSOR_ID` when needed. A service account needs the Document AI
API User role (`roles/documentai.apiUser`). For local development, ADC can also
use `gcloud auth application-default login`; then set `DOCUMENT_AI_ENABLED=true`.

To use Gemini:

```sh
GEMINI_API_KEY="your-rotated-key" /usr/bin/python3 server/main.py
```

To prefer Azure AI Vision OCR, configure an Azure AI Vision resource endpoint
and key:

```sh
AZURE_VISION_ENDPOINT="https://YOUR-RESOURCE.cognitiveservices.azure.com" \
AZURE_VISION_KEY="YOUR-AZURE-VISION-KEY" \
/usr/bin/python3 server/main.py
```

When Document AI is enabled, it is used first. Azure Vision is used next,
then Gemini. The Azure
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
For Document AI, add a Google service-account JSON secret file, set
`GOOGLE_APPLICATION_CREDENTIALS` to that mounted file path, and set
`DOCUMENT_AI_ENABLED=true`. Set the GitHub Actions repository variable
`GEMINI_PROXY_URL` to `https://YOUR-SERVICE.onrender.com/analyze`; never put the
provider key in GitHub, Flutter, or source control. Render's free service may sleep
while idle, so the first analysis request after inactivity can take longer.