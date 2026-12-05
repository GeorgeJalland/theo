from functools import lru_cache
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path

from sqlmodel import SQLModel
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.exc import IntegrityError
from sqlalchemy import exists, and_, case, literal
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.engine import RowMapping
from sqlmodel import select, func, asc, desc, delete, update
from fastapi_pagination.ext.sqlalchemy import paginate
from fastapi_pagination import Page
from rapidfuzz import fuzz
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
from aiocache import cached

from app.models import Quote, Counter, QuoteStatus, PodcastEpisode, Like, Share, Comment, CommentLike
from app.schemas import CommentRead, QuoteRead, to_episode_base, EpisodeBaseRead, EpisodeDetailRead, to_episode_detail

BASE_DIR = Path(__file__).resolve().parent.parent
DATABASE_URL = f"sqlite+aiosqlite:///{BASE_DIR}/instance/app.db"

async_engine = create_async_engine(DATABASE_URL, echo=True, future=True)

AsyncSessionLocal = sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False
)

async def init_db():
    async with async_engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)

async def get_session():
    async with AsyncSessionLocal() as session:
        yield session

async def get_quote(session: AsyncSession, user_id: str, id: int) -> Quote:
    stmt = get_base_stmt(user_id)
    result = await session.execute(stmt.where(Quote.id == id))
    return result.mappings().first()

async def get_quotes_by_ids(session: AsyncSession, user_id: str, quote_ids: list[int]) -> list[QuoteRead]:
    stmt = get_base_stmt(user_id)
    result = await session.execute(stmt.where(Quote.id.in_(quote_ids)))
    quotes = result.mappings().all()
    return [QuoteRead(**quote) for quote in quotes]

async def quote_exists(session: AsyncSession, id: int) -> bool:
    stmt = select(
        exists().where(
            Quote.id == id,
            Quote.status == QuoteStatus.APPROVED
        )
    )

    result = await session.execute(stmt)
    return result.scalar()

async def toggle_like_quote(session: AsyncSession, user_id: str, quote_id: int):
    if user_id is None:
        raise ValueError("User ID is required to like a quote")
    
    like = Like(quote_id=quote_id, user_id=user_id)

    session.add(like)

    try:
        await session.commit()

        stmt = update(Quote).where(
            Quote.id == quote_id
        ).values(
            likes=Quote.likes + 1
        )

        await session.execute(stmt)
        await session.commit()

        return {"liked": True, "quote_id": quote_id}

    except IntegrityError:
        await session.rollback()

        stmt = delete(Like).where(
            Like.quote_id == quote_id,
            Like.user_id == user_id
        )

        await session.execute(stmt)

        stmt2 = update(Quote).where(
            Quote.id == quote_id
        ).values(
            likes=Quote.likes - 1
        )

        await session.execute(stmt2)
        await session.commit()

        return {"liked": False, "quote_id": quote_id}

async def share_quote(session: AsyncSession, user_id: str, quote_id: int) -> None:
    if user_id is None:
        raise ValueError("User ID is required to share a quote")
    
    share = Share(quote_id=quote_id, user_id=user_id)
    session.add(share)

    stmt = update(Quote).where(
        Quote.id == quote_id
    ).values(
        shares=Quote.shares + 1
    )

    await session.execute(stmt)
    await session.commit()
    
    return {
        "quote_id": quote_id,
        "shared": True
    }

def comment_author(user_id: str) -> str:
    return f"User {sha256(user_id.encode('utf-8')).hexdigest()[:16]}"

async def get_comments(session: AsyncSession, quote_id: int, user_id: str | None) -> Page[CommentRead]:
    liked_by_user = exists().where(CommentLike.comment_id == Comment.id, CommentLike.user_id == user_id)
    likes = select(func.count(CommentLike.id)).where(CommentLike.comment_id == Comment.id).correlate(Comment).scalar_subquery()
    stmt = (
        select(Comment, likes, liked_by_user)
        .where(Comment.quote_id == quote_id)
        .order_by(Comment.id.desc())
    )

    def to_comments(rows):
        return [
            CommentRead(id=comment.id, text=comment.text, created_at=comment.created_at,
                        author=comment_author(comment.user_id), likes=likes, liked_by_user=liked,
                        is_owner=user_id is not None and comment.user_id == user_id)
            for comment, likes, liked in rows
        ]

    return await paginate(session, stmt, transformer=to_comments)

async def create_comment(session: AsyncSession, quote_id: int, user_id: str, text: str):
    comment = Comment(quote_id=quote_id, user_id=user_id, text=text)
    session.add(comment)
    await session.commit()
    await session.refresh(comment)
    return CommentRead(id=comment.id, text=comment.text, created_at=comment.created_at,
                       author=comment_author(comment.user_id), likes=0, liked_by_user=False, is_owner=True)

async def delete_comment(session: AsyncSession, quote_id: int, comment_id: int, user_id: str) -> bool:
    owned_comment = select(Comment.id).where(
        Comment.id == comment_id, Comment.quote_id == quote_id, Comment.user_id == user_id
    )
    await session.execute(delete(CommentLike).where(CommentLike.comment_id.in_(owned_comment)))
    result = await session.execute(
        delete(Comment).where(
            Comment.id == comment_id, Comment.quote_id == quote_id, Comment.user_id == user_id
        ).returning(Comment.id)
    )
    deleted = result.scalar_one_or_none() is not None
    await session.commit()
    return deleted

async def toggle_comment_like(session: AsyncSession, quote_id: int, comment_id: int, user_id: str):
    result = await session.execute(
        insert(CommentLike).from_select(
            ["comment_id", "user_id"],
            select(Comment.id, literal(user_id)).where(Comment.id == comment_id, Comment.quote_id == quote_id),
        )
        .on_conflict_do_nothing(index_elements=["comment_id", "user_id"])
        .returning(CommentLike.id)
    )
    liked = result.scalar_one_or_none() is not None
    if not liked:
        result = await session.execute(
            delete(CommentLike).where(
                CommentLike.comment_id.in_(
                    select(Comment.id).where(Comment.id == comment_id, Comment.quote_id == quote_id)
                ),
                CommentLike.user_id == user_id,
            )
            .returning(CommentLike.id)
        )
        if result.scalar_one_or_none() is None:
            return None

    likes = await session.scalar(
        select(func.count(CommentLike.id)).where(CommentLike.comment_id == comment_id)
    )
    await session.commit()
    return {"likes": likes, "liked_by_user": liked}

async def increment_quotes_served(by: int) -> None:
    async with AsyncSessionLocal() as session:
        await session.execute(
            update(Counter).values(
                served=Counter.served + by
            )
        )
        await session.commit()

async def get_quotes_served_count(session: AsyncSession) -> int:
    result = await session.execute(select(Counter))
    return result.scalar()

async def get_quote_count(session: AsyncSession) -> int:
    result = await session.execute(select(func.count(Quote.id)).where(Quote.status == QuoteStatus.APPROVED))
    return result.scalar()

async def get_episode_count(session: AsyncSession) -> int:
    result = await session.execute(select(func.count(PodcastEpisode.id)))
    return result.scalar()

async def get_like_count(session: AsyncSession) -> int:
    result = await session.execute(select(func.sum(Quote.likes)).where(Quote.status == QuoteStatus.APPROVED))
    return result.scalar()

async def get_quotes(session: AsyncSession, user_id: str, order_by: str, sort_order: str, episode_id: int | None) -> Page[QuoteRead]:
    direction = asc if sort_order == "asc" else desc
    stmt = get_base_stmt(user_id)

    if episode_id is not None:
        stmt = stmt.where(Quote.episode_id == episode_id)

    if order_by == "trending":
        stmt = stmt.order_by(direction("trending_score"), direction("last_activity_at"))
    elif order_by == "new":
        stmt = stmt.order_by(direction("episode_publish_date"))
    else:
        order_column = getattr(Quote, order_by, None)
        stmt = stmt.order_by(direction(order_column))

    return await paginate(session, stmt)

async def get_all_quotes_id_and_time(session: AsyncSession) -> list[RowMapping]:
    result = await session.execute(select(Quote.id, Quote.status_updated_at).where(Quote.status == QuoteStatus.APPROVED))
    return result.mappings().all()

async def get_all_episode_id_and_time(session: AsyncSession) -> list[RowMapping]:
    result = await session.execute(select(PodcastEpisode.id, PodcastEpisode.created_at))
    return result.mappings().all()

async def keyword_search_quotes(session: AsyncSession, search_term: str) -> Page[QuoteRead]:
    return await paginate(
        session,
        get_base_stmt(None).where(Quote.text.like(f"%{search_term}%")).limit(10),
    )

MIN_SCORE = 90

@lru_cache()
def calc_fuzzy_scores(quote_texts: tuple, search_term: str):
    search_term = search_term.lower()
    return {
        qid: fuzz.partial_ratio(search_term, text.lower())
        for qid, text in quote_texts
    }

async def fuzzy_search_quotes(session: AsyncSession, user_id: str, search_term: str) -> list[QuoteRead]:
    rows = (await session.execute(get_base_stmt(user_id))).mappings().all()

    quotes = [
        QuoteRead(**row)
        for row in rows
    ]

    quote_texts = tuple((q.id, q.text) for q in quotes)
    scores = calc_fuzzy_scores(quote_texts, search_term)

    return sorted(
        (q for q in quotes if scores[q.id] >= MIN_SCORE),
        key=lambda q: scores[q.id],
        reverse=True
    )

@lru_cache
def get_episode_base_stmt():
    return (
        select(
            PodcastEpisode.id,
            PodcastEpisode.title,
            PodcastEpisode.episode_number,
            PodcastEpisode.guest_name,
            PodcastEpisode.publish_date,
            PodcastEpisode.thumbnails,
            PodcastEpisode.spotify_podcast_id
        )
        .select_from(PodcastEpisode)
        .where(PodcastEpisode.processed == True)
    )

async def get_episodes(session: AsyncSession, order_by: str, sort_order: str) -> Page[EpisodeBaseRead]:
    direction = asc if sort_order == "asc" else desc
    stmt = get_episode_base_stmt()

    order_column = getattr(PodcastEpisode, order_by, None)
    stmt = stmt.order_by(direction(order_column))

    return await paginate(
        session,
        stmt,
        transformer=lambda episodes: [to_episode_base(ep) for ep in episodes]
        )

async def get_episode(session: AsyncSession, episode_id: int) -> EpisodeDetailRead:
    episode = await session.execute(select(PodcastEpisode).where(PodcastEpisode.id == episode_id))

    return to_episode_detail(episode.scalar_one())

async def search_episodes(session: AsyncSession, search_term: str) -> Page[EpisodeBaseRead]:
    stmt = get_episode_base_stmt().where(
        PodcastEpisode.title.ilike(f"%{search_term}%"),
        PodcastEpisode.guest_name.ilike(f"%{search_term}%")        
    ).order_by(desc(PodcastEpisode.publish_date))

    return await paginate(
        session,
        stmt,
        transformer=lambda episodes: [to_episode_base(ep) for ep in episodes]
        )


def get_trending_metrics_subquery():

    now = datetime.now(timezone.utc)

    one_day_ago = now - timedelta(days=1)
    one_week_ago = now - timedelta(days=7)

    return (
        select(
            Like.quote_id,

            func.count()
            .filter(Like.created_at >= one_day_ago)
            .label("daily_likes"),

            func.count()
            .filter(Like.created_at >= one_week_ago)
            .label("weekly_likes"),

            func.max(Like.created_at)
            .label("last_like_at"),
        )
        .group_by(Like.quote_id)
        .subquery()
    )

def add_trending_metrics(stmt):

    trending_subquery = get_trending_metrics_subquery()
    comment_subquery = (
        select(
            Comment.quote_id,
            func.count().filter(Comment.created_at >= datetime.now(timezone.utc) - timedelta(days=7)).label("weekly_comments"),
            func.max(Comment.created_at).label("last_comment_at"),
        )
        .group_by(Comment.quote_id)
        .subquery()
    )
    last_like = trending_subquery.c.last_like_at
    last_comment = comment_subquery.c.last_comment_at
    last_activity = case(
        (last_like.is_(None), last_comment),
        (last_comment.is_(None), last_like),
        (last_like >= last_comment, last_like),
        else_=last_comment,
    )

    hours_since_last_activity = case(
        (
            last_activity.is_(None),
            999999,
        ),
        else_=(func.julianday("now") - func.julianday(last_activity)) * 24.0,
    )

    weekly_likes = func.coalesce(
        trending_subquery.c.weekly_likes,
        0
    )

    daily_likes = func.coalesce(
        trending_subquery.c.daily_likes,
        0
    )

    weekly_comments = func.coalesce(comment_subquery.c.weekly_comments, 0)

    # IMPORTANT: wrap whole denominator safely
    decay = func.pow(
        hours_since_last_activity + 2,
        1.5
    )

    trending_score = (
        (weekly_likes + weekly_comments) / decay
    ).label("trending_score")

    return (
        stmt
        .outerjoin(
            trending_subquery,
            trending_subquery.c.quote_id == Quote.id
        )
        .outerjoin(comment_subquery, comment_subquery.c.quote_id == Quote.id)
        .add_columns(
            daily_likes.label("daily_likes"),
            weekly_likes.label("weekly_likes"),
            last_activity.label("last_activity_at"),
            trending_score,
        )
    )

def get_base_stmt(user_id: str | None):

    liked_by_user = (
        select(Like.id)
        .where(
            Like.quote_id == Quote.id,
            Like.user_id == user_id
        )
        .exists()
    )

    stmt = (
        select(
            Quote.id,
            Quote.text,
            Quote.text_hash,
            Quote.likes,
            Quote.shares,
            select(func.count(Comment.id))
            .where(Comment.quote_id == Quote.id)
            .correlate(Quote)
            .scalar_subquery()
            .label("comment_count"),
            Quote.url,
            Quote.created_at,

            PodcastEpisode.id.label("episode_id"),
            PodcastEpisode.title.label("episode_title"),
            PodcastEpisode.publish_date.label("episode_publish_date"),

            liked_by_user.label("liked_by_user"),
        )
        .select_from(Quote)
        .outerjoin(Quote.episode)
        .where(Quote.status == QuoteStatus.APPROVED)
    )

    return add_trending_metrics(stmt)

async def get_quote_table_version(session: AsyncSession) -> str:
    result = await session.execute(
        select(func.max(Quote.status_updated_at))
        .where(Quote.status == QuoteStatus.APPROVED)
    )
    version = result.scalar()
    return version.isoformat() if version else "empty"

@cached()
async def get_quote_embeddings_map(version: str) -> dict[int, list[float]]:
    print(f"recalcating embeddings map for db version: {version}")
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(Quote.id, Quote.text_embedding).where(Quote.status == QuoteStatus.APPROVED))
        rows = result.mappings().all()

        ids = [r["id"] for r in rows] # TODO: make this dict for faster lookup
        matrix = np.array([json.loads(r["text_embedding"]) for r in rows], dtype=np.float32)
        return ids, matrix

async def get_similar_quote_ids(session: AsyncSession, quote_id: int, top_k: int = 3) -> list[QuoteRead]:
    db_version = await get_quote_table_version(session)
    ids, matrix = await get_quote_embeddings_map(db_version)

    if quote_id not in ids:
        raise ValueError("Quote not found")

    idx = ids.index(quote_id) # TODO: make this dict for faster lookup

    target_vec = matrix[idx].reshape(1, -1)

    sims = cosine_similarity(target_vec, matrix)[0]

    sims[idx] = -1

    top_indices = np.argsort(sims)[-top_k:][::-1]

    return [ids[i] for i in top_indices]
