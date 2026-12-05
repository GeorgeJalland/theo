import asyncio
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel import SQLModel

from app import db
from app.main import app
from app.models import Comment, Quote, QuoteStatus


class CommentApiTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        database = Path(self.directory.name) / "comments.db"
        self.engine = create_async_engine(f"sqlite+aiosqlite:///{database}")
        self.sessions = sessionmaker(self.engine, class_=AsyncSession, expire_on_commit=False)

        async def seed():
            async with self.engine.begin() as conn:
                await conn.run_sync(SQLModel.metadata.create_all)
            async with self.sessions() as session:
                session.add_all([
                    Quote(id=1, text="A quote", text_hash="one", source_type="test", status=QuoteStatus.APPROVED),
                    Quote(id=2, text="Rejected quote", text_hash="two", source_type="test", status=QuoteStatus.REJECTED),
                    Quote(id=3, text="Another quote", text_hash="three", source_type="test", status=QuoteStatus.APPROVED),
                ])
                await session.commit()

        asyncio.run(seed())

        async def test_session():
            async with self.sessions() as session:
                yield session

        app.dependency_overrides[db.get_session] = test_session
        self.counter_patch = patch.object(db, "increment_quotes_served", new_callable=AsyncMock)
        self.counter_patch.start()
        self.init_patch = patch.object(db, "init_db", new_callable=AsyncMock)
        self.init_patch.start()
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        self.counter_patch.stop()
        self.init_patch.stop()
        app.dependency_overrides.pop(db.get_session, None)
        asyncio.run(self.engine.dispose())
        self.directory.cleanup()

    def test_post_and_read_comments_and_counts(self):
        self.assertEqual(self.client.post("/api/quotes/1/comments", json={"text": "Hi"}).status_code, 401)
        response = self.client.post(
            "/api/quotes/1/comments", json={"text": "  Nice quote!  "}, cookies={"qid": "private-user-id"}
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["text"], "Nice quote!")
        self.assertNotIn("user_id", response.json())

        page = self.client.get("/api/quotes/1/comments").json()
        self.assertEqual(page["total"], 1)
        self.assertEqual(page["items"][0]["text"], "Nice quote!")
        self.assertNotIn("user_id", page["items"][0])
        self.assertEqual(self.client.get("/api/quote?id=1").json()["comment_count"], 1)
        quotes = self.client.get("/api/quotes?order_by=likes").json()["items"]
        self.assertEqual({quote["id"]: quote["comment_count"] for quote in quotes}, {1: 1, 3: 0})
        results = self.client.get("/api/search_quotes?search_term=quote").json()["items"]
        self.assertEqual({quote["id"]: quote["comment_count"] for quote in results}, {1: 1, 3: 0})

    def test_validation_and_unavailable_quotes(self):
        for text in ("", "   ", "x" * 501):
            self.assertEqual(
                self.client.post("/api/quotes/1/comments", json={"text": text}, cookies={"qid": "user"}).status_code,
                422,
            )
        for quote_id in (2, 999):
            self.assertEqual(self.client.get(f"/api/quotes/{quote_id}/comments").status_code, 404)
            self.assertEqual(
                self.client.post(f"/api/quotes/{quote_id}/comments", json={"text": "Hi"}, cookies={"qid": "user"}).status_code,
                404,
            )

    def test_cursor_pagination_is_scoped_to_quote(self):
        async def seed_comments():
            async with self.sessions() as session:
                session.add_all([Comment(quote_id=1, user_id="user", text=str(i)) for i in range(21)])
                session.add(Comment(quote_id=2, user_id="user", text="other quote"))
                await session.commit()

        asyncio.run(seed_comments())
        first = self.client.get("/api/quotes/1/comments").json()
        self.assertEqual(first["total"], 21)
        self.assertEqual(len(first["items"]), 20)
        second = self.client.get(f"/api/quotes/1/comments?before_id={first['next_cursor']}").json()
        self.assertEqual(len(second["items"]), 1)
        self.assertIsNone(second["next_cursor"])
        self.assertNotIn(second["items"][0]["id"], [item["id"] for item in first["items"]])


if __name__ == "__main__":
    unittest.main()
