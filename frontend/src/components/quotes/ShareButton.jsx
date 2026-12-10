"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"

export default function ShareButton({ handleShare, initialShares}) {
    const [shares, setShares] = useState(initialShares || 0)

    async function _handleShare() {
        handleShare()

        setShares(prev => prev + 1)
    }

    return (
    <>
        <button
            type="button"
            className="share shrink-0 px-3"
            onClick={_handleShare}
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