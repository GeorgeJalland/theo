"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"

export default function LikeButton({ handleLike, userHasLikedInitial, initialLikes, initialDailyLikes }) {
    const [likes, setLikes] = useState(initialLikes || 0)
    const [userHasLiked, setUserHasLiked] = useState(userHasLikedInitial)
    const [dailyLikes, setDailyLikes] = useState(initialDailyLikes || 0)

    const _handleLike = () => {
        handleLike()

        const newLikes = userHasLiked ? likes - 1 : likes + 1
        setLikes(newLikes)
        setDailyLikes(userHasLiked? dailyLikes -1 : dailyLikes + 1)
        setUserHasLiked(!userHasLiked)
    }

    return (
    <>
        <button
            type="button"
            className="likesOverlay shrink-0 z-10 pl-4 pr-3 rounded-l-2xl"
            onClick={_handleLike}
            aria-label={`Like quote (${likes} ${likes === 1 ? "like" : "likes"})`}
            aria-pressed={!!userHasLiked}
        >
            <Image
                priority
                alt=""
                width={64}
                height={64}
                src="/images/like-button.png"
                className={`likeButton ${userHasLiked ? "quoteLiked" : ""}`}
            />
            <span className={`text-4xl ${userHasLiked ? "text-black" : ""}`}>
                {likes}
            </span>
            {dailyLikes > 0 && (
                <span title="Daily likes" className="text-green-500 tracking-tight">
                    ▴{dailyLikes}
                </span>
            )}
        </button>
    </>
    )

}