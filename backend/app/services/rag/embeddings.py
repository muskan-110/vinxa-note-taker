from abc import ABC, abstractmethod
import json
import urllib.error
import urllib.request
from typing import List, Optional

import numpy as np

from app.core.config import settings
from app.services.intelligence.base import IntelligenceProviderError

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def l2_normalize(vectors: np.ndarray) -> np.ndarray:
    if vectors.size == 0:
        return vectors.astype("float32")
    arr = vectors.astype("float32")
    if arr.ndim == 1:
        norm = np.linalg.norm(arr)
        return arr / norm if norm > 0 else arr
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return arr / norms


class BaseEmbeddingProvider(ABC):
    @abstractmethod
    def embed_texts(self, texts: List[str]) -> np.ndarray:
        """Return normalized float32 embeddings of shape (N, D)."""

    @abstractmethod
    def embed_query(self, text: str) -> np.ndarray:
        """Return normalized float32 embedding of shape (D,)."""


class GeminiEmbeddingProvider(BaseEmbeddingProvider):
    def __init__(
        self,
        *,
        api_key: Optional[str] = None,
        model_name: Optional[str] = None,
        timeout_seconds: int = 30,
    ) -> None:
        self.api_key = (api_key if api_key is not None else settings.GEMINI_API_KEY).strip()
        self.model_name = (model_name or settings.EMBEDDING_MODEL or "gemini-embedding-001").strip()
        self.timeout_seconds = timeout_seconds

    def _validate_key(self) -> None:
        if not self.api_key or self.api_key in {"your_gemini_api_key", "your_api_key"}:
            raise IntelligenceProviderError(
                "GEMINI_API_KEY is required for Gemini embeddings.",
                status_code=503,
            )

    def _post_json(self, url: str, payload: dict) -> dict:
        self._validate_key()
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self.api_key,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_seconds) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429:
                raise IntelligenceProviderError(
                    "Gemini embedding rate limit exceeded. Please retry.",
                    status_code=429,
                ) from exc
            raise IntelligenceProviderError(
                f"Gemini embedding request failed (HTTP {exc.code}).",
                status_code=502,
            ) from exc
        except Exception as exc:
            raise IntelligenceProviderError(
                "Unable to reach Gemini embedding service.",
                status_code=504,
            ) from exc

    def embed_texts(self, texts: List[str]) -> np.ndarray:
        cleaned = [t.strip() for t in texts if t and t.strip()]
        if not cleaned:
            return np.empty((0, 0), dtype="float32")

        all_vectors: List[List[float]] = []
        batch_size = 50
        url = f"{GEMINI_API_BASE}/{self.model_name}:batchEmbedContents"

        for i in range(0, len(cleaned), batch_size):
            batch = cleaned[i : i + batch_size]
            payload = {
                "requests": [
                    {
                        "model": f"models/{self.model_name}",
                        "content": {"parts": [{"text": text}]},
                        "taskType": "RETRIEVAL_DOCUMENT",
                    }
                    for text in batch
                ]
            }
            data = self._post_json(url, payload)
            embeddings = data.get("embeddings") or []
            for item in embeddings:
                all_vectors.append(item.get("values") or [])

        return l2_normalize(np.array(all_vectors, dtype="float32"))

    def embed_query(self, text: str) -> np.ndarray:
        cleaned = (text or "").strip()
        if not cleaned:
            raise ValueError("Query text cannot be empty.")

        url = f"{GEMINI_API_BASE}/{self.model_name}:embedContent"
        payload = {
            "model": f"models/{self.model_name}",
            "content": {"parts": [{"text": cleaned}]},
            "taskType": "RETRIEVAL_QUERY",
        }
        data = self._post_json(url, payload)
        values = (data.get("embedding") or {}).get("values") or []
        if not values:
            raise IntelligenceProviderError(
                "Gemini returned an empty query embedding.", status_code=502
            )
        return l2_normalize(np.array(values, dtype="float32"))


class SentenceTransformerEmbeddingProvider(BaseEmbeddingProvider):
    def __init__(
        self, model_name: str = "sentence-transformers/all-MiniLM-L6-v2"
    ) -> None:
        try:
            from sentence_transformers import SentenceTransformer
        except ImportError as exc:
            raise RuntimeError(
                "sentence-transformers is not installed. Set EMBEDDING_PROVIDER=gemini or install sentence-transformers."
            ) from exc
        self._model = SentenceTransformer(model_name, device="cpu")

    def embed_texts(self, texts: List[str]) -> np.ndarray:
        cleaned = [t.strip() for t in texts if t and t.strip()]
        if not cleaned:
            return np.empty((0, 0), dtype="float32")
        vecs = self._model.encode(cleaned, normalize_embeddings=True)
        return np.array(vecs, dtype="float32")

    def embed_query(self, text: str) -> np.ndarray:
        cleaned = (text or "").strip()
        if not cleaned:
            raise ValueError("Query text cannot be empty.")
        vec = self._model.encode([cleaned], normalize_embeddings=True)[0]
        return np.array(vec, dtype="float32")


def create_embedding_provider() -> BaseEmbeddingProvider:
    provider = settings.EMBEDDING_PROVIDER.lower()
    if provider == "gemini":
        return GeminiEmbeddingProvider()
    if provider in ("sentence_transformers", "sentence-transformers", "local"):
        return SentenceTransformerEmbeddingProvider(settings.EMBEDDING_MODEL)
    raise ValueError(f"Unsupported EMBEDDING_PROVIDER: {settings.EMBEDDING_PROVIDER}")
