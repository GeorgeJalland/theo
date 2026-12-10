"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"

import LikeButton from "./LikeButton"
import ShareButton from "./ShareButton"
import Reference from "./Reference"

export default function MetaContainer({ quote, index, handleLike, handleShare, commentsOpen, commentCount, onToggleComments, commentsId }) {
    const isUrlSpotify = quote.url.includes("spotify")

    return (
        <div className="flex justify-between items-center w-full text-gray-700 pb-2 gap-4 text-3xl z-10">
            <div className="quoteActions flex border md:border-2 border-black/50 bg-white/30 rounded-2xl shrink-0">
                <LikeButton
                handleLike={handleLike}
                userHasLikedInitial={quote.liked_by_user}
                initialLikes={quote.likes}
                initialDailyLikes={quote.daily_likes}
                />
                <div className="w-px h-8 bg-black/50 self-center" />
                <ShareButton
                handleShare={handleShare}
                initialShares={quote.shares}
                />
                <div className="w-px h-8 bg-black/50 self-center" />
                <button
                    type="button"
                    className="commentAction flex items-center justify-center gap-1 shrink-0 pl-3 pr-4 rounded-r-2xl"
                    onClick={onToggleComments}
                    aria-label={`Comments (${commentCount})`}
                    aria-expanded={commentsOpen}
                    aria-controls={commentsId}
                >
                    <svg aria-hidden="true" className="w-8 h-8 text-gray-500 transition-colors duration-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H6l-3 2v-5a8.5 8.5 0 1 1 18-5.5Z" />
                    </svg>
                    <span className="text-4xl">{commentCount}</span>
                </button>
            </div>
            <div className="flex justify-end items-center gap-3 flex-1 min-w-0">
                {isUrlSpotify ? (
                    <>
                        <Link href={quote.url} target="_blank" rel="noopener noreferrer" title="open spotify clip" className="flex-none">
                            <Image height={64} width={64} src="/images/spotify_logo.png" alt="spotify logo"className="w-7 h-7 block"/>
                        </Link>
                        <Link href={"/episode/"+quote.episode_id} className="truncate min-w-0" title={quote.episode_title}>{quote.episode_title}</Link>
                    </>
                ) :  <Reference
                    url={quote.url}
                />}
            </div>
        </div>
    )
}