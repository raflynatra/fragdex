/** The cookie that remembers a dismissed not-linked banner: per Squad and User, so one account's dismissal isn't another's. */
export const linkBannerCookieName = (squadId: number, userId: string) => `link-banner-dismissed-${squadId}-${userId}`
