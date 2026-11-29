
import os
import secrets

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


integration_bearer = HTTPBearer(auto_error=False)


def require_inventory_integration(
    credentials: HTTPAuthorizationCredentials | None = Depends(
        integration_bearer
    ),
):
    expected_token = os.getenv("SALES_INTEGRATION_TOKEN")

    if not expected_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Inventory integration authentication is not configured.",
        )

    if (
        credentials is None
        or not secrets.compare_digest(
            credentials.credentials,
            expected_token,
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing Inventory integration token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return True
 