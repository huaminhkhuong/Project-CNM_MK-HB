import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException

import main


class InternalKeyAuthTest(unittest.TestCase):
    def test_dev_mode_allows_missing_internal_key(self):
        with patch.dict(os.environ, {"APP_ENV": "development", "NODE_ENV": "development", "AI_SERVICE_INTERNAL_KEY": ""}, clear=False):
            self.assertIsNone(main.verify_internal_key(None))

    def test_prod_mode_rejects_unconfigured_internal_key(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "AI_SERVICE_INTERNAL_KEY": ""}, clear=False):
            with self.assertRaises(HTTPException) as ctx:
                main.verify_internal_key(None)
            self.assertEqual(ctx.exception.status_code, 503)

    def test_rejects_missing_or_wrong_key_when_configured(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "AI_SERVICE_INTERNAL_KEY": "super_secret_prod_key_24chars"}, clear=False):
            with self.assertRaises(HTTPException) as ctx_missing:
                main.verify_internal_key(None)
            self.assertEqual(ctx_missing.exception.status_code, 401)

            with self.assertRaises(HTTPException) as ctx_wrong:
                main.verify_internal_key("wrong_key")
            self.assertEqual(ctx_wrong.exception.status_code, 401)

    def test_accepts_matching_internal_key(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "AI_SERVICE_INTERNAL_KEY": "super_secret_prod_key_24chars"}, clear=False):
            self.assertIsNone(main.verify_internal_key("super_secret_prod_key_24chars"))


if __name__ == "__main__":
    unittest.main()

