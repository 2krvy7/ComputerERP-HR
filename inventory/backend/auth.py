import os
from pathlib import Path

import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

# Load the .env that sits next to this file, no matter where uvicorn is started from.
load_dotenv(Path(__file__).resolve().parent / ".env")

SECRET = os.environ["JWT_SECRET"]  # must be the same value the User module signs with
DEPT = "IN"

# Must match Roles.RoleName in the database exactly.
# (Your older security.py used "Staff". If the table says "Employee", change it here.)
ROLE_ADMIN = "Admin"
ROLE_EMPLOYEE = "Staff"
INVENTORY_ROLES = {ROLE_ADMIN, ROLE_EMPLOYEE}

bearer = HTTPBearer(auto_error=False)


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=401,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict:
    if creds is None:
        raise _unauthorized("Please log in")

    try:
        return jwt.decode(
            creds.credentials,
            SECRET,
            algorithms=["HS256"],
            # A token without an expiry or a user id is never accepted.
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError:
        raise _unauthorized("Session expired, please log in again")


def require_inventory(user: dict = Depends(current_user)) -> dict:
    """Any Inventory user: Admin or Employee."""
    if user.get("must_change_password"):
        raise HTTPException(status_code=403, detail="Change your password first")

    if user.get("department") != DEPT:
        raise HTTPException(status_code=403, detail="You don't have access to Inventory")

    if user.get("role") not in INVENTORY_ROLES:
        raise HTTPException(status_code=403, detail="Your role cannot use Inventory")

    return user


def require_admin(user: dict = Depends(require_inventory)) -> dict:
    """Inventory Admin only."""
    if user.get("role") != ROLE_ADMIN:
        raise HTTPException(status_code=403, detail="Admins only")

    return user
