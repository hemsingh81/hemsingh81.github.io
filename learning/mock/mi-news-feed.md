---
title: Design a news feed with notifications
topic: System design
level: Senior
minutes: 25
interviewer: Amit
role: Senior backend developer
read: sd-case-news-feed, sc-s3-c1, sc-s3-c3, sc-s3-c5
summary: How a post reaches its followers, what a star with millions of followers changes, and why pushes come late.
---

## Intro

Hi, I am Amit, a senior backend developer. We will design a news feed like the one in a social app, with push notifications. We stay with this one design, and I will add problems as we go.

## Q1 · We have fifty million people who open the app every day. Give me a feeling for the load, reads against writes.

seconds: 90

### Points

- Assumes about ten feed opens per person per day
- That is about 6,000 feed reads per second on average
- Assumes one person in five posts once a day
- That is about 120 new posts per second
- Reads are about fifty times more, so reading must be cheap
- Plans for a peak several times above the average

### Good answer

I need two assumptions. A person opens the feed ten times a day, and one person in five writes one post a day.

Reads: fifty million times ten is five hundred million feed opens a day. A day has about eighty-six thousand seconds, so this is about six thousand per second. Writes: ten million posts a day, so about one hundred and twenty per second.

So we have about fifty reads for each write. In the evening I expect a peak of three to five times more, maybe thirty thousand feed reads per second.

This tells me one thing. Reading the feed must be very cheap. I can do more work when somebody posts, if that makes the reading simple.

One number is still missing: how many followers does a person have? If the average is two hundred, one hundred and twenty posts become twenty-four thousand feed entries per second. But the average hides a few people with millions of followers, and they will be the hard part.

### Many people say
"Fifty million users is very big, so we need microservices, Kafka and Redis." These tools may come later. But the question asked for reads and writes, and this answer has no number. Nobody can now say if a tool is too much or too little. Two rough guesses would already help.

### Follow-up

Must a new post be visible to all followers immediately?

### Follow-up answer

No. A few seconds, even a minute, is fine for followers. Nobody knows that the post exists. But the writer must see the own post at once, or they think it is lost and post it again. So I add the own new posts directly to the writer's screen.

## Q2 · I write a post. How does it get into the feeds of my two hundred followers?

seconds: 120

### Points

- Saves the post first and answers the writer at once
- Sends an event, and workers do the rest in the background
- Fan-out on write: puts the post id into each follower's list
- Stores only ids in the lists, not the full text
- Keeps only the newest few hundred entries per person
- Fan-out on read, the other way, makes every feed open slow

### Good answer

First I save the post in the post database and answer the writer. Then I send an event, "new post", to a queue.

Workers read the event and get the list of followers. For each follower, they put the post id at the top of that person's feed list, for example in Redis. This is called fan-out on write. Opening the feed is then easy: read one list, load the twenty posts for these ids from a cache, and show them.

I store only the id, not the text. If the writer edits the post, I change one place. I also keep only the newest few hundred ids per person, because almost nobody scrolls further.

The other way is fan-out on read. We do nothing at post time, and collect the newest posts of all two hundred people when you open the feed. This saves writes, but each open is slow and heavy. With fifty reads for one write, I choose the first way.

### Many people say
"When a user opens the app, I select the newest posts of all the people they follow." It is correct, and for a small app it is even the best start. But here this query runs thousands of times per second at the peak. The same sorting work is done again and again.

### Follow-up

Half of our users have not opened the app for months. Do you also fill their feeds?

### Follow-up answer

No, that is wasted work and memory. I fill only the feeds of people who were active in, for example, the last thirty days. When an old user comes back, I build the feed once by reading the newest posts of the people they follow. That first open is a little slower.

## Q3 · Now a film star with thirty million followers joins and posts. What happens to your design?

seconds: 120

### Points

- One post becomes thirty million writes and blocks the queue
- Normal posts then wait behind the star's post
- Mixes both ways: no fan-out for very large accounts
- Adds the star's newest posts when a follower opens the feed
- Keeps the star's posts in a cache with several copies

### Good answer

One post now means thirty million list writes. If my workers can write one hundred thousand per second, this needs five minutes. During this time normal posts wait in the same queue, so everybody feels it.

So I use a mix. For normal people I keep fan-out on write. For very large accounts, for example above one hundred thousand followers, I do no fan-out. I only save the post in a short list of this star's newest posts.

When you open your feed, I read your ready list, and then I check which stars you follow. I take their newest posts from the cache and merge them by time.

This makes a read a little more expensive, but it saves thirty million writes. The star's posts are now read by many people at once, so I keep them in several cache copies and in the memory of the servers. The limit of one hundred thousand is only a start. I would tune it with real measurements.

### Many people say
"I add more workers, then the thirty million writes are faster." It works for one star. But when ten stars post during the same match, the work is there ten times. And most of these followers will not open the app in the next hour, so much of the writing helps nobody.

### Follow-up

One person follows five hundred such stars. Is the feed now slow for this person?

### Follow-up answer

It is slower, but I can limit it. I read the short lists in parallel or in batches, and I take only the newest few posts from each. I can also keep the merged result for thirty seconds. So a second open or a scroll does not do the work again.

## Q4 · During the cricket final, push notifications arrive forty minutes late, and some people get the same one twice. What do you do?

seconds: 150

### Points

- Looks at the queue first: how long is the oldest message waiting
- Separates urgent messages from marketing messages with own queues
- Checks if Apple's or Google's push service is limiting us
- Gives each notification an end time and drops old ones
- Explains doubles: a worker crashed after sending and the message came again
- Uses a unique notification id to filter most doubles

### Good answer

Late first. I look at the queue: how old is the oldest message, and is the line growing? Then I check if the workers are too few, or if the push service of Apple or Google is limiting us. If it is only the workers, I add more. If we are limited, more workers make it worse, so I send more slowly.

Often the real reason is one shared queue. A marketing message to twenty million people stands in front of the goals and login codes. So I make separate queues: urgent, normal and marketing.

I also give each message an end time. A score that is forty minutes old should be dropped, not sent.

Now the doubles. The queue delivers at least once. A worker sends the push and crashes before it confirms, so another worker sends it again. I give each notification a unique id and save "sent" for person and id. On the phone, the same id can also replace the older one.

### Many people say
"We need more consumers on the queue." Sometimes this is right. But the answer comes before any look at the queue, and it says nothing about the doubles. Late and double can also be connected: a slow worker doesn't confirm in time, and the queue gives the message to a second one.

### Follow-up

Can you promise that a push is shown exactly once?

### Follow-up answer

No. I can crash exactly between sending and saving that I sent it. And the phone can be off, or notifications can be disabled. I can only make doubles rare and harmless. So important information must also be inside the app, and never only in the push.

## Q5 · A person deletes a post, or blocks another person. The post id is already in a million feed lists. What do you do?

seconds: 120

### Points

- Does not try to remove it from a million lists at once
- The feed list is only a suggestion, not the truth
- Checks deleted, blocked and private when the feed is read
- Deletes the post in the main store, so its content is gone
- Cleans the lists later, or lets old entries fall out
- Also removes the picture from the CDN

### Good answer

The first idea is to run the fan-out again and remove the id from every list. That takes minutes, it can fail in the middle, and in this time people still see the post.

My rule is: the list is only a suggestion. The truth is checked when we read. When you open the feed, I take the ids from your list and load the posts. A deleted post is not found or is marked as deleted, so I skip it. Then I check the block list, both ways, and the privacy setting. If the writer has blocked you, you do not see the post.

The old ids in the lists do no harm. They fall out when newer posts arrive, or a slow job removes them at night.

Two places are easy to forget. The post cache must be cleared for this post, and the picture must be removed from the CDN. And if a notification was already sent, opening it must run the same check.

### Many people say
"I set a deleted flag on the post, and the feed doesn't show it." For a delete, this is a good start. But a block is different. The post still exists and most people may see it. Only one person may not. A flag on the post can't say that, so the check needs both people.

### Follow-up

You read twenty ids, but after the checks only three posts are left. What does the user see?

### Follow-up answer

I read more ids than I need, for example forty, and I continue until the page is full or the list ends. The next page starts from the last id I looked at, not from a page number. So nobody sees a half-empty page or the same post twice.

## Tips

- Give numbers for one post: how many writes does it cause? This makes the choice clear.
- "A mix of both" is a good answer only when you say where the border is.
- Always think about delete, block and privacy. Few candidates mention them without being asked.
