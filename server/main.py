import base64
import binascii
from collections import deque
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


MAX_IMAGE_BYTES = 8 * 1024 * 1024
RATE_LIMIT_WINDOW_SECONDS = 60
RATE_LIMIT_REQUESTS = 10
DEFAULT_ALLOWED_ORIGINS = "https://velemsenidlamini.github.io"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent"
# Tried in order, because Google regularly answers 503 when one model is busy.
# The light model goes first: it is the quickest, and a label is a simple read.
DEFAULT_GEMINI_MODELS = "gemini-3.5-flash-lite,gemini-3.6-flash,gemini-flash-latest"
# Short enough to try every model before the apps give up, at 55 seconds.
GEMINI_TIMEOUT_SECONDS = 15
AZURE_VISION_API_VERSION = "2023-10-01"
DEFAULT_AZURE_CONTENT_UNDERSTANDING_ENDPOINT = (
    "https://rg-uemgta3-3000-resource-6159.services.ai.azure.com/"
)
AZURE_CONTENT_UNDERSTANDING_API_VERSION = "2026-06-01-preview"
AZURE_CONTENT_UNDERSTANDING_ANALYZER = "prebuilt-read"


class ProviderError(RuntimeError):
    """A reader failed. `reason` is short and safe to show to the caller."""

    def __init__(self, message, reason):
        super().__init__(message)
        self.reason = reason


class AllProvidersFailed(RuntimeError):
    def __init__(self, failures):
        super().__init__("; ".join("{}: {}".format(f["provider"], f["reason"]) for f in failures))
        self.failures = failures


class RequestRateLimiter:
    def __init__(self, limit=RATE_LIMIT_REQUESTS, window=RATE_LIMIT_WINDOW_SECONDS):
        self.limit = limit
        self.window = window
        self.requests = {}
        self.lock = threading.Lock()

    def allow(self, client_id):
        now = time.monotonic()
        with self.lock:
            recent = self.requests.setdefault(client_id, deque())
            while recent and now - recent[0] >= self.window:
                recent.popleft()
            if len(recent) >= self.limit:
                return False
            recent.append(now)
            if len(self.requests) > 4096:
                self.requests = {
                    key: values
                    for key, values in self.requests.items()
                    if values and now - values[-1] < self.window
                }
            return True


rate_limiter = RequestRateLimiter()


def allowed_origins():
    configured = os.environ.get("ALLOWED_ORIGINS", DEFAULT_ALLOWED_ORIGINS)
    return {origin.strip() for origin in configured.split(",") if origin.strip()}


def origin_is_allowed(origin):
    return not origin or origin in allowed_origins()


def parse_image_request(payload):
    encoded_image = payload.get("image_base64")
    mime_type = payload.get("mime_type")
    if not isinstance(encoded_image, str) or not isinstance(mime_type, str):
        raise ValueError("image_base64 and mime_type are required")
    if mime_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise ValueError("unsupported image type")

    try:
        image_bytes = base64.b64decode(encoded_image, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError("image_base64 must be valid base64") from error

    if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("image must be between 1 byte and 8 MB")
    return image_bytes, mime_type


RECEIPT_TEXT_PROMPT = (
    " Format receipt_text "
    "as a compact receipt using these "
    "lines where visible: STORE, DATE, ITEM | QTY | UNIT PRICE | LINE TOTAL, "
    "then SUBTOTAL, DISCOUNT, TAX, and TOTAL. Omit fields that are not visible; "
    "do not invent quantities, totals, store names, or receipt details. For a "
    "single shelf label, format its receipt_text as one item row with the exact "
    "visible product name and price. Use R for displayed South African rand "
    "amounts in receipt_text."
)


def analyze_image(image_bytes, mime_type, api_key, brief=False):
    """Reads a label with Gemini. `brief` leaves out receipt_text, to answer sooner."""
    prompt = (
        "This image is part of a Shoprite shelf-label recognition task. Read the "
        "individual shelf price ticket closest to each visible product, rather "
        "than using text printed on the product packaging or large aisle/promo "
        "signs elsewhere in the scene. Shoprite tickets may show a product "
        "description, a large current price, a smaller previous or promotional "
        "price, a loyalty-card price, a unit price (for example per kg or litre), "
        "and offer wording or dates. Identify which amount is explicitly the "
        "current payable shelf price; use that as price. Do not mistake a savings "
        "amount, multi-buy total, unit price, or unrelated promotional sign for "
        "the product price. If the ticket is obscured, too small, or ambiguous, "
        "return no product rather than guessing. SPAR labels may also be read "
        "when visibly identifiable; never assume a retailer from colors alone. "
        "Transcribe the ticket as OCR. "
        "Return only JSON with this shape: "
        '{"products":[{"name":"string","price":number|null,'
        '"normal_price":number|null,"card_price":number|null,"confidence":number}],"recognized_text":"string"'
        + ("" if brief else ',"receipt_text":"string"')
        + "}. "
        "List each distinct product whose name and price can be read. Use a numeric "
        "price in South African rand, without a currency symbol. Set price to null "
        "when it is not clearly printed, and never infer or guess a value. When a "
        "product's own ticket gives a lower price for loyalty-card holders, set "
        "card_price to that price and normal_price to the price without the card; "
        "otherwise set both to null. Keep "
        "recognized_text as a faithful transcription of all legible text on the "
        "target ticket, preserving wording, line breaks, currency markers, decimals, "
        "unit-price text, loyalty/promotion wording, and dates. Keep unrelated "
        "background text out when it is not part of the ticket."
        + ("" if brief else RECEIPT_TEXT_PROMPT)
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {
                        "inline_data": {
                            "mime_type": mime_type,
                            "data": base64.b64encode(image_bytes).decode("ascii"),
                        }
                    },
                ]
            }
        ],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    failures = []
    for model in gemini_models():
        # Thinking makes reads slow. Only the light models accept "minimal" everywhere.
        level = "minimal" if "flash-lite" in model else "low"
        payload["generationConfig"]["thinkingConfig"] = {"thinkingLevel": level}
        body = json.dumps(payload).encode("utf-8")
        try:
            return request_gemini(model, body, api_key)
        except ProviderError as error:
            print("{} error: {}".format(model, error), flush=True)
            failures.append("{} {}".format(model, error.reason))
            if error.reason in {"HTTP 401", "HTTP 403"}:
                break  # The key is refused, so the other models would fail too.
    raise ProviderError("No Gemini model could read the image", ", ".join(failures))


def gemini_models():
    configured = os.environ.get("GEMINI_MODELS") or DEFAULT_GEMINI_MODELS
    return [model.strip() for model in configured.split(",") if model.strip()]


def request_gemini(model, body, api_key):
    request = Request(
        GEMINI_URL.format(model),
        data=body,
        headers={
            "Content-Type": "application/json",
            "X-goog-api-key": api_key,
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=GEMINI_TIMEOUT_SECONDS) as response:
            gemini_response = json.loads(response.read().decode("utf-8"))
        parts = gemini_response["candidates"][0]["content"]["parts"]
        result = json.loads(parts[0]["text"])
    except HTTPError as error:
        raise ProviderError(http_error_detail(error), "HTTP {}".format(error.code)) from error
    except TimeoutError as error:
        raise ProviderError("timed out", "timed out") from error
    except URLError as error:
        timed_out = isinstance(error.reason, TimeoutError)
        raise ProviderError(
            str(error), "timed out" if timed_out else "could not connect"
        ) from error
    except (LookupError, TypeError, ValueError) as error:
        raise ProviderError("unexpected response: {!r}".format(error), "unexpected response") from error

    if not isinstance(result, dict) or not isinstance(result.get("products"), list):
        raise ProviderError("invalid product list", "unexpected response")
    if not isinstance(result.get("recognized_text"), str):
        result["recognized_text"] = ""
    if not isinstance(result.get("receipt_text"), str):
        result["receipt_text"] = result["recognized_text"]
    result["model"] = model
    return result


def azure_vision_url(endpoint):
    endpoint = endpoint.rstrip("/")
    if "/computervision/imageanalysis:analyze" in endpoint:
        return endpoint
    for suffix in ("/openai/v1", "/api/projects"):
        if suffix in endpoint:
            endpoint = endpoint.split(suffix, 1)[0]
    if "/computervision" not in endpoint:
        endpoint = endpoint + "/computervision"
    separator = "&" if "?" in endpoint else "?"
    return (
        endpoint
        + "/imageanalysis:analyze"
        + separator
        + "api-version="
        + AZURE_VISION_API_VERSION
        + "&features=read"
    )


def http_error_detail(error):
    try:
        body = error.read().decode("utf-8", errors="replace").strip()
    except Exception:
        body = ""
    return "HTTP {}{}".format(error.code, ": " + body[:500] if body else "")


def extract_azure_text(response):
    read_result = response.get("readResult")
    if read_result is None and isinstance(response.get("analyzeResult"), dict):
        read_result = response["analyzeResult"].get("readResult")
    if not isinstance(read_result, dict):
        read_result = {}
    lines = []
    for block in read_result.get("blocks", []) or []:
        if not isinstance(block, dict):
            continue
        for line in block.get("lines", []) or []:
            if isinstance(line, dict) and isinstance(line.get("text"), str):
                lines.append(line["text"])
    return "\n".join(lines)


# Words on a ticket that sit beside an amount the shopper does not pay, such as
# a saving, an old price or a price per kilogram.
NOT_PAYABLE = re.compile(
    r"\b(save|saving|savings|was|normal price|per|subtotal|total|vat)\b", re.IGNORECASE
)


def azure_products_from_text(recognized_text):
    lines = [line.strip() for line in recognized_text.splitlines() if line.strip()]
    products = []
    price_pattern = re.compile(
        r"(?:\bR\s*)?(?<![\d.,])(\d{1,3}(?:[,\s]\d{3})*(?:[.,]\d{2}))(?!\d)",
        re.IGNORECASE,
    )
    previous_name = ""
    for line in lines:
        line = line.lstrip("#* ").strip()
        if NOT_PAYABLE.search(line):
            continue
        match = price_pattern.search(line)
        if not match:
            previous_name = line
            continue
        amount = match.group(1).replace(" ", "").replace(",", ".")
        if "." in amount:
            amount = amount.rsplit(".", 1)[0].replace(".", "") + "." + amount.rsplit(".", 1)[1]
        try:
            price = float(amount)
        except ValueError:
            continue
        name = price_pattern.sub("", line).strip(" -|:")
        if name.lower() in {"now", "only", "price"}:
            name = ""
        if not name:
            name = previous_name
        if name:
            products.append({"name": name, "price": price, "confidence": 0.85})
        previous_name = ""
    return products


def extract_azure_content_understanding_text(result):
    if hasattr(result, "as_dict"):
        result = result.as_dict()
    if not isinstance(result, dict):
        return ""
    lines = []
    for content in result.get("contents", []) or []:
        if not isinstance(content, dict):
            continue
        markdown = content.get("markdown")
        if isinstance(markdown, str) and markdown.strip():
            lines.append(markdown.strip())
    return "\n\n".join(lines)


def analyze_azure_content_understanding(
    image_bytes,
    mime_type,
    endpoint,
    api_key,
    analyzer_id=AZURE_CONTENT_UNDERSTANDING_ANALYZER,
):
    try:
        from azure.ai.contentunderstanding import ContentUnderstandingClient
        from azure.ai.contentunderstanding.models import AnalysisInput
        from azure.core.credentials import AzureKeyCredential
        from azure.core.exceptions import AzureError
        from azure.identity import DefaultAzureCredential
    except ImportError as error:
        raise RuntimeError("Azure Content Understanding SDK is not installed") from error

    try:
        credential = (
            AzureKeyCredential(api_key)
            if isinstance(api_key, str) and api_key.strip()
            else DefaultAzureCredential()
        )
        client = ContentUnderstandingClient(
            endpoint=endpoint,
            credential=credential,
            api_version=AZURE_CONTENT_UNDERSTANDING_API_VERSION,
        )
        poller = client.begin_analyze(
            analyzer_id=analyzer_id,
            inputs=[AnalysisInput(data=image_bytes, mime_type=mime_type)],
        )
        result = poller.result()
    except (AzureError, OSError, TypeError, ValueError) as error:
        status = getattr(error, "status_code", None)
        raise ProviderError(
            "Azure Content Understanding request failed: {}".format(error),
            "HTTP {}".format(status) if status else "sign-in or connection failed",
        ) from error

    recognized_text = extract_azure_content_understanding_text(result)
    if not recognized_text:
        raise RuntimeError("Azure Content Understanding returned no OCR text")
    return {
        "products": azure_products_from_text(recognized_text),
        "recognized_text": recognized_text,
        "receipt_text": recognized_text,
    }


def analyze_azure_vision(image_bytes, mime_type, endpoint, api_key):
    request = Request(
        azure_vision_url(endpoint),
        data=image_bytes,
        headers={
            "Content-Type": mime_type,
            "Ocp-Apim-Subscription-Key": api_key,
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=45) as response:
            status = response.status
            result = json.loads(response.read().decode("utf-8")) if status != 202 else None
            operation_url = response.headers.get("Operation-Location")
    except HTTPError as error:
        raise ProviderError(
            "Azure Vision request failed: " + http_error_detail(error),
            "HTTP {}".format(error.code),
        ) from error
    except (URLError, TimeoutError) as error:
        raise RuntimeError("Azure Vision request failed") from error

    if status == 202:
        if not operation_url:
            raise RuntimeError("Azure Vision returned no operation URL")
        poll_request = Request(
            operation_url,
            headers={"Ocp-Apim-Subscription-Key": api_key},
            method="GET",
        )
        for _ in range(60):
            try:
                with urlopen(poll_request, timeout=45) as response:
                    result = json.loads(response.read().decode("utf-8"))
            except HTTPError as error:
                raise RuntimeError(
                    "Azure Vision polling failed: " + http_error_detail(error)
                ) from error
            except (URLError, TimeoutError) as error:
                raise RuntimeError("Azure Vision polling failed") from error
            if result.get("status") not in ("running", "notStarted"):
                break
            time.sleep(0.25)
    if not isinstance(result, dict):
        raise RuntimeError("Azure Vision returned an invalid response")
    if result.get("status") not in (None, "succeeded"):
        raise RuntimeError("Azure Vision analysis did not succeed")

    recognized_text = extract_azure_text(result)
    return {
        "products": azure_products_from_text(recognized_text),
        "recognized_text": recognized_text,
        "receipt_text": recognized_text,
    }


def configured_providers(brief=False):
    """Readers that have settings, in the order they are tried."""
    env = os.environ.get
    providers = []
    if (
        env("AZURE_CONTENT_UNDERSTANDING_ENABLED", "").lower() == "true"
        or env("AZURE_CONTENT_UNDERSTANDING_KEY")
    ):
        providers.append((
            "Azure Content Understanding",
            lambda image, mime_type: analyze_azure_content_understanding(
                image,
                mime_type,
                env(
                    "AZURE_CONTENT_UNDERSTANDING_ENDPOINT",
                    DEFAULT_AZURE_CONTENT_UNDERSTANDING_ENDPOINT,
                ),
                env("AZURE_CONTENT_UNDERSTANDING_KEY", ""),
                env(
                    "AZURE_CONTENT_UNDERSTANDING_ANALYZER",
                    AZURE_CONTENT_UNDERSTANDING_ANALYZER,
                ),
            ),
        ))
    if env("AZURE_VISION_ENDPOINT") and env("AZURE_VISION_KEY"):
        providers.append((
            "Azure AI Vision",
            lambda image, mime_type: analyze_azure_vision(
                image, mime_type, env("AZURE_VISION_ENDPOINT"), env("AZURE_VISION_KEY")
            ),
        ))
    if env("GEMINI_API_KEY"):
        providers.append((
            "Gemini",
            lambda image, mime_type: analyze_image(
                image, mime_type, env("GEMINI_API_KEY"), brief
            ),
        ))
    return providers


def analyze_configured_image(image_bytes, mime_type, brief=False):
    """Tries each reader until one finds a product.

    Plain OCR often returns shelf prices without a decimal point ("2499"), so a
    reader that works but finds no product also hands over to the next one.
    """
    failures = []
    without_products = None
    for name, analyze in configured_providers(brief):
        try:
            result = analyze(image_bytes, mime_type)
        except (RuntimeError, LookupError, TypeError, ValueError, OSError) as error:
            print("{} error: {}".format(name, error), flush=True)
            failures.append(
                {"provider": name, "reason": getattr(error, "reason", "unexpected response")}
            )
            continue
        if result["products"]:
            return result
        without_products = without_products or result
    if without_products:
        return without_products
    raise AllProvidersFailed(failures)


class GeminiProxyHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        response = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(response)))
        origin = self.headers.get("Origin", "")
        if origin and origin_is_allowed(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(response)

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok"})
            return
        self._send_json(404, {"error": "not found"})

    def do_OPTIONS(self):
        origin = self.headers.get("Origin", "")
        if origin and not origin_is_allowed(origin):
            self._send_json(403, {"error": "origin not allowed"})
            return
        self._send_json(204, {})

    def do_POST(self):
        if self.path != "/analyze":
            self._send_json(404, {"error": "not found"})
            return

        origin = self.headers.get("Origin", "")
        if origin and not origin_is_allowed(origin):
            self._send_json(403, {"error": "origin not allowed"})
            return

        forwarded_for = self.headers.get("X-Forwarded-For", "")
        client_id = forwarded_for.split(",", 1)[0].strip() or self.client_address[0]
        if not rate_limiter.allow(client_id):
            self._send_json(429, {"error": "too many image analyses; try again shortly"})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            if content_length <= 0 or content_length > MAX_IMAGE_BYTES * 2:
                raise ValueError("request body is missing or too large")
            payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            image_bytes, mime_type = parse_image_request(payload)
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as error:
            self._send_json(400, {"error": str(error)})
            return

        if not configured_providers():
            self._send_json(503, {"error": "No image analysis server key is configured"})
            return

        try:
            result = analyze_configured_image(
                image_bytes, mime_type, payload.get("brief") is True
            )
        except AllProvidersFailed as error:
            self._send_json(
                502,
                {
                    "error": "Image analysis provider could not analyze this image",
                    "failures": error.failures,
                },
            )
            return
        self._send_json(200, result)

    def log_message(self, format_string, *args):
        if self.path != "/analyze":
            super().log_message(format_string, *args)


def main():
    port = int(os.environ.get("PORT", "10000"))
    host = os.environ.get("HOST", "0.0.0.0")
    server = ThreadingHTTPServer((host, port), GeminiProxyHandler)
    print("Image analysis proxy listening on http://{}:{}/analyze".format(host, port))
    server.serve_forever()


if __name__ == "__main__":
    main()