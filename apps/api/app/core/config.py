from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/delivery_slots"
    app_secret: str = "development-only-change-me"
    cors_origins: str = "http://localhost:3000"
    access_token_minutes: int = 30

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="after")
    def production_secret_must_be_set(self) -> "Settings":
        if self.app_env == "production" and (
            self.app_secret == "development-only-change-me" or len(self.app_secret) < 32
        ):
            raise ValueError("Set APP_SECRET to a random value of at least 32 characters")
        return self

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
