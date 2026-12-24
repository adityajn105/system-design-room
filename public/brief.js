import {lastThought} from './pacing.js'
// Illustrative product constraints for mock interviews, fixed at round creation.
// Topic, scope, demand per day, new records per day, p99 ms, primary risk.
const system=[
 ['A distributed rate limiter','Enforce per-tenant request limits across regions.','10 billion checks','100 thousand rule changes',5,'global quota accuracy during partitions'],
 ['A URL shortener','Support creation, optional custom slugs, redirects and per-link click counts by country. Exclude profiles and dashboards.','1 billion redirects','10 million new short URLs',100,'hot redirects, cache failure and unique slug ownership'],
 ['A messaging app','Support one-to-one and small group messages, including offline delivery.','2 billion message reads','500 million messages',200,'delivery ordering and reconnects'],
 ['A ticket reservation service','Support discovery, temporary holds and purchase.','50 million seat lookups','1 million bookings',300,'concurrent reservations and expired holds'],
 ['A social timeline','Support posts, follows and a chronological feed.','500 million feed loads','20 million posts',200,'celebrity fan-out and read freshness'],
 ['A payment system','Accept payments and refunds with a durable transaction history.','100 million status lookups','20 million payments',500,'duplicate charges, reconciliation and ledger integrity'],
 ['A video streaming service','Support uploads and on-demand playback.','100 million playback starts','200 thousand uploads',1500,'startup latency and regional bandwidth'],
 ['A collaborative document editor','Support concurrent text edits and version history.','10 million document opens','1 billion edits',150,'convergence and offline edits'],
 ['A web crawler','Crawl public pages and revisit changing content.','100 million fetches','20 million new pages',3000,'frontier scheduling, duplicate detection and host limits'],
 ['A webhook delivery system','Deliver subscribed events with retries and delivery history.','100 million delivery attempts','75 million events',1000,'duplicate events and slow subscribers'],
 ['A calendar service','Create meetings, check availability and send invitations.','50 million calendar reads','5 million event changes',250,'conflicting changes and recurrences'],
 ['A coding judge','Support submissions, test execution and result lookup.','10 million result reads','1 million submissions',200,'execution isolation and fair scheduling'],
 ['An online auction','Accept bids until a deadline and determine one winner.','100 million listing views','5 million bids',200,'ordering concurrent bids at close'],
 ['A stock trading app','Support quotes and order submission, with an external execution venue.','1 billion quote reads','10 million orders',100,'order retries and stale quotes'],
 ['A food delivery service','Place and track orders and assign couriers.','80 million tracking reads','2 million orders',300,'concurrent assignment and location freshness'],
 ['A dating app','Browse profiles, like and create mutual matches.','300 million profile views','30 million likes',250,'match correctness and geographic filtering']
]
// Topic, product outcome, observable outcome, volume per day, p99 ms, primary risk.
const ml=[
 ['News feed ranking','Increase meaningful interactions without increasing hides.','Impressions, dwell, comments and hides arrive within 24 hours.',500,200,'exposure bias, online impact and feature freshness'],
 ['Video recommendations','Improve satisfied viewing and retention.','Watch time, skips and survey responses arrive within seven days.',300,150,'selection bias and feedback loops'],
 ['Payment fraud detection','Reduce fraud losses while limiting legitimate declines.','Disputes and chargebacks can take 60 days to mature.',20,80,'delayed labels, imbalance and decision costs'],
 ['Search ranking','Help users find relevant results faster.','Clicks, reformulations and relevance judgments are available.',200,150,'position bias and query drift'],
 ['A restaurant recommender','Increase completed orders among available restaurants.','Orders, cancellations and impressions arrive within one day.',15,200,'availability, location and cold start'],
 ['An enterprise RAG assistant','Answer employee questions accurately with authorized sources.','Human relevance and groundedness judgments arrive weekly.',1,1500,'document permissions, retrieval recall and groundedness'],
 ['Music recommendations','Improve repeat listening while preserving discovery.','Skips, saves and repeat plays are available over seven days.',200,180,'exposure bias and catalog diversity'],
 ['ETA prediction','Reduce arrival-time errors and misleading estimates.','Actual arrival times become available when trips finish.',30,100,'censored trips and geographic drift'],
 ['Harmful content detection','Reduce harmful exposure while limiting incorrect removals.','Moderator decisions and appeals arrive over 14 days.',100,150,'disagreement, drift and safe thresholds'],
 ['Ad click prediction','Improve calibrated click estimates without degrading user experience.','Impressions and clicks are logged with a one-day attribution window.',2000,50,'calibration, selection bias and delayed feedback'],
 ['People you may know','Increase accepted connections without increasing spam.','Invites, acceptances and blocks mature over 14 days.',50,200,'graph leakage and privacy'],
 ['Push notification ranking','Increase useful visits without driving opt-outs.','Opens, visits and opt-outs mature over seven days.',50,200,'incrementality and fatigue'],
 ['Visual search','Retrieve relevant products from a photo.','Human similarity labels, clicks and purchases are available.',10,350,'retrieval quality and index freshness'],
 ['Similar listings','Show relevant alternatives to an item.','Item views, saves and purchases mature over seven days.',60,180,'cold start and biased negatives'],
 ['A conversational AI service','Improve successful task completion while maintaining safety.','User ratings and sampled human evaluations arrive weekly.',5,1200,'evaluation quality, safety and inference cost'],
 ['Search autocomplete','Help users complete intended queries with fewer keystrokes.','Suggestion displays, selections and final queries are logged.',500,50,'prefix latency, safety and popularity bias']
]
export const topics={system:system.map(x=>x[0]),ml:ml.map(x=>x[0])}
export function makeBrief(track,title){
 const learning=track==='ml'
 const row=(learning?ml:system).find(x=>x[0]===title)
 const [,scope,volume,writes,ms,risk]=row||(learning?
  [title,'Improve successful outcomes while controlling errors.','Logged inputs and eventual outcomes are available after seven days.',10,200,'label quality, real-world evaluation and serving reliability']:
  [title,'Focus on the primary user journey and its reliability.','100 million reads','10 million writes',200,'consistency, scale and recovery'])
 const short=title==='A URL shortener',financial=/payment|trading/i.test(title)
 const facts={
  scope,users:short?'Assume 100 million daily active users.':learning?'Assume 5 million daily active users.':'Assume 10 million daily active users.',
  reads:'Plan for '+(learning?writes+' million predictions':volume)+' per day.',
  peak:'Peak traffic is three times the daily average.',
  latency:'Target p99 under '+ms+' milliseconds for '+(short?'redirects':learning?(/RAG|conversational/i.test(title)?'the first token':'the full online prediction path'):'the primary interactive operation')+'.',
  availability:'Target '+(short||financial?'99.99':'99.9')+'% monthly availability.',
  geography:'Serve North America and Europe, with most traffic in North America.',
  retention:short?'Links remain valid indefinitely unless deleted by the creator.':learning?'Twelve months of historical data are available.':'Retain primary records for five years unless deleted.',
  consistency:short?'New links must work immediately. Analytics may lag by a day.':learning?'Features can lag by up to five minutes.':financial?'Confirmed transactions must be durable and immediately visible.':'Confirmed changes must be visible to their author. Other reads can lag briefly.'
 }
 if(learning)Object.assign(facts,{labels:volume,refresh:'Daily model releases are available, with an emergency rollback path.',budget:'Keep serving cost within the existing production budget.'})
 else facts.writes='Plan for '+writes+' per day.'
 if(title==='A ticket reservation service')Object.assign(facts,{
  concurrent:'Plan for up to 10 million concurrent visitors during a major on-sale for 50,000 seats.',
  onSale:'For a major sale, assume 10 million visitors arrive over five minutes for 50,000 seats.',
  hold:'Hold selected seats for ten minutes while the buyer checks out.',
  seatMap:'The seat map may lag by a second or two. A seat must never be sold twice.',
  latency:'Target p99 below 300 milliseconds for a hold after admission.',
  peak:'Ordinary peak traffic is three times average. Treat a major on-sale separately.',
  events:'Assume 100 active events with about 10,000 seats each, and larger shows with 50,000 seats.'
 })
 return {facts,risk}
}

const requests=[
 ['labels',/\b(labels?|ground truth|chargebacks?|outcomes?|annotation|training data)\b/],
 ['refresh',/\b(retrain\w*|refresh the model|model releases?)\b/],
 ['availability',/\b(availability|uptime|nines)\b/],
 ['latency',/\b(latency|response time|p9[59]|time to first token)\b/],
 ['consistency',/\b(consistency|freshness|staleness|stale|lag)\b/],
 ['retention',/\b(retain|retention|expire|expiration|ttl|how long.*(?:valid|store|keep)|historical data)\b/],
 ['geography',/\b(regions?|geograph\w*|countries|markets?|global|locations?)\b/],
 ['users',/\b(users?|dau|people)\b/],
 ['peak',/\b(peak|burst\w*)\b/],
 ['reads',/\b(reads?|redirects?|requests?|traffic|predictions?|impressions?|inferences?|queries|qps|rps|throughput|volume)\b/],
 ['writes',/\b(writes?|new (?:short )?(?:links?|urls?)|submissions?|creations?|rights per day)\b/],
 ['budget',/\b(budget|cost limit)\b/]
]
// Only use the shortcut for clear requests for a scenario fact. Ambiguous
// questions, proposals and calculation checks go through the interviewer.
export function lookup(brief,text){
 if(!brief?.facts)return ''
 const q=lastThought(text),f=brief.facts
 if(/\b(why|trade.?off|calculate|estimate|design choice|is that|sound right|when (?:do|should) (?:we|i) (?:use|build|choose)|what if|what happens|should i (use|choose)|get from|arrive late|failure|per second|qps|rps|ratio|cache ttl|cache expiration|feature store|model choice|how would)\b/.test(q))return ''
 if(f.onSale){
  if(/\b(hold|holds|reserved?|reservation|lock)\b/.test(q)&&/\b(how long|duration|ttl|expire|expiration|timeout)\b/.test(q))return f.hold
  if(/\b(seats? availability|availability (?:of|for).*seat|seat map.*(?:stale|fresh|lag|consisten)|(?:fresh|stale).*seat map)\b/.test(q))return f.seatMap
  if(/\b(?:users?|visitors?|people|concurrency)\b/.test(q)&&/\b(?:at a time|at the same time|simultaneous\w*|concurren\w*|at once)\b/.test(q))return f.concurrent
  if(/\b(how many|what|how much|peak)\b/.test(q)&&/\b(users?|people|visitors?|traffic|concurrency)\b/.test(q)&&/\b(at a time|simultaneous\w*|concurren\w*|at once|peak|popular|single event|on sale|launch)\b/.test(q))return f.onSale
  if(/how many (?:active |concurrent )?events\b|how many (?:seats|seeds) (?:per|in each) event/.test(q)&&!/per (day|month|year)/.test(q))return f.events
  if(/\b(?:seats?|tickets?|holds?|bookings?|reservations?)\b/.test(q)&&!/\b(?:latency|p99|p95|lookups?|reads?|writes?)\b/.test(q))return ''
 }
 // Do not substitute an aggregate for a per-user limit or a concurrency target.
 if(/\b(?:simultaneously|at (?:a|the same) time|at once|concurren\w*|per (?:user|customer|account)|each user)\b/.test(q))return ''
 if(!/\b(how many|how much|what(?:'s| is| are)?|how long|where|when (?:will|are|is|can|do|should)|which|do we (need|have)|can you (give|tell)|are we (expecting|targeting))\b/.test(q)&&!/^(?:p9[59] )?(?:latency|availability|throughput|traffic|retention)(?: target| requirement| budget)?$/.test(q))return ''
 const keys=requests.filter(([k,re])=>brief.facts[k]&&re.test(q)).map(([k])=>k)
 if(keys.length>1&&keys.includes('users')&&!/how many (?:daily |active )*users/.test(q))keys.splice(keys.indexOf('users'),1)
 if(keys.includes('reads')&&keys.includes('latency')&&!/how many|traffic|volume|throughput|peak/.test(q))keys.splice(keys.indexOf('reads'),1)
 if(keys.includes('peak')&&!keys.includes('reads')&&!keys.includes('writes'))keys.push('reads')
 if(!keys.length||keys.length>3)return ''
 return keys.map(k=>brief.facts[k]).join(' ')
}
