"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { deleteComment, fetchComments, likeComment, postComment } from "@/lib/api"
import { timeAgo } from "@/lib/utils"

export default function Comments({ id, quoteId, open, initialComments, onCountChange }) {
    const [page, setPage] = useState(initialComments ?? null)
    const [text, setText] = useState("")
    const [loading, setLoading] = useState(false)
    const [posting, setPosting] = useState(false)
    const [liking, setLiking] = useState([])
    const [deleting, setDeleting] = useState(null)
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
        if (!trimmed || posting || loading || deleting !== null) return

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

    async function handleLike(comment) {
        if (liking.includes(comment.id) || deleting !== null) return
        setLiking(current => [...current, comment.id])
        setError("")

        function updateLike(values) {
            setPage(current => ({
                ...current,
                items: current.items.map(item => item.id === comment.id ? { ...item, ...values } : item),
            }))
        }

        updateLike({
            liked_by_user: !comment.liked_by_user,
            likes: comment.likes + (comment.liked_by_user ? -1 : 1),
        })

        try {
            const result = await likeComment(quoteId, comment.id)
            updateLike(result)
        } catch (err) {
            updateLike({ likes: comment.likes, liked_by_user: comment.liked_by_user })
            setError(err.message || "Unable to like comment")
        } finally {
            setLiking(current => current.filter(id => id !== comment.id))
        }
    }

    async function handleDelete(commentId) {
        if (deleting !== null || loading || posting || liking.length > 0) return
        if (!window.confirm("Delete this comment?")) return
        setDeleting(commentId)
        setError("")
        try {
            await deleteComment(quoteId, commentId)
            onCountChange(count => Math.max(0, count - 1))
            setPage(null)
        } catch (err) {
            setError(err.message || "Unable to delete comment")
        } finally {
            setDeleting(null)
        }
    }

    return (
        <section id={id} hidden={!open} className="w-full border-t-2 border-black/25 py-3 text-left text-[1.65rem] leading-normal">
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
                                        <span className="text-black">{comment.author.replace(/^User /, "")}</span>
                                        {" · "}
                                        <time dateTime={timestamp} title={new Date(timestamp).toUTCString()} suppressHydrationWarning>
                                            {timeAgo(timestamp, true)}
                                        </time>
                                    </div>
                                    <p className="commentText font-normal whitespace-pre-wrap break-words">{comment.text}</p>
                                    <div className="flex items-center gap-3 mt-1">
                                        <button
                                            type="button"
                                            aria-pressed={comment.liked_by_user}
                                            aria-label={`${comment.liked_by_user ? "Unlike" : "Like"} comment (${comment.likes})`}
                                            disabled={liking.includes(comment.id) || deleting !== null}
                                            onClick={() => handleLike(comment)}
                                            className={`inline-flex items-center gap-1 text-3xl leading-none disabled:opacity-50 ${comment.liked_by_user ? "text-black" : "text-gray-700"}`}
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
                                        {comment.is_owner && (
                                            <button
                                                type="button"
                                                aria-label={deleting === comment.id ? "Deleting comment" : "Delete comment"}
                                                title={deleting === comment.id ? "Deleting comment" : "Delete comment"}
                                                disabled={deleting !== null || loading || posting || liking.length > 0}
                                                onClick={() => handleDelete(comment.id)}
                                                className="inline-flex items-center justify-center p-1 text-gray-700 disabled:opacity-50"
                                            >
                                                <svg aria-hidden="true" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6" />
                                                </svg>
                                            </button>
                                        )}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                    {page.page < page.pages && page.items.length < page.total && (
                        <button type="button" className="underline mt-2 disabled:opacity-50" disabled={loading || posting || deleting !== null} onClick={() => loadComments(page.page + 1)}>
                            {loading ? "Loading..." : "Load more"}
                        </button>
                    )}
                    <form onSubmit={handleSubmit} className="flex flex-col items-start gap-2 mt-3">
                        <label htmlFor={`${id}-text`} className="sr-only">Add a comment</label>
                        <input
                            type="text"
                            id={`${id}-text`}
                            value={text}
                            onChange={event => setText(event.target.value)}
                            maxLength={500}
                            placeholder="Add a comment..."
                            className="w-full rounded-lg border border-black/50 bg-white/70 p-2"
                        />
                        {text.length > 0 && (
                            <div className="flex w-full flex-wrap gap-2 justify-between items-center">
                                <button type="submit" disabled={loading || posting || deleting !== null || !text.trim()} className="rounded-lg border border-black/50 px-3 py-1 disabled:opacity-50">
                                    {posting ? "Posting..." : "Comment"}
                                </button>
                                <span className="text-[1.4rem] text-gray-700">{text.length}/500</span>
                            </div>
                        )}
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
