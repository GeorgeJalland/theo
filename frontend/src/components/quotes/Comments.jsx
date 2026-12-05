"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { fetchComments, likeComment, postComment } from "@/lib/api"
import { timeAgo } from "@/lib/utils"

export default function Comments({ id, quoteId, open, initialComments, onCountChange }) {
    const [page, setPage] = useState(initialComments ?? null)
    const [text, setText] = useState("")
    const [loading, setLoading] = useState(false)
    const [posting, setPosting] = useState(false)
    const [liking, setLiking] = useState([])
    const [error, setError] = useState("")
    const [attempt, setAttempt] = useState(0)

    async function loadComments(nextPage) {
        setLoading(true)
        setError("")
        try {
            const result = await fetchComments(quoteId, nextPage)
            setPage(current => {
                const seen = new Set(current.items.map(comment => comment.id))
                return { ...result, items: [...current.items, ...result.items.filter(comment => !seen.has(comment.id))] }
            })
            onCountChange(result.total)
        } catch (err) {
            setError(err.message || "Unable to load comments")
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (open && page === null) {
            let active = true
            fetchComments(quoteId).then(result => {
                if (!active) return
                setPage(result)
                onCountChange(result.total)
                setError("")
            }).catch(err => {
                if (active) setError(err.message || "Unable to load comments")
            })
            return () => { active = false }
        }
    }, [open, page, quoteId, onCountChange, attempt])

    async function handleSubmit(event) {
        event.preventDefault()
        const trimmed = text.trim()
        if (!trimmed || posting) return

        setPosting(true)
        setError("")
        try {
            const comment = await postComment(quoteId, trimmed)
            setPage(current => ({ ...current, items: [comment, ...current.items], total: current.total + 1 }))
            onCountChange(count => count + 1)
            setText("")
        } catch (err) {
            setError(err.message || "Unable to post comment")
        } finally {
            setPosting(false)
        }
    }

    async function handleLike(commentId) {
        if (liking.includes(commentId)) return
        setLiking(current => [...current, commentId])
        setError("")
        try {
            const result = await likeComment(quoteId, commentId)
            setPage(current => ({
                ...current,
                items: current.items.map(comment => comment.id === commentId ? { ...comment, ...result } : comment),
            }))
        } catch (err) {
            setError(err.message || "Unable to like comment")
        } finally {
            setLiking(current => current.filter(id => id !== commentId))
        }
    }

    return (
        <section id={id} hidden={!open} className="w-full border-t border-black/30 py-3 text-left text-[1.65rem] leading-normal">
            <h3 className="text-[2rem] leading-tight mb-2">Comments</h3>
            {page && (
                <>
                    {page.items.length === 0 && <p className="text-gray-700">Be the first to comment.</p>}
                    <ul className="space-y-3">
                        {page.items.map(comment => {
                            const timestamp = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(comment.created_at)
                                ? comment.created_at
                                : `${comment.created_at}Z`
                            return (
                                <li key={comment.id} className="border-l-2 border-black/25 pl-3">
                                    <div className="text-gray-700">
                                        <strong className="text-black">{comment.author.replace(/^User /, "")}</strong>
                                        {" · "}
                                        <time dateTime={timestamp} title={new Date(timestamp).toUTCString()} suppressHydrationWarning>
                                            {timeAgo(timestamp, true)}
                                        </time>
                                    </div>
                                    <p className="font-sans whitespace-pre-wrap break-words">{comment.text}</p>
                                    <button
                                        type="button"
                                        aria-pressed={comment.liked_by_user}
                                        aria-label={`${comment.liked_by_user ? "Unlike" : "Like"} comment (${comment.likes})`}
                                        disabled={liking.includes(comment.id)}
                                        onClick={() => handleLike(comment.id)}
                                        className={`inline-flex items-center gap-1 mt-1 text-3xl leading-none disabled:opacity-50 ${comment.liked_by_user ? "text-black" : "text-gray-700"}`}
                                    >
                                        <Image
                                            alt=""
                                            width={64}
                                            height={64}
                                            src="/images/like-button.png"
                                            className={`likeButton commentLikeButton ${comment.liked_by_user ? "quoteLiked" : ""}`}
                                        />
                                        <span>{comment.likes}</span>
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                    {page.page < page.pages && page.items.length < page.total && (
                        <button type="button" className="underline mt-2 disabled:opacity-50" disabled={loading || posting} onClick={() => loadComments(page.page + 1)}>
                            {loading ? "Loading..." : "Load more"}
                        </button>
                    )}
                    <form onSubmit={handleSubmit} className="flex flex-col items-start gap-2 mt-3">
                        <label htmlFor={`${id}-text`}>Add a comment</label>
                        <input
                            type="text"
                            id={`${id}-text`}
                            value={text}
                            onChange={event => setText(event.target.value)}
                            maxLength={500}
                            placeholder="Share your thoughts..."
                            className="w-full rounded-lg border border-black/50 bg-white/70 p-2"
                        />
                        <div className="flex w-full flex-wrap gap-2 justify-between items-center">
                            <button type="submit" disabled={loading || posting || !text.trim()} className="rounded-lg border border-black/50 px-3 py-1 disabled:opacity-50">
                                {posting ? "Posting..." : "Post comment"}
                            </button>
                            <span className="text-[1.4rem] text-gray-700">{text.length}/500</span>
                        </div>
                    </form>
                </>
            )}
            {!page && !error && <p>Loading comments...</p>}
            {error && (
                <div role="alert" className="text-red-700 mt-2">
                    {error}
                    {!page && <button type="button" className="underline ml-2" onClick={() => { setError(""); setAttempt(value => value + 1) }}>Retry</button>}
                </div>
            )}
        </section>
    )
}
