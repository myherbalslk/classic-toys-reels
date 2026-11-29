// One-time: turn a short Facebook user token into a Page token that does not expire.
// Usage: node scripts/facebook-token.mjs <APP_ID> <APP_SECRET> <SHORT_USER_TOKEN>
// Get the short token in Graph API Explorer (developers.facebook.com/tools/explorer) with your app selected and
// these permissions: pages_show_list, pages_read_engagement, pages_manage_posts, read_insights, publish_video.
// Prints every Page you manage with its ID and token -> GitHub secrets FB_PAGE_ID and FB_PAGE_TOKEN.
const [, , appId, appSecret, short] = process.argv;
if (!short) { console.log('Usage: node scripts/facebook-token.mjs <APP_ID> <APP_SECRET> <SHORT_USER_TOKEN>'); process.exit(1); }
const V = process.env.FB_GRAPH_VERSION || 'v23.0';
const get = async u => { const j = await (await fetch(u)).json(); if (j.error) throw new Error(JSON.stringify(j.error)); return j; };
const long = await get(`https://graph.facebook.com/${V}/oauth/access_token?` + new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: short }));
const pages = await get(`https://graph.facebook.com/${V}/me/accounts?fields=id,name,access_token&access_token=${long.access_token}`);
if (!pages.data?.length) console.log('No Pages found. Make sure you chose your Page when giving permissions.');
for (const p of pages.data || []) console.log(`\nPage: ${p.name}\nFB_PAGE_ID = ${p.id}\nFB_PAGE_TOKEN = ${p.access_token}\n`);
