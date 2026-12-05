function buildApiString(endpoint) {
    const baseUrl =
    typeof window === "undefined"
        ? process.env.API_URL
        : ""
    return `${baseUrl}/api${endpoint}`
}

async function tryGetError(response) {
    let errorMessage;
    try {
        const errorData = await response.json();

        errorMessage =
            errorData.detail ||
            errorData.message ||
            `Request failed with status ${response.status}`;
    } catch {
        errorMessage = `Request failed with status ${response.status}`;
    }

    return errorMessage
}

async function serversideGetRequest(
    endpointUri, 
    {
        cookie = null,
        revalidate = null,
    } = {}
) {
        try {
        const options = {
            method: "GET",
        };

        if (cookie) {
            options.headers = {
                cookie,
            };
        }
        else {
            options.credentials = "include";
        }

        if (revalidate !== null) {
            options.next = {
                revalidate: revalidate
            }
        }

        const response = await fetch(
            buildApiString(endpointUri),
            options
        );

        if (!response.ok) {
            throw new Error(await tryGetError(response));
        }

        return await response.json();

    } catch (error) {
        console.error("Error:", error);
    }
}

export async function fetchQuote(id, cookie=null) {
    const queryParams = new URLSearchParams({
        id: String(id),
    });

    const apiUri = `/quote?${queryParams.toString()}`;

    return await serversideGetRequest(apiUri, { cookie })
}

export async function fetchEpisode(id) {
    const queryParams = new URLSearchParams({
        id: String(id),
    });

    const apiUri = `/episode?${queryParams.toString()}`;

    return await serversideGetRequest(apiUri, { revalidate: 3600 })
}

export async function fetchQuotes(
    orderBy,
    sortOrder,
    page,
    quoteLimit,
    episodeId = null,
    cookie = null
) {
    const params = new URLSearchParams({
        order_by: orderBy,
        sort_order: sortOrder,
        page: String(page),
        size: String(quoteLimit),
    });

    if (episodeId) {
        params.append("episode_id", episodeId);
    }

    const endpointUri = `/quotes?${params.toString()}`;

    return await serversideGetRequest(endpointUri, { cookie })
}

export async function fetchEpisodes(
    orderBy,
    sortOrder,
    page,
    limit
) {
    const queryParams = new URLSearchParams({
        order_by: orderBy,
        sort_order: sortOrder,
        page: String(page),
        size: String(limit),
    });

    const endpointUri = `/episodes?${queryParams.toString()}`;

    return await serversideGetRequest(endpointUri, { revalidate: 3600 })
}

export async function searchQuotes(
    searchTerm,
    page,
    quoteLimit,
    cookie = null
) {
    const queryParams = new URLSearchParams({
        search_term: searchTerm,
        page: String(page),
        size: String(quoteLimit),
    });

    const endpointUri = `/search_quotes?${queryParams.toString()}`;

    return await serversideGetRequest(endpointUri, { cookie })
}

export async function fetchSimilarQuotes(quoteId, limit = 3, cookie = null) {
    const queryParams = new URLSearchParams({
        quote_id: String(quoteId),
        limit: String(limit),
    });

    const endpointUri = `/similar_quotes?${queryParams.toString()}`;

    return await serversideGetRequest(endpointUri, { cookie })
}

const COMMENT_LIMIT = 20

export async function fetchComments(quoteId, page = 1, cookie = null) {
    const params = new URLSearchParams({
        page: String(page),
        size: String(COMMENT_LIMIT),
    })
    const response = await fetch(buildApiString(`/quotes/${quoteId}/comments?${params}`), {
        cache: "no-store",
        ...(cookie ? { headers: { cookie } } : { credentials: "include" }),
    })
    if (!response.ok) throw new Error(await tryGetError(response))
    return await response.json()
}

export async function likeComment(quoteId, commentId) {
    const response = await fetch(buildApiString(`/quotes/${quoteId}/comments/${commentId}/like`), {
        method: "PUT",
        credentials: "include",
    })
    if (!response.ok) throw new Error(await tryGetError(response))
    return await response.json()
}

export async function deleteComment(quoteId, commentId) {
    const response = await fetch(buildApiString(`/quotes/${quoteId}/comments/${commentId}`), {
        method: "DELETE",
        credentials: "include",
    })
    if (!response.ok) throw new Error(await tryGetError(response))
}

export async function postComment(quoteId, text) {
    const response = await fetch(buildApiString(`/quotes/${quoteId}/comments`), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
    })
    if (!response.ok) {
        const message = await tryGetError(response)
        throw new Error(typeof message === "string" ? message : "Unable to post comment")
    }
    return await response.json()
}

export async function searchEpisodes(searchTerm, page, limit) {
    const queryParams = new URLSearchParams({
        search_term: searchTerm,
        page: String(page),
        size: String(limit),
    });

    const endpointUri = `/search_episodes?${queryParams.toString()}`;

    return await serversideGetRequest(endpointUri, { revalidate: 3600 })
}

export async function fetchQuotesServedCount() {
    return await serversideGetRequest("/quotes-served", { revalidate: 0 })
}

export async function fetchQuoteCount() {
    return await serversideGetRequest("/quote-count", { revalidate: 0 })
}

export async function fetchEpisodeCount() {
    return await serversideGetRequest("/episode-count", { revalidate: 0 })
}

export async function fetchLikeCount() {
    return await serversideGetRequest("/like-count", { revalidate: 0 })
}

export async function likeQuote(localQuoteId) {
    try {
        const response = await fetch(buildApiString("/like-quote" + "/" + localQuoteId), {
            method: "PUT",
            credentials: "include"
        });
        if (!response.ok) throw new Error(await tryGetError(response));

    } catch (error) {
        console.error("Error:", error);
    }
}

export async function shareQuote(localQuoteId) {
    try {
        const response = await fetch(buildApiString("/share-quote" + "/" + localQuoteId), {
            method: "PUT",
            credentials: "include"
        });
        if (!response.ok) throw new Error(await tryGetError(response));

    } catch (error) {
        console.error("Error:", error);
    }
}

export async function fetchBootstrap() {
    const endpointUri = `/bootstrap`;

    return await serversideGetRequest(endpointUri)
}