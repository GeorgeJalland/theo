"use client"

import { useEffect, useState } from "react"
import { fetchComments, postComment } from "@/lib/api"

export default function Comments({ id, quoteId, open, initialComments, onCountChange }) {
    const [page, setPage] = useState(initialComments ?? null)
    const [text, setText] = useState("")
    const [loading, setLoading] = useState(false)
    const [posting, setPosting] = useState(false)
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

    return (
        <section id={id} hidden={!open} className="w-full border-t border-black/30 py-3 text-left">
            <h3 className="text-3xl mb-2">Comments</h3>
            {page && (
                <>
                    {page.items.length === 0 && <p className="text-2xl text-gray-700">Be the first to comment.</p>}
                    <ul className="space-y-3">
                        {page.items.map(comment => (
                            <li key={comment.id} className="border-b border-black/20 pb-2">
                                <div className="text-2xl text-gray-700">
                                    Anonymous · <time dateTime={comment.created_at}>{comment.created_at.slice(0, 10)}</time>
                                </div>
                                <p className="font-sans text-2xl whitespace-pre-wrap break-words">{comment.text}</p>
                            </li>
                        ))}
                    </ul>
                    {page.page < page.pages && page.items.length < page.total && (
                        <button type="button" className="text-2xl underline mt-2 disabled:opacity-50" disabled={loading || posting} onClick={() => loadComments(page.page + 1)}>
                            {loading ? "Loading..." : "Load more"}
                        </button>
                    )}
                    <form onSubmit={handleSubmit} className="flex flex-col items-start gap-2 mt-3">
                        <label htmlFor={`${id}-text`} className="text-2xl">Add a comment</label>
                        <textarea
                            id={`${id}-text`}
                            value={text}
                            onChange={event => setText(event.target.value)}
                            maxLength={500}
                            rows={3}
                            placeholder="Share your thoughts..."
                            className="w-full rounded-lg border border-black/50 bg-white/70 p-2 font-sans text-2xl"
                        />
                        <div className="flex w-full justify-between items-center">
                            <button type="submit" disabled={loading || posting || !text.trim()} className="rounded-lg border border-black/50 px-3 py-1 text-2xl disabled:opacity-50">
                                {posting ? "Posting..." : "Post comment"}
                            </button>
                            <span className="text-xl text-gray-700">{text.length}/500 · Posted anonymously</span>
                        </div>
                    </form>
                </>
            )}
            {!page && !error && <p className="text-2xl">Loading comments...</p>}
            {error && (
                <div role="alert" className="text-2xl text-red-700 mt-2">
                    {error}
                    {!page && <button type="button" className="underline ml-2" onClick={() => { setError(""); setAttempt(value => value + 1) }}>Retry</button>}
                </div>
            )}
        </section>
    )
}
