import base64
import io
import json
import unittest
from unittest.mock import patch

import main
from main import (
    RequestRateLimiter,
    analyze_image,
    azure_vision_url,
    extract_azure_text,
    extract_azure_content_understanding_text,
    origin_is_allowed,
    parse_image_request,
)


class AzureVisionTests(unittest.TestCase):
    def test_builds_vision_url(self):
        url = azure_vision_url("https://example.cognitiveservices.azure.com")
        self.assertIn("/computervision/imageanalysis:analyze?", url)
        self.assertIn("api-version=2023-10-01", url)
        self.assertIn("features=read", url)

    def test_extracts_read_lines(self):
        response = {
            "readResult": {
                "blocks": [
                    {"lines": [{"text": "Milk"}, {"text": "R25.99"}]}
                ]
            }
        }
        self.assertEqual(extract_azure_text(response), "Milk\nR25.99")


class AzureContentUnderstandingTests(unittest.TestCase):
    def test_extracts_markdown(self):
        response = {
            "contents": [
                {"markdown": "Milk\nR25.99"},
                {"markdown": "Bread\nR12.99"},
            ]
        }
        self.assertEqual(
            extract_azure_content_understanding_text(response),
            "Milk\nR25.99\n\nBread\nR12.99",
        )


class ParseImageRequestTests(unittest.TestCase):
    def test_accepts_jpeg_base64(self):
        image_bytes = b"jpeg-data"
        parsed_bytes, mime_type = parse_image_request(
            {
                "image_base64": base64.b64encode(image_bytes).decode("ascii"),
                "mime_type": "image/jpeg",
            }
        )
        self.assertEqual(parsed_bytes, image_bytes)
        self.assertEqual(mime_type, "image/jpeg")

    def test_rejects_unsupported_mime_type(self):
        with self.assertRaisesRegex(ValueError, "unsupported image type"):
            parse_image_request({"image_base64": "eA==", "mime_type": "image/gif"})

    def test_rejects_invalid_base64(self):
        with self.assertRaisesRegex(ValueError, "valid base64"):
            parse_image_request({"image_base64": "not base64!", "mime_type": "image/jpeg"})

    def test_rejects_empty_image(self):
        with self.assertRaisesRegex(ValueError, "between 1 byte"):
            parse_image_request({"image_base64": "", "mime_type": "image/jpeg"})


class TicketTextTests(unittest.TestCase):
    def names(self, text):
        return [(p["name"], p["price"]) for p in main.azure_products_from_text(text)]

    def test_keeps_the_letter_r_in_names(self):
        self.assertEqual(self.names("BREAD R18.99"), [("BREAD", 18.99)])
        self.assertEqual(self.names("# RICE 2KG\nR 39,99"), [("RICE 2KG", 39.99)])

    def test_ignores_amounts_the_shopper_does_not_pay(self):
        text = "CLOVER MILK 2L\nWAS R39.99\nNOW R34.99\nSAVE R5.00\nR17.50 per litre"
        self.assertEqual(self.names(text), [("CLOVER MILK 2L", 34.99)])


@patch.dict("os.environ", {
    "AZURE_CONTENT_UNDERSTANDING_ENABLED": "true",
    "AZURE_VISION_ENDPOINT": "https://vision.example",
    "AZURE_VISION_KEY": "key",
    "GEMINI_API_KEY": "key",
}, clear=True)
@patch("main.analyze_image")
@patch("main.analyze_azure_vision")
@patch("main.analyze_azure_content_understanding")
class ProviderFallbackTests(unittest.TestCase):
    found = {"products": [{"name": "Milk", "price": 1.0}], "recognized_text": ""}
    empty = {"products": [], "recognized_text": "2499"}

    def test_every_failure_falls_through_to_the_next_reader(self, content, vision, gemini):
        content.side_effect = main.ProviderError("x", "HTTP 401")
        vision.side_effect = RuntimeError("x")
        gemini.return_value = self.found
        self.assertEqual(main.analyze_configured_image(b"x", "image/jpeg"), self.found)

    def test_a_reader_without_products_falls_through(self, content, vision, gemini):
        content.return_value = self.empty
        vision.side_effect = RuntimeError("x")
        gemini.return_value = self.found
        self.assertEqual(main.analyze_configured_image(b"x", "image/jpeg"), self.found)
        gemini.side_effect = KeyError("candidates")
        self.assertEqual(main.analyze_configured_image(b"x", "image/jpeg"), self.empty)

    def test_reports_why_each_reader_failed(self, content, vision, gemini):
        content.side_effect = main.ProviderError("secret detail", "HTTP 401")
        vision.side_effect = RuntimeError("secret detail")
        gemini.side_effect = main.ProviderError("secret detail", "HTTP 429")
        with self.assertRaises(main.AllProvidersFailed) as raised:
            main.analyze_configured_image(b"x", "image/jpeg")
        self.assertEqual(
            [f["reason"] for f in raised.exception.failures],
            ["HTTP 401", "unexpected response", "HTTP 429"],
        )
        self.assertNotIn("secret", str(raised.exception))


class GeminiModelTests(unittest.TestCase):
    def http_error(self, code):
        return main.HTTPError("https://example", code, "busy", {}, io.BytesIO(b"busy"))

    def reply(self):
        text = json.dumps({"products": [{"name": "Milk", "price": 18.5}]})
        payload = {"candidates": [{"content": {"parts": [{"text": text}]}}]}
        return io.BytesIO(json.dumps(payload).encode("utf-8"))

    @patch("main.urlopen")
    def test_a_busy_or_slow_model_hands_over_to_the_next(self, urlopen):
        urlopen.side_effect = [self.http_error(503), TimeoutError(), self.reply()]
        result = analyze_image(b"x", "image/jpeg", "key")
        self.assertEqual(result["products"][0]["name"], "Milk")
        urls = [call.args[0].full_url for call in urlopen.call_args_list]
        self.assertEqual(len(set(urls)), 3)
        self.assertIn("gemini-3.5-flash-lite", urls[0])
        self.assertEqual(result["model"], "gemini-flash-latest")
        levels = [
            json.loads(call.args[0].data)["generationConfig"]["thinkingConfig"]["thinkingLevel"]
            for call in urlopen.call_args_list
        ]
        self.assertEqual(levels, ["minimal", "low", "low"])

    @patch("main.urlopen")
    def test_a_brief_read_does_not_ask_for_receipt_text(self, urlopen):
        urlopen.side_effect = [self.reply(), self.reply()]
        prompts = []
        for brief in (True, False):
            analyze_image(b"x", "image/jpeg", "key", brief)
            request = json.loads(urlopen.call_args.args[0].data)
            prompts.append(request["contents"][0]["parts"][0]["text"])
        self.assertNotIn("receipt_text", prompts[0])
        self.assertIn('"recognized_text":"string"}', prompts[0])
        self.assertIn("receipt_text", prompts[1])

    @patch("main.urlopen")
    def test_a_refused_key_is_not_retried(self, urlopen):
        urlopen.side_effect = self.http_error(403)
        with self.assertRaises(main.ProviderError) as raised:
            analyze_image(b"x", "image/jpeg", "key")
        self.assertEqual(raised.exception.reason, "gemini-3.5-flash-lite HTTP 403")
        self.assertEqual(urlopen.call_count, 1)


class ProxyProtectionTests(unittest.TestCase):
    @patch.dict("os.environ", {"ALLOWED_ORIGINS": "https://shop.example"})
    def test_allows_configured_origin_and_non_browser_request(self):
        self.assertTrue(origin_is_allowed("https://shop.example"))
        self.assertTrue(origin_is_allowed(""))

    @patch.dict("os.environ", {"ALLOWED_ORIGINS": "https://shop.example"})
    def test_rejects_other_browser_origins(self):
        self.assertFalse(origin_is_allowed("https://attacker.example"))

    def test_rate_limiter_rejects_requests_over_limit(self):
        limiter = RequestRateLimiter(limit=2, window=60)
        self.assertTrue(limiter.allow("client"))
        self.assertTrue(limiter.allow("client"))
        self.assertFalse(limiter.allow("client"))
        self.assertTrue(limiter.allow("other-client"))


class AnalyzeImageTests(unittest.TestCase):
    @patch("main.urlopen")
    def test_sends_image_and_parses_gemini_response(self, urlopen):
        gemini_payload = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "products": [
                                            {"name": "Milk", "price": 18.5, "confidence": 0.9}
                                        ],
                                        "recognized_text": "Milk R18.50",
                                        "receipt_text": "ITEM | QTY | UNIT PRICE | LINE TOTAL\nMilk | 1 | R18.50 | R18.50",
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }
        urlopen.return_value = io.BytesIO(json.dumps(gemini_payload).encode("utf-8"))

        result = analyze_image(b"jpeg-data", "image/jpeg", "test-key")

        request = urlopen.call_args.args[0]
        request_payload = json.loads(request.data)
        self.assertEqual(request.get_header("X-goog-api-key"), "test-key")
        self.assertEqual(
            request_payload["contents"][0]["parts"][1]["inline_data"]["data"],
            base64.b64encode(b"jpeg-data").decode("ascii"),
        )
        self.assertEqual(result["products"][0]["name"], "Milk")
        self.assertIn("ITEM | QTY", result["receipt_text"])
        self.assertIn("R18.50", result["receipt_text"])
        prompt = request_payload["contents"][0]["parts"][0]["text"]
        self.assertIn("recognized_text", prompt)
        self.assertIn("receipt_text", prompt)
        self.assertIn("never infer or guess", prompt)
        self.assertIn("Shoprite shelf-label recognition", prompt)
        self.assertIn("unrelated promotional sign", prompt)
        self.assertIn("SPAR labels", prompt)
        self.assertIn('"card_price":number|null', prompt)
        config = json.loads(request.data)["generationConfig"]
        self.assertEqual(config["thinkingConfig"], {"thinkingLevel": "minimal"})

    @patch("main.urlopen")
    def test_falls_back_to_recognized_text_for_old_model_response(self, urlopen):
        gemini_payload = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "products": [],
                                        "recognized_text": "Bread R12.99",
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }
        urlopen.return_value = io.BytesIO(json.dumps(gemini_payload).encode("utf-8"))

        result = analyze_image(b"jpeg-data", "image/jpeg", "test-key")

        self.assertEqual(result["receipt_text"], "Bread R12.99")


if __name__ == "__main__":
    unittest.main()