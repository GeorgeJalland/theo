"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"

export default function ShareButton({ handleShare, initialShares}) {
    const [shares, setShares] = useState(initialShares || 0)
    const [sharing, setSharing] = useState(false)

    async function _handleShare() {
        setSharing(true)
        try {
            await handleShare()
            setShares(prev => prev + 1)
        } catch (err) {
            if (err.name !== "AbortError") {
                console.error("Could not share or record share:", err)
            }
        } finally {
            setSharing(false)
        }
    }

    return (
    <>
        <button
            type="button"
            className="share shrink-0 px-3"
            onClick={_handleShare}
            disabled={sharing}
            aria-label={`Share quote (${shares} ${shares === 1 ? "share" : "shares"})`}
        >
            <Image
                alt=""
                src="/images/share3.png"
                className="shareButton"
                width={64}
                height={64}
                priority
            />
            <span className="text-4xl">
                {shares}
            </span>
        </button>
    </>
    )

}