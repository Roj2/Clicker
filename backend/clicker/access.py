import jwt


class AccessDenied(Exception):
    pass


class AccessVerifier:
    """Checks the Cf-Access-Jwt-Assertion header Cloudflare Access adds to every request.

    The tunnel only listens on 127.0.0.1, so this is a second lock: anything that reaches the
    service without passing Access (another process on the Pi, a misrouted tunnel) is refused.
    """

    def __init__(self, team_domain: str, aud: str, jwks_client=None):
        self._issuer = f"https://{team_domain}"
        self._aud = aud
        self._jwks = jwks_client or jwt.PyJWKClient(f"{self._issuer}/cdn-cgi/access/certs", cache_keys=True)

    def verify(self, assertion: str | None) -> str:
        if not assertion:
            raise AccessDenied("missing Access assertion")
        try:
            key = self._jwks.get_signing_key_from_jwt(assertion).key
            claims = jwt.decode(
                assertion,
                key,
                algorithms=["RS256"],
                audience=self._aud,
                issuer=self._issuer,
                options={"require": ["exp", "aud", "iss"]},
            )
        except jwt.PyJWTError as e:
            raise AccessDenied(str(e)) from e
        return claims.get("email", "")
