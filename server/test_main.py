import base64
import io
import json
import unittest
from unittest.mock import patch

from main import (
    RequestRateLimiter,
    analyze_image,
    azure_vision_url,
    document_ai_url,
    extract_azure_text,
    extract_document_ai_text,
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


class DocumentAiTests(unittest.TestCase):
    def test_builds_processor_url(self):
        url = document_ai_url("project", "us", "processor")
        self.assertEqual(
            url,
            "https://us-documentai.googleapis.com/v1/projects/project/"
            "locations/us/processors/processor:process",
        )

    def test_extracts_document_text(self):
        response = {"document": {"text": "Milk\nR25.99"}}
        self.assertEqual(extract_document_ai_text(response), "Milk\nR25.99")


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