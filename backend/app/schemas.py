from typing import Annotated, Optional, List
from datetime import datetime

from pydantic import BaseModel, ConfigDict, StringConstraints, computed_field

from app.models import PodcastEpisode

class QuoteRead(BaseModel):
    id: int
    text: str
    text_hash: str
    likes: int
    shares: int
    comment_count: int
    url: Optional[str] = None
    created_at: datetime
    episode_id: Optional[int]
    episode_title: Optional[str] = None
    episode_publish_date: Optional[datetime] = None
    liked_by_user: bool
    daily_likes: int
    weekly_likes: int
    trending_score: float

class CommentCreate(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]

class CommentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    text: str
    created_at: datetime
    author: str
    likes: int
    liked_by_user: bool
    is_owner: bool

class CommentLikeRead(BaseModel):
    likes: int
    liked_by_user: bool

spotify_url_template = "https://open.spotify.com/episode/{episode_id}"
youtube_url_template = "https://youtube.com/watch?v={video_id}"

class EpisodeBaseRead(BaseModel):
    id: int
    title: str
    episode_number: Optional[int] = None
    guest_name: Optional[str] = None
    publish_date: datetime
    thumbnails: Optional[str]
    spotify_url: str

def to_episode_base(episode: PodcastEpisode) -> EpisodeBaseRead:
    return EpisodeBaseRead(
        id=episode.id,
        title=episode.title,
        episode_number=episode.episode_number,
        guest_name=episode.guest_name,
        publish_date=episode.publish_date,
        thumbnails=episode.thumbnails,
        spotify_url=spotify_url_template.format(episode_id=episode.spotify_podcast_id)
    )

class EpisodeListItemRead(EpisodeBaseRead):
    pass

class EpisodeDetailRead(EpisodeBaseRead):
    description: str
    youtube_url: str

def to_episode_detail(episode: PodcastEpisode) -> EpisodeDetailRead:
    base = to_episode_base(episode)

    return EpisodeDetailRead(
        **base.model_dump(),
        description=episode.description,
        youtube_url=youtube_url_template.format(video_id=episode.youtube_video_id)
    )
