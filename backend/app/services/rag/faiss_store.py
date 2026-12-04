import json
import logging
from pathlib import Path
from threading import Lock
from typing import Any, Dict, List, Optional

import faiss
import numpy as np

logger = logging.getLogger("vinxa.rag.faiss")


class FaissVectorStore:
    def __init__(self, index_dir: str) -> None:
        self.index_dir = Path(index_dir)
        self.index_path = self.index_dir / "index.faiss"
        self.meta_path = self.index_dir / "metadata.json"
        self._lock = Lock()

        self.dimension: Optional[int] = None
        self.next_id: int = 1
        self.index: Optional[faiss.IndexIDMap2] = None
        self.vectors: Dict[str, Dict[str, Any]] = {}
        self.meeting_vector_ids: Dict[str, List[int]] = {}
        self.last_indexed_at: Optional[str] = None

        self._load()

    def _reset_empty(self) -> None:
        self.dimension = None
        self.next_id = 1
        self.index = None
        self.vectors = {}
        self.meeting_vector_ids = {}

    def _load(self) -> None:
        with self._lock:
            if not self.index_path.exists() or not self.meta_path.exists():
                self._reset_empty()
                return
            try:
                loaded_index = faiss.read_index(str(self.index_path))
                meta = json.loads(self.meta_path.read_text(encoding="utf-8"))
                self.dimension = int(meta["dimension"])
                self.next_id = int(meta.get("next_id", 1))
                self.vectors = meta.get("vectors", {})
                self.meeting_vector_ids = {
                    k: [int(v) for v in vals]
                    for k, vals in meta.get("meeting_vector_ids", {}).items()
                }
                self.last_indexed_at = meta.get("last_indexed_at")
                self.index = loaded_index
            except Exception as exc:
                logger.warning(
                    "FAISS index missing or corrupted (%s); resetting empty index.",
                    exc,
                )
                self._reset_empty()

    def _save_unlocked(self) -> None:
        if self.index is None or self.dimension is None:
            return
        self.index_dir.mkdir(parents=True, exist_ok=True)
        faiss.write_index(self.index, str(self.index_path))
        meta = {
            "dimension": self.dimension,
            "next_id": self.next_id,
            "vectors": self.vectors,
            "meeting_vector_ids": self.meeting_vector_ids,
            "last_indexed_at": self.last_indexed_at,
        }
        self.meta_path.write_text(json.dumps(meta), encoding="utf-8")

    def _ensure_index_unlocked(self, dim: int) -> None:
        if self.index is None:
            base = faiss.IndexFlatIP(dim)
            self.index = faiss.IndexIDMap2(base)
            self.dimension = dim
        elif self.dimension != dim:
            raise ValueError(
                f"Embedding dimension mismatch: expected {self.dimension}, got {dim}."
            )

    def clear_and_rebuild(
        self,
        chunks: List[Dict[str, Any]],
        embeddings: np.ndarray,
        timestamp_iso: str,
    ) -> None:
        with self._lock:
            self._reset_empty()
            self.last_indexed_at = timestamp_iso
            if chunks and embeddings.size > 0:
                self._add_unlocked(chunks, embeddings)
            else:
                self.index_dir.mkdir(parents=True, exist_ok=True)
                if self.index_path.exists():
                    self.index_path.unlink()
                self.meta_path.write_text(
                    json.dumps(
                        {
                            "dimension": 0,
                            "next_id": 1,
                            "vectors": {},
                            "meeting_vector_ids": {},
                            "last_indexed_at": self.last_indexed_at,
                        }
                    ),
                    encoding="utf-8",
                )
                return
            self._save_unlocked()

    def upsert_meeting_chunks(
        self,
        meeting_id: str,
        chunks: List[Dict[str, Any]],
        embeddings: np.ndarray,
        timestamp_iso: str,
    ) -> None:
        with self._lock:
            old_ids = self.meeting_vector_ids.pop(meeting_id, [])
            if old_ids and self.index is not None:
                id_array = np.array(old_ids, dtype="int64")
                self.index.remove_ids(id_array)
                for vid in old_ids:
                    self.vectors.pop(str(vid), None)

            if chunks and embeddings.size > 0:
                self._add_unlocked(chunks, embeddings)

            self.last_indexed_at = timestamp_iso
            self._save_unlocked()

    def _add_unlocked(
        self, chunks: List[Dict[str, Any]], embeddings: np.ndarray
    ) -> None:
        if len(chunks) != embeddings.shape[0]:
            raise ValueError("Chunks count must match embeddings row count.")
        dim = int(embeddings.shape[1])
        self._ensure_index_unlocked(dim)

        ids = np.arange(
            self.next_id, self.next_id + len(chunks), dtype="int64"
        )
        self.next_id += len(chunks)
        self.index.add_with_ids(embeddings.astype("float32"), ids)

        for vid, chunk in zip(ids.tolist(), chunks):
            self.vectors[str(vid)] = chunk
            m_id = chunk["meeting_id"]
            self.meeting_vector_ids.setdefault(m_id, []).append(vid)

    def has_meeting(self, meeting_id: str) -> bool:
        with self._lock:
            return len(self.meeting_vector_ids.get(meeting_id, [])) > 0

    def update_meeting_metadata(
        self, meeting_id: str, *, title: Optional[str] = None
    ) -> int:
        with self._lock:
            vids = self.meeting_vector_ids.get(meeting_id, [])
            if not vids:
                return 0
            updated = 0
            for vid in vids:
                meta = self.vectors.get(str(vid))
                if meta and title is not None:
                    meta["meeting_title"] = title
                    updated += 1
            if updated > 0:
                self._save_unlocked()
            return updated

    def search(
        self,
        query_vector: np.ndarray,
        *,
        top_k: int = 6,
        meeting_id: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        with self._lock:
            if self.index is None or self.index.ntotal == 0:
                return []

            q = query_vector.astype("float32").reshape(1, -1)
            has_filters = bool(meeting_id or date_from or date_to)
            fetch_k = (
                self.index.ntotal
                if has_filters
                else min(self.index.ntotal, max(top_k * 5, 30))
            )
            scores, ids = self.index.search(q, fetch_k)

            results: List[Dict[str, Any]] = []
            for score, vid in zip(scores[0].tolist(), ids[0].tolist()):
                if vid == -1:
                    continue
                meta = self.vectors.get(str(vid))
                if not meta:
                    continue

                if meeting_id and meta.get("meeting_id") != meeting_id:
                    continue

                m_date = meta.get("meeting_date")
                if date_from and (not m_date or m_date < date_from):
                    continue
                if date_to and (not m_date or m_date > date_to):
                    continue

                results.append({**meta, "score": float(score)})
                if len(results) >= top_k:
                    break

            return results

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "available": self.index is not None and self.index.ntotal > 0,
                "indexed_meetings": len(self.meeting_vector_ids),
                "indexed_chunks": self.index.ntotal if self.index is not None else 0,
                "last_indexed_at": self.last_indexed_at,
                "index_dir": str(self.index_dir),
            }
