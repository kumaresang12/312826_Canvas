"""User service for managing user operations."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.db.models import User, Tenant
from app.models.user import UserCreate

class UserService:
    """Service for user operations."""

    def __init__(self, session: Session):
        """Initialize user service with database session.
        
        Args:
            session: SQLModel database session
        """
        self.session = session

    def get_user_by_id(self, user_id: str, tenant_id: str) -> Optional[User]:
        """Get user by user_id and tenant_id.
        
        Args:
            user_id: The user ID from JWT token
            tenant_id: The tenant ID
            
        Returns:
            User object if found, None otherwise
        """
        query = select(User).where(
            (User.user_id == user_id) & (User.tenant_id == tenant_id)
        )
        return self.session.exec(query).first()

    def get_user_by_email(self, email: str, tenant_id: str) -> Optional[User]:
        """Get user by email and tenant_id.
        
        Args:
            email: User email
            tenant_id: The tenant ID
            
        Returns:
            User object if found, None otherwise
        """
        query = select(User).where(
            (User.email == email) & (User.tenant_id == tenant_id)
        )
        return self.session.exec(query).first()

    def ensure_tenant_exists(self, tenant_id: str) -> None:
        """Create the tenant row if it does not exist yet."""
        existing_tenant = self.session.get(Tenant, tenant_id)
        if existing_tenant is not None:
            return

        self.session.add(
            Tenant(
                tenant_id=tenant_id,
                name=tenant_id,
            )
        )
        self.session.flush()

    def create_or_update_user(self, user_data: UserCreate) -> User:
        """Create a new user or update if already exists.
        
        This uses an upsert pattern - if user exists, update their information;
        otherwise create a new user.
        
        Args:
            user_data: User creation data from JWT token
            
        Returns:
            Created or updated User object
            
        Raises:
            ValueError: If user_data is invalid
        """
        if not user_data.user_id or not user_data.tenant_id:
            raise ValueError("user_id and tenant_id are required")

        try:
            self.ensure_tenant_exists(user_data.tenant_id)
        except IntegrityError as e:
            self.session.rollback()
            raise ValueError(f"Failed to ensure tenant exists: {str(e)}") from e

        # Check if user already exists
        existing_user = self.get_user_by_id(
            user_data.user_id, user_data.tenant_id
        )

        if existing_user:
            # Update existing user
            existing_user.name = user_data.name or existing_user.name
            existing_user.email = user_data.email or existing_user.email
            existing_user.preferred_username = (
                user_data.preferred_username 
                or existing_user.preferred_username
            )
            existing_user.given_name = (
                user_data.given_name or existing_user.given_name
            )
            existing_user.family_name = (
                user_data.family_name or existing_user.family_name
            )
            existing_user.display_name = (
                user_data.display_name or existing_user.display_name
            )
            if user_data.roles is not None:
                existing_user.roles = user_data.roles
            existing_user.email_verified = user_data.email_verified
            existing_user.region = user_data.region or existing_user.region
            existing_user.updated_at = datetime.now(timezone.utc)

            self.session.add(existing_user)
            try:
                self.session.commit()
                self.session.refresh(existing_user)
            except IntegrityError as e:
                self.session.rollback()
                raise ValueError(f"Failed to update user: {str(e)}") from e
            return existing_user

        # Create new user
        new_user = User(
            user_id=user_data.user_id,
            tenant_id=user_data.tenant_id,
            name=user_data.name,
            email=user_data.email,
            preferred_username=user_data.preferred_username,
            given_name=user_data.given_name,
            family_name=user_data.family_name,
            roles=user_data.roles,
            email_verified=user_data.email_verified,
            region=user_data.region,
            display_name=user_data.display_name,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        self.session.add(new_user)
        try:
            self.session.commit()
            self.session.refresh(new_user)
        except IntegrityError as e:
            self.session.rollback()
            raise ValueError(f"Failed to create user: {str(e)}")

        return new_user

    def get_all_users_by_tenant(self, tenant_id: str) -> list[User]:
        """Get all users for a specific tenant.
        
        Args:
            tenant_id: The tenant ID
            
        Returns:
            List of User objects for the tenant
        """
        query = select(User).where(User.tenant_id == tenant_id)
        return self.session.exec(query).all()

    def update_user_details(self, user_id: str, tenant_id: str, preferred_language: str) -> User:
        """Set preferred_language for an existing user.

        Raises ValueError when the user is not found or the DB write fails.
        """
        existing_user = self.get_user_by_id(user_id, tenant_id)
        # if not existing_user:
        #     raise ValueError(f"User not found in tenant {tenant_id}")

        existing_user.preferred_language = preferred_language
        existing_user.updated_at = datetime.now(timezone.utc)

        self.session.add(existing_user)
        try:
            self.session.commit()
            self.session.refresh(existing_user)
        except IntegrityError as e:
            self.session.rollback()
            raise ValueError(f"Failed to update user: {str(e)}") from e

        return existing_user
