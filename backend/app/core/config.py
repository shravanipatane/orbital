
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ORBITAL Workforce Intelligence"
    app_version: str = "1.0.0"

    database_url: str

    manager_key: str = ""
    viewer_key: str = ""
    auth_secret: str = ""
    frontend_origin: str = "http://localhost:5173"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )


settings = Settings()
