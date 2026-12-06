import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from clicker.access import AccessDenied, AccessVerifier

TEAM = "rojtest.cloudflareaccess.com"
AUD = "aud-tag-123"


@pytest.fixture(scope="module")
def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


class StubJwks:
    def __init__(self, key):
        self.key = key.public_key()

    def get_signing_key_from_jwt(self, token):
        return type("K", (), {"key": self.key})()


def token(key, **over):
    claims = {"aud": [AUD], "iss": f"https://{TEAM}", "email": "me@example.com", "exp": int(time.time()) + 60}
    claims.update(over)
    return jwt.encode(claims, key, algorithm="RS256")


@pytest.fixture
def verifier(key):
    return AccessVerifier(TEAM, AUD, jwks_client=StubJwks(key))


def test_valid_token_returns_email(verifier, key):
    assert verifier.verify(token(key)) == "me@example.com"


def test_missing_header_denied(verifier):
    with pytest.raises(AccessDenied):
        verifier.verify(None)


def test_wrong_aud_denied(verifier, key):
    with pytest.raises(AccessDenied):
        verifier.verify(token(key, aud=["other"]))


def test_expired_denied(verifier, key):
    with pytest.raises(AccessDenied):
        verifier.verify(token(key, exp=int(time.time()) - 120))


def test_wrong_issuer_denied(verifier, key):
    with pytest.raises(AccessDenied):
        verifier.verify(token(key, iss="https://evil.cloudflareaccess.com"))


def test_wrong_key_denied(verifier):
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    with pytest.raises(AccessDenied):
        verifier.verify(token(other))
