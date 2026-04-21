import unittest
from unittest.mock import patch

from fastapi.security import HTTPAuthorizationCredentials

from app.core import security


class ExtractTenantUserAndInfoTest(unittest.TestCase):
    def test_prefers_name_claim_for_actor_name(self):
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="token",
        )
        payload = {
            "iss": "https://devops11.riai-le.accenture.com/keycloak/realms/riai-sec",
            "sub": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
            "name": "Ajith Rajendran",
            "preferred_username": "ajith.b.rajendran@accenture.com",
            "given_name": "Ajith",
            "family_name": "Rajendran",
        }

        with patch.object(security, "validate_access_token", return_value=payload):
            tenant_id, user_id, actor_name = security.extract_tenant_user_and_info(credentials)

        self.assertEqual(tenant_id, "riai-sec")
        self.assertEqual(user_id, "3f3e5863-c62b-4596-84d0-87f3ccdf1b84")
        self.assertEqual(actor_name, "Ajith Rajendran")

    def test_falls_back_to_preferred_username_when_name_missing(self):
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="token",
        )
        payload = {
            "iss": "https://devops11.riai-le.accenture.com/keycloak/realms/riai-sec",
            "sub": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
            "preferred_username": "ajith.b.rajendran@accenture.com",
        }

        with patch.object(security, "validate_access_token", return_value=payload):
            tenant_id, user_id, actor_name = security.extract_tenant_user_and_info(credentials)

        self.assertEqual(tenant_id, "riai-sec")
        self.assertEqual(user_id, "3f3e5863-c62b-4596-84d0-87f3ccdf1b84")
        self.assertEqual(actor_name, "ajith.b.rajendran@accenture.com")


if __name__ == "__main__":
    unittest.main()