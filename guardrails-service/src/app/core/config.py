from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # ─── LLM wiring (same proxy pattern as Canvas BFF) ──────────────────────
    llm_model_name: str = Field(default="gpt-4o", description="Model passed to LiteLLM.")
    llm_proxy_url: str = Field(description="LiteLLM proxy base URL.")
    llm_proxy_api_key: str = Field(description="API key for the LiteLLM proxy.")

    # ─── NeMo bundle paths ───────────────────────────────────────────────────
    guardrails_prompt_config_path: str = Field(
        default="src/app/guardrails/prompt",
        description="Path to the chat-prompt NeMo Guardrails config bundle.",
    )
    guardrails_doc_config_path: str = Field(
        default="src/app/guardrails/doc",
        description="Path to the document-upload NeMo Guardrails config bundle.",
    )

    # ─── Size limits ─────────────────────────────────────────────────────────
    guardrails_max_doc_chars: int = Field(default=6000)
    guardrails_max_prompt_chars: int = Field(default=32000)

    # ─── Feature toggles ─────────────────────────────────────────────────────
    guardrails_input_enabled: bool = Field(default=True)
    guardrails_doc_enabled: bool = Field(default=True)

    # ─── Session disengagement ───────────────────────────────────────────────
    guardrails_disengagement_threshold: int = Field(default=3)

    # ─── Redis (session state) ────────────────────────────────────────────────
    redis_url: str = Field(default="redis://localhost:6379/0")

    # ─── Caller config file ──────────────────────────────────────────────────
    callers_config_path: str = Field(default="config/callers.yaml")

    # ─── Service auth ────────────────────────────────────────────────────────
    # Comma-separated "caller_id:api_key" pairs, e.g. "canvas:abc123,ih:def456"
    api_keys: str = Field(
        default="",
        description="Comma-separated caller_id:api_key pairs.",
    )
    admin_api_key: str = Field(default="", description="Key for admin endpoints.")

    def get_api_key_map(self) -> dict[str, str]:
        """Returns {api_key: caller_id} for fast lookup."""
        result: dict[str, str] = {}
        for pair in self.api_keys.split(","):
            pair = pair.strip()
            if ":" in pair:
                caller_id, key = pair.split(":", 1)
                result[key.strip()] = caller_id.strip()
        return result


settings = Settings()
