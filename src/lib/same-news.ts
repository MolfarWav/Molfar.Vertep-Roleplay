/** "Same news, different reaction" (#404): the plugin asks at most this many members
 *  (plugins/profile NEWS_MAX_MEMBERS; a test keeps the two equal). */
export const NEWS_MAX_MEMBERS = 12

export interface NewsReply { id: string; name: string; text?: string; error?: string }

/** How many model calls one try costs: one per unmuted member, capped. */
export const newsCalls = (activeMembers: number) => Math.min(Math.max(0, activeMembers), NEWS_MAX_MEMBERS)
