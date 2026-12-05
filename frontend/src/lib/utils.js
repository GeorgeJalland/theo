export function getAnimationTypeFromCount(count, options) {
    // This checks to see if count is multiple of powers of 10 and returns corresponding animation options
    for (let i = 0; i < options.length; i++) {
        if (count % 10 ** (i + 1) != 0) return options[i - 1];
    }
    return options[options.length - 1]
}

export function timeAgo(dateString, includeShortUnits = false) {
    if (dateString == null) {
        return "?d"
    }

    const now = new Date();
    const date = new Date(dateString);

    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (includeShortUnits && diffDays <= 0) {
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        if (hours > 0) return `${hours}hr${hours === 1 ? "" : "s"}`;
        const minutes = Math.max(0, Math.floor(diffMs / (1000 * 60)));
        return `${minutes}min${minutes === 1 ? "" : "s"}`;
    }

    if (diffDays <= 0) return "0d";

    return `${diffDays}d`;
}

export function isLessThanXWeeksOld(date, weeks) {
    const X_WEEKS = 7 * 24 * 60 * 60 * 1000 * weeks;

    const now = Date.now();
    const inputTime = new Date(date).getTime();

    return now - inputTime < X_WEEKS;
};

export function buildPageMeta({ title, description, path }) {
    const url = `https://theo-von.com${path}`;

    return {
        title,
        description,

        alternates: {
            canonical: url,
        },

        openGraph: {
            title: `${title} | Theo Von Quotes`,
            description,
            url,
            type: "website",
        },

        twitter: {
            card: "summary",
            title: `${title} | Theo Von Quotes`,
            description,
        },
    };
};