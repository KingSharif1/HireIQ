/**
 * Product surface flags. v1 nav is Today + Applications + Profile + Resume Builder.
 * Scout and Referrals menu items, the add-job board card, and the job-detail
 * hosted auto-apply button stay hidden unless NEXT_PUBLIC_V2_SURFACES=1 at build time.
 *
 * Today (`/dashboard`) renders those same pieces for the signed-in user without
 * this flag: lead approval, referral drafts, board import, and per-job auto-apply.
 * Do not set the flag in Vercel from application code. The Scout and Referrals
 * routes themselves are linked from Today and no longer redirect when the flag is off.
 */
export const V2_SURFACES_ENABLED = process.env.NEXT_PUBLIC_V2_SURFACES === '1'
